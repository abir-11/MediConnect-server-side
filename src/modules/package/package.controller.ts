import { Request, Response } from "express";
import httpStatus from "http-status";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import { packageService } from "./package.service";

const getAllPackages = catchAsync(async (req: Request, res: Response) => {
    const result = await packageService.getAllPackages();
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Packages fetched successfully",
        data: result,
    });
});

const getMyPackages = catchAsync(async (req: Request, res: Response) => {
    const result = await packageService.getMyPackages(req.user!);
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Packages fetched successfully",
        data: result,
    });
});

const createPackage = catchAsync(async (req: Request, res: Response) => {
    const result = await packageService.createPackage(req.user!, req.body);
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.CREATED,
        message: "Package created successfully",
        data: result,
    });
});

const updatePackage = catchAsync(async (req: Request, res: Response) => {
    const result = await packageService.updatePackage(req.user!, req.params.id as string, req.body);
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Package updated successfully",
        data: result,
    });
});

const setPackageActive = catchAsync(async (req: Request, res: Response) => {
    const result = await packageService.setPackageActive(req.user!, req.params.id as string, req.body?.isActive);
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Package updated successfully",
        data: result,
    });
});

const deletePackage = catchAsync(async (req: Request, res: Response) => {
    const result = await packageService.deletePackage(req.user!, req.params.id as string);
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Package deleted successfully",
        data: result,
    });
});

export const packageController = {
    getAllPackages,
    getMyPackages,
    createPackage,
    updatePackage,
    setPackageActive,
    deletePackage,
};
