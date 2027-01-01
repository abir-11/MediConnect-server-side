import { Request, Response } from "express";
import httpStatus from "http-status";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import { familyService } from "./family.service";

const getMyFamily = catchAsync(async (req: Request, res: Response) => {
    const result = await familyService.getMyFamily(req.user!);
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Family members fetched successfully",
        data: result,
    });
});

const addMember = catchAsync(async (req: Request, res: Response) => {
    const result = await familyService.addMember(req.user!, req.body);
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.CREATED,
        message: "Family member added successfully",
        data: result,
    });
});

const updateMember = catchAsync(async (req: Request, res: Response) => {
    const result = await familyService.updateMember(req.user!, req.params.id as string, req.body);
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Family member updated successfully",
        data: result,
    });
});

const removeMember = catchAsync(async (req: Request, res: Response) => {
    const result = await familyService.removeMember(req.user!, req.params.id as string);
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Family member removed successfully",
        data: result,
    });
});

export const familyController = { getMyFamily, addMember, updateMember, removeMember };
