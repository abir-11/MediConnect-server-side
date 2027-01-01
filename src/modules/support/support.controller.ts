import { Request, Response } from "express";
import httpStatus from "http-status";
import { catchAsync } from "../../utils/catchAsync";
import { getPagination, queryText } from "../../utils/pagination";
import { sendResponse } from "../../utils/sendResponse";
import { supportService } from "./support.service";

const createMessage = catchAsync(async (req: Request, res: Response) => {
    const result = await supportService.createMessage(req.body);
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.CREATED,
        message: "Message sent. Our team will contact you soon",
        data: result,
    });
});

const getMessages = catchAsync(async (req: Request, res: Response) => {
    const result = await supportService.getMessages(queryText(req.query.status), getPagination(req.query));
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Support messages fetched successfully",
        data: result.data,
        meta: result.meta,
    });
});

const updateStatus = catchAsync(async (req: Request, res: Response) => {
    const result = await supportService.updateStatus(req.params.id as string, req.body);
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Support message updated successfully",
        data: result,
    });
});

export const supportController = { createMessage, getMessages, updateStatus };
