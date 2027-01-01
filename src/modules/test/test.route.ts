import { Router } from "express";
import { Role } from "../../../prisma/generated/prisma/enums";
import { auth } from "../../middleware/auth";
import { testController } from "./test.controller";

const router = Router();

router.get("/", testController.getAllTests);
router.get("/:id", testController.getSingleTest);
router.post("/", auth(Role.ADMIN), testController.createTest);
router.patch("/:id", auth(Role.ADMIN), testController.updateTest);
router.delete("/:id", auth(Role.ADMIN), testController.deleteTest);

export const testRoutes = router;
