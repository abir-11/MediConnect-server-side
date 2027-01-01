import { Request, Response } from "express";
import httpStatus from "http-status";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import { authService } from "./auth.service";

const cookieOptions = {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
};

const register = catchAsync(async (req: Request, res: Response) => {
    const result = await authService.register(req.body);
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.CREATED,
        message: "Account created. An admin will review it before you can log in",
        data: result,
    });
});

const login = catchAsync(async (req: Request, res: Response) => {
    const result = await authService.login(req.body);
    res.cookie("accessToken", result.accessToken, cookieOptions);
    res.cookie("refreshToken", result.refreshToken, cookieOptions);
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Logged in successfully",
        data: result,
    });
});

const refreshToken = catchAsync(async (req: Request, res: Response) => {
    const result = await authService.refreshToken(req.cookies?.refreshToken || req.body?.refreshToken);
    res.cookie("accessToken", result.accessToken, cookieOptions);
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Token refreshed",
        data: result,
    });
});

const logout = catchAsync(async (req: Request, res: Response) => {
    const result = await authService.logout(req.cookies?.refreshToken || req.body?.refreshToken);
    res.clearCookie("accessToken", cookieOptions);
    res.clearCookie("refreshToken", cookieOptions);
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Logged out successfully",
        data: result,
    });
});

const getMe = catchAsync(async (req: Request, res: Response) => {
    const result = await authService.getMe(req.user!);
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Profile fetched successfully",
        data: result,
    });
});

const updateMe = catchAsync(async (req: Request, res: Response) => {
    const result = await authService.updateMe(req.user!, req.body);
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Profile updated successfully",
        data: result,
    });
});

const changePassword = catchAsync(async (req: Request, res: Response) => {
    const result = await authService.changePassword(req.user!, req.body);
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Password changed successfully",
        data: result,
    });
});

export const authController = { register, login, refreshToken, logout, getMe, updateMe, changePassword };
