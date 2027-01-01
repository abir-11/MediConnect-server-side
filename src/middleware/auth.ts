import { NextFunction, Request, Response } from "express";
import httpStatus from "http-status";
import { Role } from "../../prisma/generated/prisma/enums";
import config from "../config";
import { prisma } from "../lib/prisma";
import { AppError } from "../utils/AppError";
import { catchAsync } from "../utils/catchAsync";
import { jwtUtils } from "../utils/jwt";

export type TAuthUser = {
    email: string;
    name: string;
    id: string;
    role: Role;
};

declare global {
    namespace Express {
        interface Request {
            user?: TAuthUser;
        }
    }
}

export const auth = (...requiredRoles: Role[]) => {
    return catchAsync(async (req: Request, res: Response, next: NextFunction) => {
        const token = req.cookies?.accessToken
            ? req.cookies.accessToken
            : req.headers.authorization?.startsWith("Bearer")
              ? req.headers.authorization?.split(" ")[1]
              : req.headers.authorization;

        if (!token) {
            throw new AppError(httpStatus.UNAUTHORIZED, "You are not logged in");
        }

        const verifyToken = jwtUtils.verifyToken(token, config.jwt_access_secret);

        if (!verifyToken.success) {
            throw new AppError(httpStatus.UNAUTHORIZED, verifyToken.error);
        }

        const { id, role } = verifyToken.data;

        if (requiredRoles.length && !requiredRoles.includes(role)) {
            throw new AppError(httpStatus.FORBIDDEN, "Forbidden. You don't have permission to access this resource");
        }

        const user = await prisma.user.findUnique({
            where: { id, role },
            select: { id: true, name: true, email: true, role: true, status: true },
        });

        if (!user) {
            throw new AppError(httpStatus.UNAUTHORIZED, "User not found. Please log in again");
        }

        if (user.status === "BANNED") {
            throw new AppError(httpStatus.FORBIDDEN, "Your account has been banned. Please contact support");
        }

        if (user.status !== "APPROVED") {
            throw new AppError(httpStatus.FORBIDDEN, "Your account is not approved yet");
        }

        req.user = { id: user.id, name: user.name, email: user.email, role: user.role };

        next();
    });
};
