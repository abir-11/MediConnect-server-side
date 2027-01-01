import httpStatus from "http-status";
import { Prisma } from "../../../prisma/generated/prisma/client";
import { prisma } from "../../lib/prisma";
import { TAuthUser } from "../../middleware/auth";
import { AppError } from "../../utils/AppError";
import { randomCode } from "../../utils/code";
import { TPagination } from "../../utils/pagination";
import * as v from "../../utils/validate";
import { bookingScope, findBooking } from "../booking/booking.shared";
import { notify } from "../notification/notification.service";
import { IPayPayload } from "./payment.interface";

const PROVIDERS = { BKASH: "bKash", NAGAD: "Nagad", CARD: "Card" };

/** Dummy transaction: no gateway is called and no money moves. */
const payBooking = async (user: TAuthUser, bookingId: string, payload: IPayPayload) => {
    const booking = await findBooking(user, bookingId);
    const provider = v.oneOf(payload.provider, PROVIDERS, "Payment provider");
    if (["REJECTED", "CANCELLED"].includes(booking.status)) {
        throw new AppError(httpStatus.CONFLICT, "This booking is closed and cannot be paid");
    }
    const { count } = await prisma.payment.updateMany({
        where: { bookingId, status: "UNPAID" },
        data: { status: "PAID", method: "ONLINE", provider, transactionId: randomCode("TXN", 12), paidAt: new Date() },
    });
    if (!count) throw new AppError(httpStatus.CONFLICT, "This booking is already paid");
    await notify([booking.lab.userId], "Payment received", `${booking.code} was paid online (dummy transaction).`);
    return prisma.payment.findUniqueOrThrow({ where: { bookingId } });
};

const getPayments = async (user: TAuthUser, { page, limit, skip }: TPagination) => {
    const where: Prisma.PaymentWhereInput = { booking: bookingScope(user) };
    const [data, total] = await Promise.all([
        prisma.payment.findMany({
            where,
            orderBy: { createdAt: "desc" },
            skip,
            take: limit,
            include: {
                booking: {
                    select: {
                        id: true,
                        code: true,
                        status: true,
                        collectionDate: true,
                        patient: { select: { name: true } },
                        familyMember: { select: { name: true } },
                        lab: { select: { name: true } },
                        items: { select: { name: true } },
                    },
                },
            },
        }),
        prisma.payment.count({ where }),
    ]);
    return { data, meta: { page, limit, total } };
};

export const paymentService = { payBooking, getPayments };
