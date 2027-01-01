import { Router } from "express";
import { Role } from "../../../prisma/generated/prisma/enums";
import { auth } from "../../middleware/auth";
import { bookingController } from "./booking.controller";

const router = Router();

router.get("/", auth(), bookingController.getBookings);
router.post("/", auth(Role.PATIENT), bookingController.createBooking);
router.get("/:id", auth(), bookingController.getSingleBooking);

// Patient
router.get("/:id/otp", auth(Role.PATIENT), bookingController.getOtp);
router.patch("/:id/cancel", auth(Role.PATIENT), bookingController.cancelBooking);

// Diagnostic lab
router.patch("/:id/approve", auth(Role.LAB), bookingController.approveBooking);
router.patch("/:id/reject", auth(Role.LAB), bookingController.rejectBooking);
router.patch("/:id/reschedule", auth(Role.LAB), bookingController.rescheduleBooking);
router.patch("/:id/assign", auth(Role.LAB), bookingController.assignCollector);
router.patch("/:id/stage", auth(Role.LAB), bookingController.updateStage);

// Sample collector
router.patch("/:id/start", auth(Role.COLLECTOR), bookingController.startVisit);
router.patch("/:id/verify-otp", auth(Role.COLLECTOR), bookingController.verifyOtp);
router.patch("/:id/handover", auth(Role.COLLECTOR), bookingController.confirmHandover);
router.patch("/:id/fail", auth(Role.COLLECTOR), bookingController.failVisit);

export const bookingRoutes = router;
