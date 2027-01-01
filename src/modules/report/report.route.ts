import { Router } from "express";
import { Role } from "../../../prisma/generated/prisma/enums";
import { auth } from "../../middleware/auth";
import { reportController } from "./report.controller";

const router = Router();

router.get("/", auth(Role.PATIENT, Role.LAB, Role.ADMIN), reportController.getReports);
router.get("/trends", auth(Role.PATIENT), reportController.getTrends);
router.get("/:bookingId", auth(), reportController.getSingleReport);
router.get("/:bookingId/pdf", auth(), reportController.getReportPdf);
router.post("/:bookingId", auth(Role.LAB), reportController.publishReport);

export const reportRoutes = router;
