import httpStatus from "http-status";
import { Role } from "../../../prisma/generated/prisma/enums";
import { TAuthUser } from "../../middleware/auth";
import { AppError } from "../../utils/AppError";
import { formatDate } from "../../utils/dates";
import { bdt, PdfDocument } from "../../utils/pdf";
import { bookingPerson, findBooking } from "../booking/booking.shared";

const METHODS = { ONLINE: "Online", CASH: "Cash at collection" };

const getInvoicePdf = async (user: TAuthUser, bookingId: string) => {
    if (user.role === Role.COLLECTOR) throw new AppError(httpStatus.FORBIDDEN, "You cannot open invoices");
    const booking = await findBooking(user, bookingId);
    const { payment } = booking;

    const pdf = new PdfDocument("Booking Invoice", `INV-${booking.code}`);
    pdf.details([
        ["Billed to", booking.patient.name],
        ["Test for", bookingPerson(booking)],
        ["Laboratory", `${booking.lab.name}, ${booking.lab.area}, ${booking.lab.city}`],
        ["Invoice date", formatDate(booking.createdAt)],
        ["Collection", `${formatDate(booking.collectionDate)}, ${booking.slot}`],
        ["Address", booking.address],
        ["Payment", payment ? `${payment.status} - ${payment.provider ?? METHODS[payment.method]}` : "-"],
        ["Transaction ID", payment?.transactionId ?? "-"],
    ]);
    pdf.heading("Tests and packages");
    pdf.table(
        [
            { label: "Item", width: 0.75 },
            { label: "Price", width: 0.25, align: "right" },
        ],
        booking.items.map((item) => [item.name, bdt(item.originalPrice)]),
    );
    pdf.totals([
        ["Subtotal", bdt(booking.subtotal)],
        ["Discount", booking.discount ? `- ${bdt(booking.discount)}` : bdt(0)],
        ["Home collection", bdt(booking.collectionFee)],
        ["Total", bdt(booking.total)],
    ]);
    if (user.role !== Role.PATIENT) {
        pdf.paragraph(`Platform commission (${booking.commissionRate}%): ${bdt(booking.commissionAmount)}. Not shown on the patient copy.`);
    }
    return { filename: `invoice-${booking.code}.pdf`, file: pdf.build("Online payments are dummy transactions") };
};

export const invoiceService = { getInvoicePdf };
