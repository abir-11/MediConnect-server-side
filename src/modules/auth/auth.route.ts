import { Router } from "express";
import { auth } from "../../middleware/auth";
import { authController } from "./auth.controller";

const router = Router();

router.post("/register", authController.register);
router.post("/login", authController.login);
router.post("/refresh-token", authController.refreshToken);
router.post("/logout", authController.logout);
router.get("/me", auth(), authController.getMe);
router.patch("/me", auth(), authController.updateMe);
router.patch("/change-password", auth(), authController.changePassword);

export const authRoutes = router;
