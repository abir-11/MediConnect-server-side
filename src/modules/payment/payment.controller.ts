import { Request, Response } from "express";
import httpStatus from "http-status";
import { catchAsync } from "../../utils/catchAsync";
import { getPagination } from "../../utils/pagination";
import { sendResponse } from "../../utils/sendResponse";
import { paymentService } from "./payment.service";

const payBooking = catchAsync(async (req: Request, res: Response) => {
    const result = await paymentService.payBooking(req.user!, req.params.bookingId as string, req.body);
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Payment successful (dummy transaction)",
        data: result,
    });
});

const getPayments = catchAsync(async (req: Request, res: Response) => {
    const result = await paymentService.getPayments(req.user!, getPagination(req.query));
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Payments fetched successfully",
        data: result.data,
        meta: result.meta,
    });
});

export const paymentController = { payBooking, getPayments };
