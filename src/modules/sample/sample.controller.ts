import { Request, Response } from "express";
import httpStatus from "http-status";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import { sampleService } from "./sample.service";

const trackSample = catchAsync(async (req: Request, res: Response) => {
    const result = await sampleService.trackSample(req.params.code as string);
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Sample found",
        data: result,
    });
});

export const sampleController = { trackSample };
