import { Request, Response } from "express";
import httpStatus from "http-status";
import { catchAsync } from "../../utils/catchAsync";
import { getPagination } from "../../utils/pagination";
import { sendResponse } from "../../utils/sendResponse";
import { notificationService } from "./notification.service";

const getMyNotifications = catchAsync(async (req: Request, res: Response) => {
    const result = await notificationService.getMyNotifications(req.user!, getPagination(req.query, 50));
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Notifications fetched successfully",
        data: result.data,
        meta: result.meta,
    });
});

const markAllRead = catchAsync(async (req: Request, res: Response) => {
    const result = await notificationService.markAllRead(req.user!);
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Notifications marked as read",
        data: result,
    });
});

export const notificationController = { getMyNotifications, markAllRead };
