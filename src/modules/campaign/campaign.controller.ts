import { Request, Response } from "express";
import httpStatus from "http-status";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import { campaignService } from "./campaign.service";

const getAllCampaigns = catchAsync(async (req: Request, res: Response) => {
    const result = await campaignService.getAllCampaigns();
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Campaigns fetched successfully",
        data: result,
    });
});

const getActiveCampaigns = catchAsync(async (req: Request, res: Response) => {
    const result = await campaignService.getActiveCampaigns();
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Campaigns fetched successfully",
        data: result,
    });
});

const createCampaign = catchAsync(async (req: Request, res: Response) => {
    const result = await campaignService.createCampaign(req.user!, req.body);
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.CREATED,
        message: "Campaign saved successfully",
        data: result,
    });
});

const publishNow = catchAsync(async (req: Request, res: Response) => {
    const result = await campaignService.publishNow(req.params.id as string);
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Campaign published successfully",
        data: result,
    });
});

const deleteCampaign = catchAsync(async (req: Request, res: Response) => {
    const result = await campaignService.deleteCampaign(req.params.id as string);
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Campaign deleted successfully",
        data: result,
    });
});

export const campaignController = { getAllCampaigns, getActiveCampaigns, createCampaign, publishNow, deleteCampaign };
