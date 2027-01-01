import { Router } from "express";
import { sampleController } from "./sample.controller";

const router = Router();

router.get("/track/:code", sampleController.trackSample);

export const sampleRoutes = router;
