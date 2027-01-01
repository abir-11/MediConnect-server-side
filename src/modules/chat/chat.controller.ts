import { Request, Response } from "express";
import httpStatus from "http-status";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import { chatService } from "./chat.service";

const getContacts = catchAsync(async (req: Request, res: Response) => {
    const result = await chatService.getContacts(req.user!);
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Contacts fetched successfully",
        data: result,
    });
});

const getMessages = catchAsync(async (req: Request, res: Response) => {
    const result = await chatService.getMessages(req.user!, req.params.userId as string);
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Messages fetched successfully",
        data: result,
    });
});

const sendMessage = catchAsync(async (req: Request, res: Response) => {
    const result = await chatService.sendMessage(req.user!, req.params.userId as string, req.body);
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.CREATED,
        message: "Message sent",
        data: result,
    });
});

export const chatController = { getContacts, getMessages, sendMessage };
