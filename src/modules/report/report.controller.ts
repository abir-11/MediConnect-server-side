import { Request, Response } from "express";
import httpStatus from "http-status";
import { catchAsync } from "../../utils/catchAsync";
import { getPagination, queryText } from "../../utils/pagination";
import { sendPdf } from "../../utils/sendPdf";
import { sendResponse } from "../../utils/sendResponse";
import { IReportFilter } from "./report.interface";
import { reportService } from "./report.service";

const publishReport = catchAsync(async (req: Request, res: Response) => {
    const result = await reportService.publishReport(req.user!, req.params.bookingId as string, req.body);
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.CREATED,
        message: "Report published successfully",
        data: result,
    });
});

const getReports = catchAsync(async (req: Request, res: Response) => {
    const filter = {
        familyMemberId: queryText(req.query.familyMemberId),
        search: queryText(req.query.search),
    } as IReportFilter;
    const result = await reportService.getReports(req.user!, filter, getPagination(req.query));
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Reports fetched successfully",
        data: result.data,
        meta: result.meta,
    });
});

const getTrends = catchAsync(async (req: Request, res: Response) => {
    const result = await reportService.getTrends(req.user!, queryText(req.query.familyMemberId));
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Health trends fetched successfully",
        data: result,
    });
});

const getSingleReport = catchAsync(async (req: Request, res: Response) => {
    const result = await reportService.getSingleReport(req.user!, req.params.bookingId as string);
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Report fetched successfully",
        data: result,
    });
});

const getReportPdf = catchAsync(async (req: Request, res: Response) => {
    const { filename, file } = await reportService.getReportPdf(req.user!, req.params.bookingId as string);
    sendPdf(res, filename, file);
});

export const reportController = { publishReport, getReports, getTrends, getSingleReport, getReportPdf };
