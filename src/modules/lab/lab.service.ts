import httpStatus from "http-status";
import { Prisma } from "../../../prisma/generated/prisma/client";
import { prisma } from "../../lib/prisma";
import { cache } from "../../lib/redis";
import { TAuthUser } from "../../middleware/auth";
import { AppError } from "../../utils/AppError";
import * as v from "../../utils/validate";
import { ILabPricingPayload, ILabProfilePayload, ILabTestPayload } from "./lab.interface";

/** The lab profile of the logged-in lab account. */
export const getOwnLab = async (user: TAuthUser) => {
    const lab = await prisma.labProfile.findUnique({ where: { userId: user.id } });
    if (!lab) throw new AppError(httpStatus.NOT_FOUND, "Lab profile not found");
    return lab;
};

/** Adds the average rating and review count from real reviews. */
export const attachRatings = async <T extends { id: string }>(labs: T[]) => {
    const groups = await prisma.review.groupBy({
        by: ["labId"],
        where: { labId: { in: labs.map((lab) => lab.id) } },
        _avg: { rating: true },
        _count: { _all: true },
    });
    const byLab = new Map(groups.map((group) => [group.labId, group]));
    return labs.map((lab) => {
        const group = byLab.get(lab.id);
        return {
            ...lab,
            rating: group?._avg.rating ? Math.round(group._avg.rating * 10) / 10 : null,
            reviewCount: group?._count._all ?? 0,
        };
    });
};

/** Lab fields that guests may see. License papers and commission stay private. */
const publicLab = {
    id: true,
    name: true,
    about: true,
    area: true,
    city: true,
    hours: true,
    logo: true,
    cover: true,
    collectionFee: true,
    user: { select: { id: true, phone: true } },
} satisfies Prisma.LabProfileSelect;

const openTest: Prisma.LabTestWhereInput = { isAvailable: true, test: { isActive: true, category: { isActive: true } } };

const getAllLabs = () =>
    cache.catalog("labs", async () => {
        const labs = await prisma.labProfile.findMany({
            where: { user: { status: "APPROVED" } },
            orderBy: { name: "asc" },
            select: {
                ...publicLab,
                tests: { where: openTest, select: { testId: true, price: true, deliveryHours: true } },
            },
        });
        const [rated, setting] = await Promise.all([attachRatings(labs), prisma.setting.findUnique({ where: { id: 1 } })]);
        // "offers" lets the frontend compare prices and build the booking form in one request
        return rated.map(({ tests, ...lab }) => ({
            ...lab,
            collectionFee: lab.collectionFee ?? setting?.collectionFee ?? 0,
            offers: tests,
            testCount: tests.length,
            minPrice: tests.length ? Math.min(...tests.map((test) => test.price)) : null,
        }));
    });

const getSingleLab = (id: string) =>
    cache.catalog(`lab:${id}`, async () => {
        const lab = await prisma.labProfile.findFirst({
            where: { id, user: { status: "APPROVED" } },
            select: {
                ...publicLab,
                tests: {
                    where: openTest,
                    orderBy: { test: { name: "asc" } },
                    include: { test: { include: { category: { select: { id: true, name: true } } } } },
                },
                packages: {
                    where: { isActive: true },
                    orderBy: { price: "asc" },
                    include: { items: { include: { test: { select: { id: true, name: true } } } } },
                },
                reviews: {
                    orderBy: { createdAt: "desc" },
                    take: 10,
                    select: { id: true, rating: true, comment: true, createdAt: true, patient: { select: { name: true } } },
                },
            },
        });
        if (!lab) throw new AppError(httpStatus.NOT_FOUND, "Laboratory not found");
        const [rated] = await attachRatings([lab]);
        const setting = await prisma.setting.findUnique({ where: { id: 1 } });
        return { ...rated, collectionFee: lab.collectionFee ?? setting?.collectionFee ?? 0 };
    });

const updateMyLab = async (user: TAuthUser, payload: ILabProfilePayload) => {
    const name = payload.name === undefined ? undefined : v.text(payload.name, "Lab name", 120);
    const lab = await prisma.labProfile.update({
        where: { userId: user.id },
        data: {
            name,
            ownerName: v.optionalText(payload.ownerName, "Owner name", 120),
            about: v.optionalText(payload.about, "About", 1000),
            area: payload.area === undefined ? undefined : v.text(payload.area, "Area", 120),
            city: payload.city === undefined ? undefined : v.text(payload.city, "City", 120),
            hours: payload.hours === undefined ? undefined : v.text(payload.hours, "Opening hours", 120),
            licenseNo: v.optionalText(payload.licenseNo, "License number", 120),
            licenseDoc: v.fileUrl(payload.licenseDoc, "License document"),
            logo: v.fileUrl(payload.logo, "Logo"),
            cover: v.fileUrl(payload.cover, "Cover"),
            // The account name is what people see in chat, so keep them the same
            user: name ? { update: { name } } : undefined,
        },
    });
    await cache.clearCatalog();
    return lab;
};

const getMyTests = async (user: TAuthUser) => {
    const lab = await getOwnLab(user);
    return prisma.labTest.findMany({
        where: { labId: lab.id },
        orderBy: { test: { name: "asc" } },
        include: { test: { include: { category: { select: { id: true, name: true } } } } },
    });
};

const saveMyTest = async (user: TAuthUser, payload: ILabTestPayload) => {
    const lab = await getOwnLab(user);
    const testId = v.text(payload.testId, "Test");
    const data = {
        price: v.integer(payload.price, "Price", 1, 1_000_000),
        deliveryHours: v.integer(payload.deliveryHours, "Report delivery (hours)", 1, 720),
        isAvailable: payload.isAvailable === undefined ? undefined : v.boolean(payload.isAvailable, "Available"),
    };
    const labTest = await prisma.labTest.upsert({
        where: { labId_testId: { labId: lab.id, testId } },
        create: { labId: lab.id, testId, ...data },
        update: data,
    });
    await cache.clearCatalog();
    return labTest;
};

const removeMyTest = async (user: TAuthUser, testId: string) => {
    const lab = await getOwnLab(user);
    await prisma.labTest.delete({ where: { labId_testId: { labId: lab.id, testId } } });
    await cache.clearCatalog();
    return null;
};

/** Approved collectors, with how many open visits each one has. */
const getCollectors = async () => {
    const collectors = await prisma.user.findMany({
        where: { role: "COLLECTOR", status: "APPROVED" },
        orderBy: { name: "asc" },
        select: {
            id: true,
            name: true,
            phone: true,
            collectorProfile: { select: { area: true, experience: true, isAvailable: true } },
            _count: { select: { collectorBookings: { where: { status: { in: ["ASSIGNED", "ON_THE_WAY"] } } } } },
        },
    });
    return collectors.map(({ _count, ...collector }) => ({ ...collector, activeVisits: _count.collectorBookings }));
};

const updatePricing = async (id: string, payload: ILabPricingPayload) => {
    const override = <T>(value: T | null | undefined, parse: (value: T) => number) =>
        value === undefined || value === null ? value : parse(value);
    const lab = await prisma.labProfile.update({
        where: { id },
        data: {
            collectionFee: override(payload.collectionFee, (fee) => v.integer(fee, "Home collection charge", 0, 10_000)),
            commissionRate: override(payload.commissionRate, (rate) => v.decimal(rate, "Commission rate", 0, 100)),
        },
    });
    await cache.clearCatalog();
    return lab;
};

export const labService = {
    getAllLabs,
    getSingleLab,
    getOwnLab,
    updateMyLab,
    getMyTests,
    saveMyTest,
    removeMyTest,
    getCollectors,
    updatePricing,
};
