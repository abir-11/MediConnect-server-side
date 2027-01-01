import { Router } from "express";
import { auth } from "../../middleware/auth";
import { invoiceController } from "./invoice.controller";

const router = Router();

router.get("/:bookingId/pdf", auth(), invoiceController.getInvoicePdf);

export const invoiceRoutes = router;
