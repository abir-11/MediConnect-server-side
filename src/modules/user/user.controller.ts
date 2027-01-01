import { Request, Response } from "express";
import httpStatus from "http-status";
import { catchAsync } from "../../utils/catchAsync";
import { getPagination, queryText } from "../../utils/pagination";
import { sendResponse } from "../../utils/sendResponse";
import { IUserFilter } from "./user.interface";
import { userService } from "./user.service";

const getAllUsers = catchAsync(async (req: Request, res: Response) => {
    const filter = {
        role: queryText(req.query.role),
        status: queryText(req.query.status),
        search: queryText(req.query.search),
    } as IUserFilter;
    const result = await userService.getAllUsers(filter, getPagination(req.query));
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Users fetched successfully",
        data: result.data,
        meta: result.meta,
    });
});

const updateUserStatus = catchAsync(async (req: Request, res: Response) => {
    const result = await userService.updateUserStatus(req.params.id as string, req.body);
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "User status updated successfully",
        data: result,
    });
});

const resetPassword = catchAsync(async (req: Request, res: Response) => {
    const result = await userService.resetPassword(req.params.id as string);
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Temporary password created",
        data: result,
    });
});

export const userController = { getAllUsers, updateUserStatus, resetPassword };
