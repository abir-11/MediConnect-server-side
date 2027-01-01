import httpStatus from "http-status";
import { prisma } from "../../lib/prisma";
import { AppError } from "../../utils/AppError";
import { bookingPerson } from "../booking/booking.shared";

/** "Nadia Rahman" becomes "N*** R***": the tracker is public. */
const maskName = (name: string) =>
    name
        .split(/\s+/)
        .map((part) => `${[...part][0]}***`)
        .join(" ");

const trackSample = async (code: string) => {
    const sample = await prisma.sample.findUnique({
        where: { code: code.trim().toUpperCase() },
        include: {
            booking: {
                select: {
                    status: true,
                    collectionDate: true,
                    patient: { select: { name: true } },
                    familyMember: { select: { name: true } },
                    lab: { select: { name: true, area: true } },
                    logs: { orderBy: { createdAt: "asc" }, select: { status: true, createdAt: true } },
                },
            },
        },
    });
    if (!sample) throw new AppError(httpStatus.NOT_FOUND, "No sample found with this ID");

    const { booking } = sample;
    return {
        code: sample.code,
        sampleType: sample.sampleType,
        collectedAt: sample.collectedAt,
        status: booking.status,
        collectionDate: booking.collectionDate,
        patient: maskName(bookingPerson(booking)),
        lab: booking.lab,
        logs: booking.logs,
    };
};

export const sampleService = { trackSample };
