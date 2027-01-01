import { Request, Response } from "express";
import { catchAsync } from "../../utils/catchAsync";
import { sendPdf } from "../../utils/sendPdf";
import { invoiceService } from "./invoice.service";

const getInvoicePdf = catchAsync(async (req: Request, res: Response) => {
    const { filename, file } = await invoiceService.getInvoicePdf(req.user!, req.params.bookingId as string);
    sendPdf(res, filename, file);
});

export const invoiceController = { getInvoicePdf };
