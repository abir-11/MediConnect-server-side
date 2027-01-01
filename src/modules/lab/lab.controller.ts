import { Request, Response } from "express";
import httpStatus from "http-status";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import { labService } from "./lab.service";

const getAllLabs = catchAsync(async (req: Request, res: Response) => {
    const result = await labService.getAllLabs();
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Labs fetched successfully",
        data: result,
    });
});

const getSingleLab = catchAsync(async (req: Request, res: Response) => {
    const result = await labService.getSingleLab(req.params.id as string);
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Lab fetched successfully",
        data: result,
    });
});

const getMyLab = catchAsync(async (req: Request, res: Response) => {
    const result = await labService.getOwnLab(req.user!);
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Lab profile fetched successfully",
        data: result,
    });
});

const updateMyLab = catchAsync(async (req: Request, res: Response) => {
    const result = await labService.updateMyLab(req.user!, req.body);
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Lab profile updated successfully",
        data: result,
    });
});

const getMyTests = catchAsync(async (req: Request, res: Response) => {
    const result = await labService.getMyTests(req.user!);
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Lab tests fetched successfully",
        data: result,
    });
});

const saveMyTest = catchAsync(async (req: Request, res: Response) => {
    const result = await labService.saveMyTest(req.user!, req.body);
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Test price saved successfully",
        data: result,
    });
});

const removeMyTest = catchAsync(async (req: Request, res: Response) => {
    const result = await labService.removeMyTest(req.user!, req.params.testId as string);
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Test removed from your lab",
        data: result,
    });
});

const getCollectors = catchAsync(async (req: Request, res: Response) => {
    const result = await labService.getCollectors();
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Collectors fetched successfully",
        data: result,
    });
});

const updatePricing = catchAsync(async (req: Request, res: Response) => {
    const result = await labService.updatePricing(req.params.id as string, req.body);
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Lab pricing rule updated successfully",
        data: result,
    });
});

export const labController = {
    getAllLabs,
    getSingleLab,
    getMyLab,
    updateMyLab,
    getMyTests,
    saveMyTest,
    removeMyTest,
    getCollectors,
    updatePricing,
};
