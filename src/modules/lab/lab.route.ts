import { Router } from "express";
import { Role } from "../../../prisma/generated/prisma/enums";
import { auth } from "../../middleware/auth";
import { labController } from "./lab.controller";

const router = Router();

router.get("/", labController.getAllLabs);
// The "me" and "collectors" routes must stay above "/:id"
router.get("/me", auth(Role.LAB), labController.getMyLab);
router.patch("/me", auth(Role.LAB), labController.updateMyLab);
router.get("/me/tests", auth(Role.LAB), labController.getMyTests);
router.put("/me/tests", auth(Role.LAB), labController.saveMyTest);
router.delete("/me/tests/:testId", auth(Role.LAB), labController.removeMyTest);
router.get("/collectors", auth(Role.LAB), labController.getCollectors);
router.get("/:id", labController.getSingleLab);
router.patch("/:id/pricing", auth(Role.ADMIN), labController.updatePricing);

export const labRoutes = router;
