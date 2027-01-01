import { Router } from "express";
import { Role } from "../../../prisma/generated/prisma/enums";
import { auth } from "../../middleware/auth";
import { familyController } from "./family.controller";

const router = Router();

router.get("/", auth(Role.PATIENT), familyController.getMyFamily);
router.post("/", auth(Role.PATIENT), familyController.addMember);
router.patch("/:id", auth(Role.PATIENT), familyController.updateMember);
router.delete("/:id", auth(Role.PATIENT), familyController.removeMember);

export const familyRoutes = router;
