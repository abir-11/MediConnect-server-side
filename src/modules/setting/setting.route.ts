import { Router } from "express";
import { Role } from "../../../prisma/generated/prisma/enums";
import { auth } from "../../middleware/auth";
import { settingController } from "./setting.controller";

const router = Router();

router.get("/", auth(Role.ADMIN), settingController.getSetting);
router.patch("/", auth(Role.ADMIN), settingController.updateSetting);

export const settingRoutes = router;
