import httpStatus from "http-status";
import { Prisma } from "../../../prisma/generated/prisma/client";
import { prisma } from "../../lib/prisma";
import { cache } from "../../lib/redis";
import { AppError } from "../../utils/AppError";
import * as v from "../../utils/validate";
import { attachRatings } from "../lab/lab.service";
import { ITestFilter, ITestPayload } from "./test.interface";

/** Tests a patient can actually book: active, in an active category. */
const bookable: Prisma.TestWhereInput = { isActive: true, category: { isActive: true } };
const openOffer: Prisma.LabTestWhereInput = { isAvailable: true, lab: { user: { status: "APPROVED" } } };

const loadTests = async (filter: ITestFilter) => {
    const search = filter.search;
    const tests = await prisma.test.findMany({
        where: {
            ...(filter.all ? {} : bookable),
            categoryId: filter.category,
            labTests: filter.labId ? { some: { ...openOffer, labId: filter.labId } } : undefined,
            OR: search
                ? [
                      { name: { contains: search, mode: "insensitive" } },
                      { description: { contains: search, mode: "insensitive" } },
                      { category: { name: { contains: search, mode: "insensitive" } } },
                      { labTests: { some: { ...openOffer, lab: { user: { status: "APPROVED" }, name: { contains: search, mode: "insensitive" } } } } },
                  ]
                : undefined,
        },
        orderBy: { name: "asc" },
        include: {
            category: { select: { id: true, name: true } },
            labTests: {
                where: { ...openOffer, labId: filter.labId },
                select: { labId: true, price: true, deliveryHours: true },
                orderBy: { price: "asc" },
            },
        },
    });

    const rows = tests.map(({ labTests, ...test }) => ({
        ...test,
        labCount: labTests.length,
        minPrice: labTests[0]?.price ?? null,
        minDeliveryHours: labTests.length ? Math.min(...labTests.map((offer) => offer.deliveryHours)) : null,
    }));

    // Tests no lab offers yet have no price, so they always come last
    const price = (row: (typeof rows)[number], empty: number) => row.minPrice ?? empty;
    if (filter.sort === "low") rows.sort((a, b) => price(a, Infinity) - price(b, Infinity));
    if (filter.sort === "high") rows.sort((a, b) => price(b, -1) - price(a, -1));
    return rows;
};

const getAllTests = (filter: ITestFilter) =>
    // Free-text searches are not cached: there are too many different ones
    filter.search ? loadTests(filter) : cache.catalog(`tests:${JSON.stringify(filter)}`, () => loadTests(filter));

const getSingleTest = async (id: string) =>
    cache.catalog(`test:${id}`, async () => {
        const test = await prisma.test.findFirst({
            where: { id, ...bookable },
            include: {
                category: { select: { id: true, name: true } },
                labTests: {
                    where: openOffer,
                    orderBy: { price: "asc" },
                    include: { lab: { select: { id: true, name: true, area: true, city: true, logo: true, collectionFee: true } } },
                },
            },
        });
        if (!test) throw new AppError(httpStatus.NOT_FOUND, "Test not found");

        const setting = await prisma.setting.findUnique({ where: { id: 1 } });
        const labs = await attachRatings(test.labTests.map((offer) => offer.lab));
        return {
            ...test,
            labTests: test.labTests.map((offer, i) => ({
                ...offer,
                lab: { ...labs[i], collectionFee: labs[i].collectionFee ?? setting?.collectionFee ?? 0 },
            })),
        };
    });

const createTest = async (payload: ITestPayload) => {
    const test = await prisma.test.create({
        data: {
            name: v.text(payload.name, "Test name", 120),
            categoryId: v.text(payload.categoryId, "Category"),
            description: v.text(payload.description, "Description", 1000),
            sampleType: v.text(payload.sampleType, "Sample type", 60),
            fastingHours: v.integer(payload.fastingHours, "Fasting hours", 0, 24),
            preparation: v.text(payload.preparation, "Preparation", 1000),
        },
    });
    await cache.clearCatalog();
    return test;
};

const updateTest = async (id: string, payload: Partial<ITestPayload>) => {
    const test = await prisma.test.update({
        where: { id },
        data: {
            name: payload.name === undefined ? undefined : v.text(payload.name, "Test name", 120),
            categoryId: payload.categoryId === undefined ? undefined : v.text(payload.categoryId, "Category"),
            description: payload.description === undefined ? undefined : v.text(payload.description, "Description", 1000),
            sampleType: payload.sampleType === undefined ? undefined : v.text(payload.sampleType, "Sample type", 60),
            fastingHours: payload.fastingHours === undefined ? undefined : v.integer(payload.fastingHours, "Fasting hours", 0, 24),
            preparation: payload.preparation === undefined ? undefined : v.text(payload.preparation, "Preparation", 1000),
            isActive: payload.isActive === undefined ? undefined : v.boolean(payload.isActive, "Active"),
        },
    });
    await cache.clearCatalog();
    return test;
};

const deleteTest = async (id: string) => {
    const packages = await prisma.packageItem.count({ where: { testId: id } });
    if (packages) {
        throw new AppError(httpStatus.CONFLICT, "Labs use this test in health packages. Deactivate it instead");
    }
    await prisma.test.delete({ where: { id } });
    await cache.clearCatalog();
    return null;
};

export const testService = { getAllTests, getSingleTest, createTest, updateTest, deleteTest };
