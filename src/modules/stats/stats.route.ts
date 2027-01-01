import { Router } from "express";
import { Role } from "../../../prisma/generated/prisma/enums";
import { auth } from "../../middleware/auth";
import { statsController } from "./stats.controller";

const router = Router();

router.get("/", auth(), statsController.getStats);
router.get("/monthly-report", auth(Role.ADMIN), statsController.getMonthlyReportPdf);

export const statsRoutes = router;
