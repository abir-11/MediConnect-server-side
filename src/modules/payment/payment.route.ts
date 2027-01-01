import { Router } from "express";
import { Role } from "../../../prisma/generated/prisma/enums";
import { auth } from "../../middleware/auth";
import { paymentController } from "./payment.controller";

const router = Router();

router.get("/", auth(Role.PATIENT, Role.LAB, Role.ADMIN), paymentController.getPayments);
router.post("/:bookingId/pay", auth(Role.PATIENT), paymentController.payBooking);

export const paymentRoutes = router;
