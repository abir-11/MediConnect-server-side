import { Router } from "express";
import { insightController } from "./insight.controller";

const router = Router();

router.post("/suggest-tests", insightController.suggestTests);

export const insightRoutes = router;
