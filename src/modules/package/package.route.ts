import { Router } from "express";
import { Role } from "../../../prisma/generated/prisma/enums";
import { auth } from "../../middleware/auth";
import { packageController } from "./package.controller";

const router = Router();

router.get("/", packageController.getAllPackages);
router.get("/me", auth(Role.LAB), packageController.getMyPackages);
router.post("/", auth(Role.LAB), packageController.createPackage);
router.put("/:id", auth(Role.LAB), packageController.updatePackage);
router.patch("/:id/active", auth(Role.LAB), packageController.setPackageActive);
router.delete("/:id", auth(Role.LAB), packageController.deletePackage);

export const packageRoutes = router;
