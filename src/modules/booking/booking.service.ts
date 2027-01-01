import { timingSafeEqual } from "crypto";
import httpStatus from "http-status";
import { Booking, Prisma } from "../../../prisma/generated/prisma/client";
import { BookingStatus, FailureReason, PaymentMethod, Role } from "../../../prisma/generated/prisma/enums";
import { prisma } from "../../lib/prisma";
import { cache } from "../../lib/redis";
import { TAuthUser } from "../../middleware/auth";
import { AppError } from "../../utils/AppError";
import { randomCode, randomOtp } from "../../utils/code";
import { dateOnly, formatDate, todayInDhaka } from "../../utils/dates";
import { TPagination } from "../../utils/pagination";
import * as v from "../../utils/validate";
import { predictTurnaround, predictVisitRisk } from "../insight/insight.prediction";
import { notify } from "../notification/notification.service";
import { getSetting } from "../setting/setting.service";
import { FAILURE_LABELS, MAX_DAYS_AHEAD, SLOT_START, SLOTS } from "./booking.constant";
import {
    IBookingFilter,
    ICreateBookingPayload,
    IFailVisitPayload,
    IReschedulePayload,
    IVerifyOtpPayload,
} from "./booking.interface";
import { bookingInclude, bookingPerson, bookingScope, findBooking, moveBooking, presentBooking, refundPayment } from "./booking.shared";

const OTP_TTL = 60 * 60 * 24;
const OTP_TRIES = 5;
const OTP_TRY_WINDOW = 60 * 15;
const otpKey = (bookingId: string) => `otp:${bookingId}`;
const otpTriesKey = (bookingId: string) => `otp-tries:${bookingId}`;

const parseVisitTime = (rawDate: unknown, rawSlot: unknown) => {
    const collectionDate = v.date(rawDate, "Collection date");
    const index = SLOTS.indexOf(rawSlot as string);
    if (index < 0) throw new AppError(httpStatus.BAD_REQUEST, "Choose a valid time slot");

    const today = dateOnly(todayInDhaka());
    const days = (collectionDate.getTime() - today.getTime()) / (24 * 60 * 60 * 1000);
    if (days < 0 || days > MAX_DAYS_AHEAD) {
        throw new AppError(httpStatus.BAD_REQUEST, `Collection date must be within the next ${MAX_DAYS_AHEAD} days`);
    }
    const hour = Number(new Date().toLocaleString("en-US", { hour: "numeric", hourCycle: "h23", timeZone: "Asia/Dhaka" }));
    if (days === 0 && hour >= SLOT_START[index]) {
        throw new AppError(httpStatus.BAD_REQUEST, "That time slot has already started. Choose a later one");
    }
    return { collectionDate, slot: SLOTS[index] };
};

const createBooking = async (user: TAuthUser, payload: ICreateBookingPayload) => {
    const testIds = v.idList(payload.testIds, "Tests");
    const packageIds = v.idList(payload.packageIds, "Packages");
    if (!testIds.length && !packageIds.length) throw new AppError(httpStatus.BAD_REQUEST, "Select at least one test or package");

    const visit = parseVisitTime(payload.collectionDate, payload.slot);
    const address = v.text(payload.address, "Address", 500);
    const instructions = v.optionalText(payload.instructions, "Instructions");
    const prescriptionUrl = v.fileUrl(payload.prescriptionUrl, "Prescription");
    const method = v.oneOf(payload.paymentMethod, PaymentMethod, "Payment method");

    const lab = await prisma.labProfile.findFirst({
        where: { id: v.text(payload.labId, "Laboratory"), user: { status: "APPROVED" } },
    });
    if (!lab) throw new AppError(httpStatus.NOT_FOUND, "Laboratory not found");

    if (payload.familyMemberId) {
        const member = await prisma.familyMember.findFirst({
            where: { id: v.text(payload.familyMemberId, "Family member"), patientId: user.id, isActive: true },
        });
        if (!member) throw new AppError(httpStatus.NOT_FOUND, "Family member not found");
    }

    // Prices always come from the database, never from the request
    const [tests, packages, setting] = await Promise.all([
        prisma.labTest.findMany({
            where: { labId: lab.id, testId: { in: testIds }, isAvailable: true, test: { isActive: true, category: { isActive: true } } },
            include: { test: { select: { name: true } } },
        }),
        prisma.healthPackage.findMany({ where: { labId: lab.id, id: { in: packageIds }, isActive: true } }),
        getSetting(),
    ]);
    if (tests.length !== testIds.length || packages.length !== packageIds.length) {
        throw new AppError(httpStatus.BAD_REQUEST, "This laboratory does not offer one of the selected tests");
    }

    const items = [
        ...tests.map((offer) => ({ testId: offer.testId, name: offer.test.name, price: offer.price, originalPrice: offer.price })),
        ...packages.map((pack) => ({ packageId: pack.id, name: pack.name, price: pack.price, originalPrice: pack.originalPrice })),
    ];
    const subtotal = items.reduce((sum, item) => sum + item.originalPrice, 0);
    const testsTotal = items.reduce((sum, item) => sum + item.price, 0);
    const collectionFee = lab.collectionFee ?? setting.collectionFee;
    const commissionRate = lab.commissionRate ?? setting.commissionRate;
    const total = testsTotal + collectionFee;

    const booking = await prisma.booking.create({
        data: {
            code: randomCode("MC", 6),
            patientId: user.id,
            familyMemberId: payload.familyMemberId || null,
            labId: lab.id,
            address,
            ...visit,
            instructions,
            prescriptionUrl,
            subtotal,
            discount: subtotal - testsTotal,
            collectionFee,
            total,
            commissionRate,
            commissionAmount: Math.round((testsTotal * commissionRate) / 100),
            promisedHours: Math.max(...[...tests, ...packages].map((offer) => offer.deliveryHours)),
            items: { create: items },
            logs: { create: { status: "PENDING", userId: user.id } },
            payment: { create: { amount: total, method } },
        },
        include: bookingInclude,
    });
    await notify([lab.userId], "New booking request", `${booking.code} is waiting for your approval.`);
    return presentBooking(booking, user);
};

const getBookings = async (user: TAuthUser, filter: IBookingFilter, { page, limit, skip }: TPagination) => {
    const where: Prisma.BookingWhereInput = {
        AND: [
            bookingScope(user),
            {
                status: filter.status && v.oneOf(filter.status, BookingStatus, "Status"),
                familyMemberId: filter.familyMemberId === "self" ? null : filter.familyMemberId,
                collectionDate: filter.date === "today" ? dateOnly(todayInDhaka()) : undefined,
            },
            filter.search
                ? {
                      OR: [
                          { code: { contains: filter.search, mode: "insensitive" } },
                          { samples: { some: { code: { contains: filter.search, mode: "insensitive" } } } },
                          { patient: { name: { contains: filter.search, mode: "insensitive" } } },
                          { familyMember: { name: { contains: filter.search, mode: "insensitive" } } },
                          { items: { some: { name: { contains: filter.search, mode: "insensitive" } } } },
                      ],
                  }
                : {},
        ],
    };
    const [bookings, total] = await Promise.all([
        prisma.booking.findMany({ where, orderBy: { createdAt: "desc" }, skip, take: limit, include: bookingInclude }),
        prisma.booking.count({ where }),
    ]);
    return { data: bookings.map((booking) => presentBooking(booking, user)), meta: { page, limit, total } };
};

const BEFORE_VISIT: BookingStatus[] = ["PENDING", "APPROVED", "ASSIGNED"];
const IN_LAB: BookingStatus[] = ["COLLECTED", "RECEIVED", "PROCESSING"];

/** Visit risk before the collection, and report time after it. */
const getPrediction = async ({ id, patientId, labId, status, slot, collectionDate, promisedHours }: Booking) => {
    if (BEFORE_VISIT.includes(status)) {
        const [pastVisits, pastFailures, tests] = await Promise.all([
            prisma.booking.count({ where: { patientId, id: { not: id } } }),
            prisma.bookingStatusLog.count({ where: { status: "FAILED", booking: { patientId } } }),
            getBookedTests(prisma, id),
        ]);
        const leadDays = Math.round((collectionDate.getTime() - dateOnly(todayInDhaka()).getTime()) / 86_400_000);
        const visit = predictVisitRisk({
            fastingHours: Math.max(0, ...tests.map((test) => test.fastingHours)),
            slotHour: SLOT_START[SLOTS.indexOf(slot)] ?? 10,
            leadDays: Math.max(0, leadDays),
            pastVisits,
            pastFailures,
        });
        return { visit, turnaround: null };
    }
    if (IN_LAB.includes(status)) {
        const [labActiveLoad, tests] = await Promise.all([
            prisma.booking.count({ where: { labId, status: { in: IN_LAB } } }),
            getBookedTests(prisma, id),
        ]);
        const turnaround = predictTurnaround({
            promisedHours,
            testCount: Math.max(1, tests.length),
            labActiveLoad,
            hasCulture: promisedHours >= 72 && tests.some((test) => test.category.name === "Microbiology"),
        });
        return { visit: null, turnaround };
    }
    return null;
};

const getSingleBooking = async (user: TAuthUser, id: string) => {
    const booking = await findBooking(user, id);
    const visible = presentBooking(booking, user);
    return user.role === Role.LAB ? { ...visible, prediction: await getPrediction(booking) } : visible;
};

/** Every single test in a booking, including the ones inside packages. */
const getBookedTests = (db: Prisma.TransactionClient, bookingId: string) =>
    db.test.findMany({
        where: {
            OR: [
                { bookingItems: { some: { bookingId } } },
                { packageItems: { some: { package: { bookingItems: { some: { bookingId } } } } } },
            ],
        },
        select: { sampleType: true, fastingHours: true, category: { select: { name: true } } },
    });

const approveBooking = async (user: TAuthUser, id: string) => {
    const booking = await findBooking(user, id);
    await moveBooking({ id, userId: user.id, from: ["PENDING"], to: "APPROVED" });
    await notify([booking.patientId], "Booking approved", `${booking.lab.name} approved ${booking.code}.`);
    return getSingleBooking(user, id);
};

const rejectBooking = async (user: TAuthUser, id: string, rawReason: unknown) => {
    const booking = await findBooking(user, id);
    const reason = v.text(rawReason, "Reason", 500);
    await moveBooking({
        id,
        userId: user.id,
        from: ["PENDING", "APPROVED"],
        to: "REJECTED",
        note: reason,
        data: { statusNote: reason },
        also: (tx) => refundPayment(tx, id),
    });
    await notify([booking.patientId], "Booking rejected", `${booking.lab.name} could not accept ${booking.code}: ${reason}`);
    return getSingleBooking(user, id);
};

/** Also approves a pending request, and reopens a failed visit so a collector can be assigned again. */
const rescheduleBooking = async (user: TAuthUser, id: string, payload: IReschedulePayload) => {
    const booking = await findBooking(user, id);
    const visit = parseVisitTime(payload.collectionDate, payload.slot);
    const keepsCollector = booking.status === "ASSIGNED";
    await moveBooking({
        id,
        userId: user.id,
        from: keepsCollector ? ["ASSIGNED"] : ["PENDING", "APPROVED", "FAILED"],
        to: keepsCollector ? "ASSIGNED" : "APPROVED",
        note: `Rescheduled to ${formatDate(visit.collectionDate)}, ${visit.slot}`,
        data: {
            ...visit,
            ...(keepsCollector ? {} : { collectorId: null, statusNote: null, failureReason: null, failureImage: null }),
        },
    });
    await notify(
        [booking.patientId, keepsCollector ? booking.collectorId : null],
        "Collection rescheduled",
        `${booking.code} is now on ${formatDate(visit.collectionDate)}, ${visit.slot}.`,
    );
    return getSingleBooking(user, id);
};

const assignCollector = async (user: TAuthUser, id: string, rawCollectorId: unknown) => {
    const booking = await findBooking(user, id);
    const collector = await prisma.user.findFirst({
        where: {
            id: v.text(rawCollectorId, "Collector"),
            role: "COLLECTOR",
            status: "APPROVED",
            collectorProfile: { isAvailable: true },
        },
    });
    if (!collector) throw new AppError(httpStatus.BAD_REQUEST, "This collector is not available");

    await moveBooking({
        id,
        userId: user.id,
        from: ["APPROVED", "ASSIGNED"],
        to: "ASSIGNED",
        note: `Assigned to ${collector.name}`,
        data: { collectorId: collector.id },
    });
    await notify([collector.id], "New collection visit", `${booking.code} on ${formatDate(booking.collectionDate)}, ${booking.slot}.`);
    await notify([booking.patientId], "Collector assigned", `${collector.name} will collect the sample for ${booking.code}.`);
    return getSingleBooking(user, id);
};

const startVisit = async (user: TAuthUser, id: string) => {
    const booking = await findBooking(user, id);
    await moveBooking({ id, userId: user.id, from: ["ASSIGNED"], to: "ON_THE_WAY" });
    await cache.set(otpKey(id), randomOtp(), OTP_TTL);
    await notify(
        [booking.patientId],
        "Collector on the way",
        `${user.name} is coming for ${booking.code}. Open the booking to see the OTP to share at the visit.`,
    );
    return getSingleBooking(user, id);
};

/** Only the patient can read the OTP; the collector has to ask for it at the door. */
const getOtp = async (user: TAuthUser, id: string) => {
    const booking = await findBooking(user, id);
    if (booking.status !== "ON_THE_WAY") {
        throw new AppError(httpStatus.CONFLICT, "The OTP appears when the collector is on the way");
    }
    let otp = await cache.get(otpKey(id));
    if (!otp) {
        otp = randomOtp();
        await cache.set(otpKey(id), otp, OTP_TTL);
    }
    return { otp };
};

const verifyOtp = async (user: TAuthUser, id: string, payload: IVerifyOtpPayload) => {
    const booking = await findBooking(user, id);
    if (booking.status !== "ON_THE_WAY") throw new AppError(httpStatus.CONFLICT, "Start the visit before verifying the OTP");
    const otp = v.text(payload.otp, "OTP", 6);

    const tries = await cache.increment(otpTriesKey(id), OTP_TRY_WINDOW);
    if (tries > OTP_TRIES) throw new AppError(httpStatus.TOO_MANY_REQUESTS, "Too many wrong codes. Try again in 15 minutes");

    const expected = await cache.get(otpKey(id));
    const matched = expected?.length === otp.length && timingSafeEqual(Buffer.from(expected), Buffer.from(otp));
    if (!matched) throw new AppError(httpStatus.BAD_REQUEST, "The OTP is not correct. Ask the patient to check it in the app");

    await moveBooking({
        id,
        userId: user.id,
        from: ["ON_THE_WAY"],
        to: "COLLECTED",
        note: "Verified with patient OTP",
        also: async (tx) => {
            // One tube per kind of sample, each with its own label
            const tests = await getBookedTests(tx, id);
            const types = [...new Set(tests.map((test) => test.sampleType))];
            await tx.sample.createMany({
                data: (types.length ? types : ["Blood"]).map((sampleType) => ({
                    bookingId: id,
                    sampleType,
                    code: randomCode("SM", 8),
                })),
            });
            if (payload.cashReceived === true) {
                await tx.payment.updateMany({
                    where: { bookingId: id, status: "UNPAID" },
                    data: { status: "PAID", method: "CASH", provider: "Cash", transactionId: randomCode("CASH", 10), paidAt: new Date() },
                });
            }
        },
    });
    await Promise.all([cache.del(otpKey(id)), cache.del(otpTriesKey(id))]);
    await notify([booking.patientId, booking.lab.userId], "Sample collected", `The sample for ${booking.code} has been collected.`);
    return getSingleBooking(user, id);
};

const confirmHandover = async (user: TAuthUser, id: string, rawReceiver: unknown) => {
    const booking = await findBooking(user, id);
    const receivedBy = v.text(rawReceiver, "Received by", 120);
    if (booking.status !== "COLLECTED") throw new AppError(httpStatus.CONFLICT, "Only a collected sample can be handed over");

    const { count } = await prisma.sample.updateMany({
        where: { bookingId: id, handedOverAt: null },
        data: { handedOverAt: new Date(), receivedBy },
    });
    if (!count) throw new AppError(httpStatus.CONFLICT, "The handover is already confirmed");
    await prisma.bookingStatusLog.create({
        data: { bookingId: id, userId: user.id, status: "COLLECTED", note: `Handed over to ${receivedBy}` },
    });
    await notify([booking.lab.userId], "Sample handed over", `${user.name} handed over ${booking.code} to ${receivedBy}.`);
    return getSingleBooking(user, id);
};

const failVisit = async (user: TAuthUser, id: string, payload: IFailVisitPayload) => {
    const booking = await findBooking(user, id);
    const reason = v.oneOf(payload.reason, FailureReason, "Reason");
    const note = v.optionalText(payload.note, "Note", 500);
    const summary = [FAILURE_LABELS[reason], note].filter(Boolean).join(": ");
    await moveBooking({
        id,
        userId: user.id,
        from: ["ASSIGNED", "ON_THE_WAY"],
        to: "FAILED",
        note: summary,
        data: { failureReason: reason, statusNote: note ?? null, failureImage: v.fileUrl(payload.imageUrl, "Photo") },
    });
    await cache.del(otpKey(id));
    await notify([booking.patientId, booking.lab.userId], "Collection visit failed", `${booking.code}: ${summary}`);
    return getSingleBooking(user, id);
};

const LAB_STEPS = {
    RECEIVED: { from: "COLLECTED", title: "Sample received at lab" },
    PROCESSING: { from: "RECEIVED", title: "Sample is being processed" },
} as const;

/** REPORT_READY is set by publishing the report, not here. */
const updateStage = async (user: TAuthUser, id: string, rawStatus: unknown) => {
    const booking = await findBooking(user, id);
    const status = v.oneOf(rawStatus, { RECEIVED: "RECEIVED", PROCESSING: "PROCESSING" } as const, "Status");
    const step = LAB_STEPS[status];
    await moveBooking({
        id,
        userId: user.id,
        from: [step.from],
        to: status,
        also: (tx) =>
            status === "RECEIVED"
                ? tx.sample.updateMany({ where: { bookingId: id }, data: { receivedAt: new Date() } })
                : Promise.resolve(),
    });
    await notify([booking.patientId], step.title, `${booking.code} at ${booking.lab.name}.`);
    return getSingleBooking(user, id);
};

const cancelBooking = async (user: TAuthUser, id: string) => {
    const booking = await findBooking(user, id);
    await moveBooking({
        id,
        userId: user.id,
        from: ["PENDING", "APPROVED", "ASSIGNED"],
        to: "CANCELLED",
        note: "Cancelled by patient",
        also: (tx) => refundPayment(tx, id),
    });
    await notify([booking.lab.userId, booking.collectorId], "Booking cancelled", `${bookingPerson(booking)} cancelled ${booking.code}.`);
    return getSingleBooking(user, id);
};

export const bookingService = {
    createBooking,
    getBookings,
    getSingleBooking,
    approveBooking,
    rejectBooking,
    rescheduleBooking,
    assignCollector,
    startVisit,
    getOtp,
    verifyOtp,
    confirmHandover,
    failVisit,
    updateStage,
    cancelBooking,
};
