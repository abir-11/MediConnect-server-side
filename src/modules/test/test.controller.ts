import { Request, Response } from "express";
import httpStatus from "http-status";
import { catchAsync } from "../../utils/catchAsync";
import { queryText } from "../../utils/pagination";
import { sendResponse } from "../../utils/sendResponse";
import { testService } from "./test.service";

const getAllTests = catchAsync(async (req: Request, res: Response) => {
    const result = await testService.getAllTests({
        search: queryText(req.query.search),
        category: queryText(req.query.category),
        labId: queryText(req.query.labId),
        sort: queryText(req.query.sort),
        all: req.query.all === "true",
    });
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Tests fetched successfully",
        data: result,
    });
});

const getSingleTest = catchAsync(async (req: Request, res: Response) => {
    const result = await testService.getSingleTest(req.params.id as string);
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Test fetched successfully",
        data: result,
    });
});

const createTest = catchAsync(async (req: Request, res: Response) => {
    const result = await testService.createTest(req.body);
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.CREATED,
        message: "Test created successfully",
        data: result,
    });
});

const updateTest = catchAsync(async (req: Request, res: Response) => {
    const result = await testService.updateTest(req.params.id as string, req.body);
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Test updated successfully",
        data: result,
    });
});

const deleteTest = catchAsync(async (req: Request, res: Response) => {
    const result = await testService.deleteTest(req.params.id as string);
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Test deleted successfully",
        data: result,
    });
});

export const testController = { getAllTests, getSingleTest, createTest, updateTest, deleteTest };
