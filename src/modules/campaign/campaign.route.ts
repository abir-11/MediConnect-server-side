import { Router } from "express";
import { Role } from "../../../prisma/generated/prisma/enums";
import { auth } from "../../middleware/auth";
import { campaignController } from "./campaign.controller";

const router = Router();

router.get("/active", campaignController.getActiveCampaigns);
router.get("/", auth(Role.ADMIN), campaignController.getAllCampaigns);
router.post("/", auth(Role.ADMIN), campaignController.createCampaign);
router.patch("/:id/publish", auth(Role.ADMIN), campaignController.publishNow);
router.delete("/:id", auth(Role.ADMIN), campaignController.deleteCampaign);

export const campaignRoutes = router;
