import { Request, Response } from "express";
import httpStatus from "http-status";
import { catchAsync } from "../../utils/catchAsync";
import { getPagination, queryText } from "../../utils/pagination";
import { sendResponse } from "../../utils/sendResponse";
import { IBookingFilter } from "./booking.interface";
import { bookingService } from "./booking.service";

const createBooking = catchAsync(async (req: Request, res: Response) => {
    const result = await bookingService.createBooking(req.user!, req.body);
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.CREATED,
        message: "Booking request placed successfully",
        data: result,
    });
});

const getBookings = catchAsync(async (req: Request, res: Response) => {
    const filter = {
        status: queryText(req.query.status),
        search: queryText(req.query.search),
        familyMemberId: queryText(req.query.familyMemberId),
        date: queryText(req.query.date),
    } as IBookingFilter;
    const result = await bookingService.getBookings(req.user!, filter, getPagination(req.query));
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Bookings fetched successfully",
        data: result.data,
        meta: result.meta,
    });
});

const getSingleBooking = catchAsync(async (req: Request, res: Response) => {
    const result = await bookingService.getSingleBooking(req.user!, req.params.id as string);
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Booking fetched successfully",
        data: result,
    });
});

const approveBooking = catchAsync(async (req: Request, res: Response) => {
    const result = await bookingService.approveBooking(req.user!, req.params.id as string);
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Booking approved successfully",
        data: result,
    });
});

const rejectBooking = catchAsync(async (req: Request, res: Response) => {
    const result = await bookingService.rejectBooking(req.user!, req.params.id as string, req.body?.reason);
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Booking rejected",
        data: result,
    });
});

const rescheduleBooking = catchAsync(async (req: Request, res: Response) => {
    const result = await bookingService.rescheduleBooking(req.user!, req.params.id as string, req.body);
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Collection rescheduled successfully",
        data: result,
    });
});

const assignCollector = catchAsync(async (req: Request, res: Response) => {
    const result = await bookingService.assignCollector(req.user!, req.params.id as string, req.body?.collectorId);
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Collector assigned successfully",
        data: result,
    });
});

const startVisit = catchAsync(async (req: Request, res: Response) => {
    const result = await bookingService.startVisit(req.user!, req.params.id as string);
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Visit started. The patient can now see the OTP",
        data: result,
    });
});

const getOtp = catchAsync(async (req: Request, res: Response) => {
    const result = await bookingService.getOtp(req.user!, req.params.id as string);
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "OTP fetched successfully",
        data: result,
    });
});

const verifyOtp = catchAsync(async (req: Request, res: Response) => {
    const result = await bookingService.verifyOtp(req.user!, req.params.id as string, req.body);
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Sample collected. Label it with the sample ID",
        data: result,
    });
});

const confirmHandover = catchAsync(async (req: Request, res: Response) => {
    const result = await bookingService.confirmHandover(req.user!, req.params.id as string, req.body?.receivedBy);
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Sample handover confirmed",
        data: result,
    });
});

const failVisit = catchAsync(async (req: Request, res: Response) => {
    const result = await bookingService.failVisit(req.user!, req.params.id as string, req.body);
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Failed visit reported",
        data: result,
    });
});

const updateStage = catchAsync(async (req: Request, res: Response) => {
    const result = await bookingService.updateStage(req.user!, req.params.id as string, req.body?.status);
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Sample stage updated successfully",
        data: result,
    });
});

const cancelBooking = catchAsync(async (req: Request, res: Response) => {
    const result = await bookingService.cancelBooking(req.user!, req.params.id as string);
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Booking cancelled",
        data: result,
    });
});

export const bookingController = {
    createBooking,
    getBookings,
    getSingleBooking,
    approveBooking,
    rejectBooking,
    rescheduleBooking,
    assignCollector,
    startVisit,
    getOtp,
    verifyOtp,
    confirmHandover,
    failVisit,
    updateStage,
    cancelBooking,
};
