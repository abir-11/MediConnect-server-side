import httpStatus from "http-status";
import { prisma } from "../../lib/prisma";
import { cache } from "../../lib/redis";
import { TAuthUser } from "../../middleware/auth";
import { AppError } from "../../utils/AppError";
import * as v from "../../utils/validate";
import { getOwnLab } from "../lab/lab.service";
import { IPackagePayload } from "./package.interface";

const include = {
    lab: { select: { id: true, name: true, area: true } },
    items: { include: { test: { select: { id: true, name: true, fastingHours: true } } } },
};

const getAllPackages = () =>
    cache.catalog("packages", () =>
        prisma.healthPackage.findMany({
            where: { isActive: true, lab: { user: { status: "APPROVED" } } },
            orderBy: { price: "asc" },
            include,
        }),
    );

const getMyPackages = async (user: TAuthUser) => {
    const lab = await getOwnLab(user);
    return prisma.healthPackage.findMany({ where: { labId: lab.id }, orderBy: { createdAt: "desc" }, include });
};

const parse = (payload: IPackagePayload) => {
    const data = {
        name: v.text(payload.name, "Package name", 120),
        description: v.text(payload.description, "Description", 1000),
        price: v.integer(payload.price, "Package price", 1, 1_000_000),
        originalPrice: v.integer(payload.originalPrice, "Original price", 1, 1_000_000),
        deliveryHours: v.integer(payload.deliveryHours, "Report delivery (hours)", 1, 720),
    };
    if (data.price > data.originalPrice) {
        throw new AppError(httpStatus.BAD_REQUEST, "Package price cannot be higher than the original price");
    }
    const testIds = v.idList(payload.testIds, "Tests");
    if (!testIds.length) throw new AppError(httpStatus.BAD_REQUEST, "Select at least one test");
    return { data, items: testIds.map((testId) => ({ testId })) };
};

const createPackage = async (user: TAuthUser, payload: IPackagePayload) => {
    const lab = await getOwnLab(user);
    const { data, items } = parse(payload);
    const result = await prisma.healthPackage.create({ data: { ...data, labId: lab.id, items: { create: items } }, include });
    await cache.clearCatalog();
    return result;
};

const updatePackage = async (user: TAuthUser, id: string, payload: IPackagePayload) => {
    const lab = await getOwnLab(user);
    const { data, items } = parse(payload);
    const result = await prisma.healthPackage.update({
        where: { id, labId: lab.id },
        data: { ...data, items: { deleteMany: {}, create: items } },
        include,
    });
    await cache.clearCatalog();
    return result;
};

const setPackageActive = async (user: TAuthUser, id: string, isActive: unknown) => {
    const lab = await getOwnLab(user);
    const result = await prisma.healthPackage.update({
        where: { id, labId: lab.id },
        data: { isActive: v.boolean(isActive, "Active") },
    });
    await cache.clearCatalog();
    return result;
};

const deletePackage = async (user: TAuthUser, id: string) => {
    const lab = await getOwnLab(user);
    await prisma.healthPackage.delete({ where: { id, labId: lab.id } });
    await cache.clearCatalog();
    return null;
};

export const packageService = {
    getAllPackages,
    getMyPackages,
    createPackage,
    updatePackage,
    setPackageActive,
    deletePackage,
};
