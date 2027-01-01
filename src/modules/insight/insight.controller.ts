import { Request, Response } from "express";
import httpStatus from "http-status";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import { insightService } from "./insight.service";

const suggestTests = catchAsync(async (req: Request, res: Response) => {
    const result = await insightService.suggestTests(req.body);
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Suggestions fetched successfully",
        data: result,
    });
});

export const insightController = { suggestTests };
