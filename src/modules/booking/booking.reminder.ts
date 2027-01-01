import { prisma } from "../../lib/prisma";
import { dateOnly, todayInDhaka } from "../../utils/dates";
import { notify } from "../notification/notification.service";
import { bookingPerson } from "./booking.shared";

const DAY = 86_400_000;

/** Runs every evening: reminds patients and collectors about tomorrow's visits. */
export const sendVisitReminders = async () => {
    const tomorrow = new Date(dateOnly(todayInDhaka()).getTime() + DAY);
    const bookings = await prisma.booking.findMany({
        where: { collectionDate: tomorrow, status: { in: ["APPROVED", "ASSIGNED"] } },
        include: {
            patient: { select: { name: true } },
            familyMember: { select: { name: true } },
            items: {
                select: {
                    test: { select: { fastingHours: true } },
                    package: { select: { items: { select: { test: { select: { fastingHours: true } } } } } },
                },
            },
        },
    });
    for (const booking of bookings) {
        const tests = booking.items.flatMap((item) => [item.test, ...(item.package?.items.map(({ test }) => test) ?? [])]);
        const fasting = Math.max(0, ...tests.map((test) => test?.fastingHours ?? 0));
        const person = bookingPerson(booking);
        await notify(
            [booking.patientId],
            "Sample collection tomorrow",
            `${booking.code} for ${person} is tomorrow, ${booking.slot}.${fasting ? ` Please fast for ${fasting} hours before the visit.` : ""}`,
        );
        await notify([booking.collectorId], "Visit tomorrow", `${booking.code} for ${person} is tomorrow, ${booking.slot}.`);
    }
    return bookings.length;
};
