import httpStatus from "http-status";
import { Prisma } from "../../../prisma/generated/prisma/client";
import { Role, UserStatus } from "../../../prisma/generated/prisma/enums";
import { prisma } from "../../lib/prisma";
import { cache } from "../../lib/redis";
import { AppError } from "../../utils/AppError";
import { randomCode } from "../../utils/code";
import { TPagination } from "../../utils/pagination";
import * as v from "../../utils/validate";
import { setPassword } from "../auth/auth.service";
import { notify } from "../notification/notification.service";
import { IUpdateUserStatusPayload, IUserFilter } from "./user.interface";

const getAllUsers = async (filter: IUserFilter, { page, limit, skip }: TPagination) => {
    const where: Prisma.UserWhereInput = {
        role: filter.role && v.oneOf(filter.role, Role, "Role"),
        status: filter.status && v.oneOf(filter.status, UserStatus, "Status"),
        OR: filter.search
            ? [
                  { name: { contains: filter.search, mode: "insensitive" } },
                  { email: { contains: filter.search, mode: "insensitive" } },
                  { phone: { contains: filter.search } },
              ]
            : undefined,
    };
    const [data, total] = await Promise.all([
        prisma.user.findMany({
            where,
            orderBy: { createdAt: "desc" },
            skip,
            take: limit,
            omit: { password: true },
            include: {
                labProfile: true,
                collectorProfile: true,
                patientProfile: true,
                _count: { select: { patientBookings: true, collectorBookings: true, familyMembers: true } },
            },
        }),
        prisma.user.count({ where }),
    ]);
    return { data, meta: { page, limit, total } };
};

const updateUserStatus = async (id: string, payload: IUpdateUserStatusPayload) => {
    const status = v.oneOf(payload.status, UserStatus, "Status");
    const user = await prisma.user.findUnique({ where: { id }, select: { role: true } });
    if (!user) throw new AppError(httpStatus.NOT_FOUND, "User not found");
    if (user.role === Role.ADMIN) throw new AppError(httpStatus.FORBIDDEN, "An admin account cannot be changed here");

    const updated = await prisma.user.update({ where: { id }, data: { status }, omit: { password: true } });
    if (status === UserStatus.APPROVED) {
        await notify([id], "Account approved", "Welcome to MediConnect. Your account is ready to use.");
    }
    if (user.role === Role.LAB) await cache.clearCatalog();
    return updated;
};

/** There is no email service, so the admin gives this password to the user by phone. It is never stored as text. */
const resetPassword = async (id: string) => {
    const user = await prisma.user.findUnique({ where: { id }, select: { role: true, email: true } });
    if (!user) throw new AppError(httpStatus.NOT_FOUND, "User not found");
    if (user.role === Role.ADMIN) throw new AppError(httpStatus.FORBIDDEN, "An admin account cannot be changed here");

    const temporaryPassword = randomCode("MC", 10);
    await setPassword(id, temporaryPassword);
    await cache.del(`login:${user.email}`);
    await notify([id], "Password reset", "An admin set a temporary password. Please change it in Settings.");
    return { temporaryPassword };
};

export const userService = { getAllUsers, updateUserStatus, resetPassword };
