import { Router } from "express";
import { Role } from "../../../prisma/generated/prisma/enums";
import { auth } from "../../middleware/auth";
import { reviewController } from "./review.controller";

const router = Router();

router.get("/highlights", reviewController.getHighlights);
router.get("/me", auth(Role.LAB), reviewController.getMyLabReviews);
router.post("/:bookingId", auth(Role.PATIENT), reviewController.createReview);

export const reviewRoutes = router;
