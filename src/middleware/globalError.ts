import { NextFunction, Request, Response } from "express";
import httpStatus from "http-status";
import { Prisma } from "../../prisma/generated/prisma/client";
import { AppError } from "../utils/AppError";

export const globalErrorHandller = (err: any, req: Request, res: Response, next: NextFunction) => {
    let statusCode: number = httpStatus.INTERNAL_SERVER_ERROR;
    let errorMessage = "Internal Server Error";
    const errorName = err.name || "Internal Server Error";

    if (err instanceof AppError) {
        statusCode = err.statusCode;
        errorMessage = err.message;
    } else if (err instanceof Prisma.PrismaClientValidationError) {
        statusCode = httpStatus.BAD_REQUEST;
        errorMessage = "You have provided incorrect field type or missing fields";
    } else if (err instanceof Prisma.PrismaClientKnownRequestError) {
        if (err.code === "P2002") {
            statusCode = httpStatus.CONFLICT;
            errorMessage = "This already exists";
        } else if (err.code === "P2003") {
            statusCode = httpStatus.BAD_REQUEST;
            errorMessage = "This is linked to other records, or a linked record does not exist";
        } else if (err.code === "P2025") {
            statusCode = httpStatus.NOT_FOUND;
            errorMessage = "The record was not found";
        }
    } else if (err instanceof Prisma.PrismaClientInitializationError) {
        statusCode = httpStatus.SERVICE_UNAVAILABLE;
        errorMessage = "Can't reach database server";
    } else if (typeof err.status === "number" && err.status < 500) {
        // Errors from express itself, such as a malformed JSON body
        statusCode = err.status;
        errorMessage = err.message;
    }

    if (statusCode >= 500) console.log("Error : ", err);

    res.status(statusCode).json({
        success: false,
        statusCode,
        name: errorName,
        message: errorMessage,
    });
};
