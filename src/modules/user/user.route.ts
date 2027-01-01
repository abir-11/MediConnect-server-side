import { Router } from "express";
import { Role } from "../../../prisma/generated/prisma/enums";
import { auth } from "../../middleware/auth";
import { userController } from "./user.controller";

const router = Router();

router.get("/", auth(Role.ADMIN), userController.getAllUsers);
router.patch("/:id/status", auth(Role.ADMIN), userController.updateUserStatus);
router.patch("/:id/reset-password", auth(Role.ADMIN), userController.resetPassword);

export const userRoutes = router;
