import { Router } from "express";
import { auth } from "../../middleware/auth";
import { notificationController } from "./notification.controller";

const router = Router();

router.get("/", auth(), notificationController.getMyNotifications);
router.patch("/read-all", auth(), notificationController.markAllRead);

export const notificationRoutes = router;
