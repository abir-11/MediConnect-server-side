import { Router } from "express";
import { auth } from "../../middleware/auth";
import { chatController } from "./chat.controller";

const router = Router();

router.get("/", auth(), chatController.getContacts);
router.get("/:userId", auth(), chatController.getMessages);
router.post("/:userId", auth(), chatController.sendMessage);

export const chatRoutes = router;
