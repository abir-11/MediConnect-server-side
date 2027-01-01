import { Request, Response } from "express";
import httpStatus from "http-status";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import { reviewService } from "./review.service";

const createReview = catchAsync(async (req: Request, res: Response) => {
    const result = await reviewService.createReview(req.user!, req.params.bookingId as string, req.body);
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.CREATED,
        message: "Thank you for your review",
        data: result,
    });
});

const getHighlights = catchAsync(async (req: Request, res: Response) => {
    const result = await reviewService.getHighlights();
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Reviews fetched successfully",
        data: result,
    });
});

const getMyLabReviews = catchAsync(async (req: Request, res: Response) => {
    const result = await reviewService.getMyLabReviews(req.user!);
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Reviews fetched successfully",
        data: result,
    });
});

export const reviewController = { createReview, getHighlights, getMyLabReviews };
