import httpStatus from "http-status";
import { Prisma } from "../../../prisma/generated/prisma/client";
import { BookingStatus, Role } from "../../../prisma/generated/prisma/enums";
import { prisma } from "../../lib/prisma";
import { TAuthUser } from "../../middleware/auth";
import { AppError } from "../../utils/AppError";

/** Limits every booking query to the rows this user is allowed to see. */
export const bookingScope = (user: TAuthUser): Prisma.BookingWhereInput => {
    if (user.role === Role.ADMIN) return {};
    if (user.role === Role.LAB) return { lab: { userId: user.id } };
    if (user.role === Role.COLLECTOR) return { collectorId: user.id };
    return { patientId: user.id };
};

export const bookingInclude = {
    patient: { select: { id: true, name: true, phone: true, email: true } },
    familyMember: { select: { id: true, name: true, relationship: true, phone: true, birthDate: true, gender: true } },
    lab: { select: { id: true, name: true, area: true, city: true, userId: true } },
    collector: { select: { id: true, name: true, phone: true } },
    items: true,
    samples: true,
    payment: true,
    review: true,
    logs: { orderBy: { createdAt: "asc" } },
    report: { select: { id: true, publishedAt: true, fileUrl: true } },
} satisfies Prisma.BookingInclude;

export type TBookingDetails = Prisma.BookingGetPayload<{ include: typeof bookingInclude }>;

/** The commission is between the lab and the platform, so others never receive it. */
export const presentBooking = <T extends { commissionRate: number; commissionAmount: number }>(booking: T, user: TAuthUser) => {
    if (user.role === Role.ADMIN || user.role === Role.LAB) return booking;
    const { commissionRate, commissionAmount, ...visible } = booking;
    return visible;
};

/** Who the test is for: the family member, or the account holder. */
export const bookingPerson = (booking: { patient: { name: string }; familyMember: { name: string } | null }) =>
    booking.familyMember?.name ?? booking.patient.name;

export const findBooking = async (user: TAuthUser, id: string): Promise<TBookingDetails> => {
    const booking = await prisma.booking.findFirst({ where: { id, ...bookingScope(user) }, include: bookingInclude });
    if (!booking) throw new AppError(httpStatus.NOT_FOUND, "Booking not found");
    return booking;
};

type TTransition = {
    id: string;
    userId: string;
    from: BookingStatus[];
    to: BookingStatus;
    note?: string | null;
    data?: Prisma.BookingUncheckedUpdateManyInput;
    /** Other writes that must succeed or fail together with the status change. */
    also?: (tx: Prisma.TransactionClient) => Promise<unknown>;
};

/** Moves a booking to its next status. The status check and the write are one step, so a double click cannot run twice. */
export const moveBooking = ({ id, userId, from, to, note, data, also }: TTransition) =>
    prisma.$transaction(async (tx) => {
        const { count } = await tx.booking.updateMany({
            where: { id, status: { in: from } },
            data: { ...data, status: to },
        });
        if (!count) {
            throw new AppError(httpStatus.CONFLICT, "This booking has already moved on. Refresh and try again");
        }
        await tx.bookingStatusLog.create({ data: { bookingId: id, userId, status: to, note } });
        await also?.(tx);
    });

/** Marks a paid booking as refunded when it will not go ahead. */
export const refundPayment = (tx: Prisma.TransactionClient, bookingId: string) =>
    tx.payment.updateMany({ where: { bookingId, status: "PAID" }, data: { status: "REFUNDED" } });
