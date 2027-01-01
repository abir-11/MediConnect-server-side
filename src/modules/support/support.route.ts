import { Router } from "express";
import { Role } from "../../../prisma/generated/prisma/enums";
import { auth } from "../../middleware/auth";
import { supportController } from "./support.controller";

const router = Router();

router.post("/", supportController.createMessage);
router.get("/", auth(Role.ADMIN), supportController.getMessages);
router.patch("/:id/status", auth(Role.ADMIN), supportController.updateStatus);

export const supportRoutes = router;
