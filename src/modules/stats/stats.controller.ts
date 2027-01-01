import { Request, Response } from "express";
import httpStatus from "http-status";
import { catchAsync } from "../../utils/catchAsync";
import { sendPdf } from "../../utils/sendPdf";
import { sendResponse } from "../../utils/sendResponse";
import { statsService } from "./stats.service";

const getStats = catchAsync(async (req: Request, res: Response) => {
    const result = await statsService.getStats(req.user!);
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Statistics fetched successfully",
        data: result,
    });
});

const getMonthlyReportPdf = catchAsync(async (req: Request, res: Response) => {
    const { filename, file } = await statsService.getMonthlyReportPdf(req.query.month);
    sendPdf(res, filename, file);
});

export const statsController = { getStats, getMonthlyReportPdf };
