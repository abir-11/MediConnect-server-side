import httpStatus from "http-status";
import { prisma } from "../../lib/prisma";
import { cache } from "../../lib/redis";
import { AppError } from "../../utils/AppError";
import * as v from "../../utils/validate";
import { ICategoryPayload } from "./category.interface";

const getAllCategories = (includeInactive: boolean) =>
    cache.catalog(`categories:${includeInactive}`, () =>
        prisma.testCategory.findMany({
            where: includeInactive ? undefined : { isActive: true },
            orderBy: { name: "asc" },
            include: { _count: { select: { tests: true } } },
        }),
    );

const createCategory = async (payload: ICategoryPayload) => {
    const category = await prisma.testCategory.create({
        data: {
            name: v.text(payload.name, "Category name", 80),
            description: v.optionalText(payload.description, "Description"),
        },
    });
    await cache.clearCatalog();
    return category;
};

const updateCategory = async (id: string, payload: Partial<ICategoryPayload>) => {
    const category = await prisma.testCategory.update({
        where: { id },
        data: {
            name: payload.name === undefined ? undefined : v.text(payload.name, "Category name", 80),
            description: v.optionalText(payload.description, "Description"),
            isActive: payload.isActive === undefined ? undefined : v.boolean(payload.isActive, "Active"),
        },
    });
    await cache.clearCatalog();
    return category;
};

const deleteCategory = async (id: string) => {
    const tests = await prisma.test.count({ where: { categoryId: id } });
    if (tests) {
        throw new AppError(httpStatus.CONFLICT, `This category has ${tests} test(s). Move them or deactivate the category`);
    }
    await prisma.testCategory.delete({ where: { id } });
    await cache.clearCatalog();
    return null;
};

export const categoryService = { getAllCategories, createCategory, updateCategory, deleteCategory };
