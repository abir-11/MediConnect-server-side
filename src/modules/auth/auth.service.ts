import bcrypt from "bcryptjs";
import { createHash } from "crypto";
import httpStatus from "http-status";
import { Prisma, User } from "../../../prisma/generated/prisma/client";
import { Gender, Role } from "../../../prisma/generated/prisma/enums";
import config from "../../config";
import { prisma } from "../../lib/prisma";
import { cache } from "../../lib/redis";
import { TAuthUser } from "../../middleware/auth";
import { AppError } from "../../utils/AppError";
import { jwtUtils } from "../../utils/jwt";
import * as v from "../../utils/validate";
import { notifyAdmins } from "../notification/notification.service";
import { IChangePasswordPayload, ILoginPayload, IRegisterPayload, IUpdateProfilePayload } from "./auth.interface";

const LOGIN_LIMIT = 10;
const LOGIN_WINDOW = 60 * 15;
const REFRESH_TTL = 60 * 60 * 24 * 30;

// An admin account is only ever created by the seed script.
const REGISTER_ROLES = { LAB: Role.LAB, COLLECTOR: Role.COLLECTOR, PATIENT: Role.PATIENT };

const withoutPassword = { omit: { password: true } } as const;

const revokedKey = (token: string) => `revoked:${createHash("sha256").update(token).digest("hex")}`;
const passwordKey = (userId: string) => `password-changed:${userId}`;

const hashPassword = (password: string) => bcrypt.hash(password, Number(config.bcrypt_salt_rounds));

const tokenPayload = (user: Pick<User, "id" | "name" | "email" | "role">) => ({
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
});

const createAccessToken = (user: User) =>
    jwtUtils.createToken(tokenPayload(user), config.jwt_access_secret, config.jwt_access_exprires_in);

const checkStatus = (user: User) => {
    const messages: Partial<Record<User["status"], string>> = {
        PENDING: "Your account is waiting for admin approval",
        REJECTED: "Your account request was rejected. Please contact support",
        BANNED: "Your account has been banned. Please contact support",
    };
    const message = messages[user.status];
    if (message) throw new AppError(httpStatus.FORBIDDEN, message);
};

const register = async (payload: IRegisterPayload) => {
    const role = v.oneOf(payload.role, REGISTER_ROLES, "Account type");
    const name = v.text(payload.name, "Name", 120);
    const data: Prisma.UserCreateInput = {
        role,
        name,
        email: v.email(payload.email),
        phone: v.text(payload.phone, "Phone", 20),
        address: v.text(payload.address, "Address"),
        password: await hashPassword(v.password(payload.password)),
    };

    if (role === Role.LAB) {
        data.labProfile = {
            create: {
                name,
                ownerName: v.text(payload.ownerName, "Owner name", 120),
                area: v.text(payload.area, "Area", 120),
                licenseNo: v.text(payload.licenseNo, "License number", 120),
                licenseDoc: v.fileUrl(payload.licenseDoc, "License document"),
            },
        };
    } else if (role === Role.COLLECTOR) {
        data.collectorProfile = {
            create: {
                area: v.text(payload.area, "Area", 120),
                experience: v.text(payload.experience, "Experience"),
                identityDoc: v.fileUrl(payload.identityDoc, "Identity document"),
            },
        };
    } else {
        data.patientProfile = {
            create: {
                birthDate: payload.birthDate ? v.date(payload.birthDate, "Date of birth") : undefined,
                gender: payload.gender ? v.oneOf(payload.gender, Gender, "Gender") : undefined,
            },
        };
    }

    const exists = await prisma.user.findUnique({ where: { email: data.email }, select: { id: true } });
    if (exists) throw new AppError(httpStatus.CONFLICT, "An account with this email already exists");

    const user = await prisma.user.create({ data, ...withoutPassword });
    await notifyAdmins("New account request", `${user.name} (${user.role.toLowerCase()}) is waiting for approval.`);
    return user;
};

const login = async (payload: ILoginPayload) => {
    const email = v.email(payload.email);
    const password = v.text(payload.password, "Password");

    const attemptsKey = `login:${email}`;
    const attempts = await cache.increment(attemptsKey, LOGIN_WINDOW);
    if (attempts > LOGIN_LIMIT) {
        throw new AppError(httpStatus.TOO_MANY_REQUESTS, "Too many login attempts. Please try again in 15 minutes");
    }

    const user = await prisma.user.findUnique({ where: { email } });
    const matched = user ? await bcrypt.compare(password, user.password) : false;
    if (!user || !matched) throw new AppError(httpStatus.UNAUTHORIZED, "Email or password is incorrect");
    await cache.del(attemptsKey);
    checkStatus(user);

    return {
        accessToken: createAccessToken(user),
        refreshToken: jwtUtils.createToken({ id: user.id }, config.jwt_refresh_secret, config.jwt_refresh_exprires_in),
        user: tokenPayload(user),
    };
};

const refreshToken = async (token: unknown) => {
    const verified = jwtUtils.verifyToken(v.text(token, "Refresh token", 2000), config.jwt_refresh_secret);
    if (!verified.success) throw new AppError(httpStatus.UNAUTHORIZED, "Please log in again");

    const { id, iat = 0 } = verified.data;
    const [revoked, passwordChangedAt] = await Promise.all([cache.get(revokedKey(token as string)), cache.get(passwordKey(id))]);
    if (revoked || (passwordChangedAt && iat < Number(passwordChangedAt))) {
        throw new AppError(httpStatus.UNAUTHORIZED, "Please log in again");
    }

    const user = await prisma.user.findUnique({ where: { id } });
    if (!user) throw new AppError(httpStatus.UNAUTHORIZED, "Please log in again");
    checkStatus(user);
    return { accessToken: createAccessToken(user) };
};

const logout = async (token: unknown) => {
    if (typeof token === "string" && token) await cache.set(revokedKey(token), "1", REFRESH_TTL);
    return null;
};

const getMe = (user: TAuthUser) =>
    prisma.user.findUniqueOrThrow({
        where: { id: user.id },
        include: { labProfile: true, collectorProfile: true, patientProfile: true },
        ...withoutPassword,
    });

const updateMe = async (user: TAuthUser, payload: IUpdateProfilePayload) => {
    const data: Prisma.UserUpdateInput = {
        name: payload.name === undefined ? undefined : v.text(payload.name, "Name", 120),
        phone: payload.phone === undefined ? undefined : v.text(payload.phone, "Phone", 20),
        address: v.optionalText(payload.address, "Address", 255),
        avatar: v.fileUrl(payload.avatar, "Photo"),
    };

    if (user.role === Role.PATIENT) {
        const profile = {
            birthDate: payload.birthDate ? v.date(payload.birthDate, "Date of birth") : undefined,
            gender: payload.gender ? v.oneOf(payload.gender, Gender, "Gender") : undefined,
        };
        data.patientProfile = { upsert: { create: profile, update: profile } };
    }
    if (user.role === Role.COLLECTOR) {
        const profile = {
            area: v.optionalText(payload.area, "Area", 120),
            experience: v.optionalText(payload.experience, "Experience"),
            isAvailable: payload.isAvailable === undefined ? undefined : v.boolean(payload.isAvailable, "Availability"),
        };
        data.collectorProfile = { upsert: { create: profile, update: profile } };
    }

    await prisma.user.update({ where: { id: user.id }, data });
    return getMe(user);
};

/** Saves a new password. Refresh tokens issued before now stop working. */
export const setPassword = async (userId: string, password: string) => {
    await prisma.user.update({ where: { id: userId }, data: { password: await hashPassword(v.password(password)) } });
    await cache.set(passwordKey(userId), String(Math.floor(Date.now() / 1000)), REFRESH_TTL);
};

const changePassword = async (user: TAuthUser, payload: IChangePasswordPayload) => {
    const current = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    const matched = await bcrypt.compare(v.text(payload.currentPassword, "Current password"), current.password);
    if (!matched) throw new AppError(httpStatus.BAD_REQUEST, "Current password is incorrect");

    await setPassword(user.id, payload.newPassword);
    return null;
};

export const authService = { register, login, refreshToken, logout, getMe, updateMe, changePassword };
