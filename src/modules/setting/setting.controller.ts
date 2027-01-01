import { Request, Response } from "express";
import httpStatus from "http-status";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import { settingService } from "./setting.service";

const getSetting = catchAsync(async (req: Request, res: Response) => {
    const result = await settingService.getSetting();
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Settings fetched successfully",
        data: result,
    });
});

const updateSetting = catchAsync(async (req: Request, res: Response) => {
    const result = await settingService.updateSetting(req.body);
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Settings updated successfully",
        data: result,
    });
});

export const settingController = { getSetting, updateSetting };
