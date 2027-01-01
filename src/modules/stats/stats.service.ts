import httpStatus from "http-status";
import { Prisma } from "../../../prisma/generated/prisma/client";
import { Role } from "../../../prisma/generated/prisma/enums";
import { prisma } from "../../lib/prisma";
import { TAuthUser } from "../../middleware/auth";
import { AppError } from "../../utils/AppError";
import { dateOnly, monthOf, monthRange, recentMonths, todayInDhaka } from "../../utils/dates";
import { bdt, PdfDocument } from "../../utils/pdf";
import { bookingScope } from "../booking/booking.shared";
import { IMonthlyPoint, ITurnaround } from "./stats.interface";

const HOUR = 60 * 60 * 1000;

const getMonthly = async (scope: Prisma.BookingWhereInput): Promise<IMonthlyPoint[]> => {
    const months = recentMonths(6);
    const rows = await prisma.booking.findMany({
        where: { AND: [scope, { createdAt: { gte: monthRange(months[0]).start } }] },
        select: { createdAt: true, total: true, payment: { select: { status: true } } },
    });
    return months.map((month) => {
        const inMonth = rows.filter((row) => monthOf(row.createdAt) === month);
        return {
            month,
            bookings: inMonth.length,
            revenue: inMonth.filter((row) => row.payment?.status === "PAID").reduce((sum, row) => sum + row.total, 0),
        };
    });
};

/** Time from sample collection to the published report, per lab. */
const getTurnaround = async (where: Prisma.BookingWhereInput): Promise<ITurnaround[]> => {
    const rows = await prisma.booking.findMany({
        where: { AND: [where, { report: { isNot: null }, samples: { some: {} } }] },
        select: {
            promisedHours: true,
            lab: { select: { id: true, name: true } },
            report: { select: { publishedAt: true } },
            samples: { select: { collectedAt: true }, orderBy: { collectedAt: "asc" }, take: 1 },
        },
    });
    const byLab = new Map<string, { lab: string; hours: number[]; onTime: number }>();
    for (const row of rows) {
        const hours = (row.report!.publishedAt.getTime() - row.samples[0].collectedAt.getTime()) / HOUR;
        const entry = byLab.get(row.lab.id) ?? { lab: row.lab.name, hours: [], onTime: 0 };
        entry.hours.push(hours);
        if (hours <= row.promisedHours) entry.onTime += 1;
        byLab.set(row.lab.id, entry);
    }
    return [...byLab.entries()]
        .map(([labId, { lab, hours, onTime }]) => ({
            labId,
            lab,
            reports: hours.length,
            averageHours: Math.round((hours.reduce((sum, h) => sum + h, 0) / hours.length) * 10) / 10,
            onTimeRate: Math.round((onTime / hours.length) * 100),
        }))
        .sort((a, b) => b.reports - a.reports);
};

const getPaid = async (where: Prisma.BookingWhereInput) => {
    const result = await prisma.booking.aggregate({
        where: { AND: [where, { payment: { status: "PAID" } }] },
        _sum: { total: true, commissionAmount: true },
    });
    return { revenue: result._sum.total ?? 0, commission: result._sum.commissionAmount ?? 0 };
};

const getStatusCounts = async (where: Prisma.BookingWhereInput) => {
    const groups = await prisma.booking.groupBy({ by: ["status"], where, _count: { _all: true } });
    return Object.fromEntries(groups.map((group) => [group.status, group._count._all])) as Record<string, number>;
};

const getStats = async (user: TAuthUser) => {
    const scope = bookingScope(user);
    const [statusCounts, todayVisits] = await Promise.all([
        getStatusCounts(scope),
        prisma.booking.count({
            where: { AND: [scope, { collectionDate: dateOnly(todayInDhaka()), status: { in: ["APPROVED", "ASSIGNED", "ON_THE_WAY"] } }] },
        }),
    ]);
    const base = {
        statusCounts,
        totalBookings: Object.values(statusCounts).reduce((sum, count) => sum + count, 0),
        todayVisits,
    };

    if (user.role === Role.COLLECTOR) {
        const failedVisits = await prisma.bookingStatusLog.count({ where: { userId: user.id, status: "FAILED" } });
        return { ...base, failedVisits };
    }
    if (user.role === Role.PATIENT) {
        const familyMembers = await prisma.familyMember.count({ where: { patientId: user.id, isActive: true } });
        return { ...base, familyMembers };
    }

    const [monthly, turnaround, paid] = await Promise.all([getMonthly(scope), getTurnaround(scope), getPaid(scope)]);
    if (user.role === Role.LAB) return { ...base, monthly, turnaround, ...paid };

    const accounts = await prisma.user.groupBy({ by: ["role", "status"], _count: { _all: true } });
    return {
        ...base,
        monthly,
        turnaround,
        ...paid,
        accounts: accounts.map((row) => ({ role: row.role, status: row.status, count: row._count._all })),
    };
};

const getMonthlyReportPdf = async (month: unknown) => {
    if (typeof month !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
        throw new AppError(httpStatus.BAD_REQUEST, "Month must look like 2026-01");
    }
    const { start, end } = monthRange(month);
    const where: Prisma.BookingWhereInput = { createdAt: { gte: start, lt: end } };
    const [counts, paid, turnaround, bookings] = await Promise.all([
        getStatusCounts(where),
        getPaid(where),
        getTurnaround(where),
        prisma.booking.findMany({
            where,
            select: { total: true, payment: { select: { status: true } }, status: true, lab: { select: { name: true } }, items: { select: { name: true } } },
        }),
    ]);
    const total = bookings.length;
    const completed = counts.REPORT_READY ?? 0;
    const unsuccessful = (counts.FAILED ?? 0) + (counts.REJECTED ?? 0) + (counts.CANCELLED ?? 0);

    const title = start.toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "Asia/Dhaka" });
    const pdf = new PdfDocument("Monthly Booking Report", title);
    pdf.details([
        ["Total bookings", String(total)],
        ["Reports delivered", String(completed)],
        ["Paid revenue", bdt(paid.revenue)],
        ["Platform commission", bdt(paid.commission)],
    ]);
    pdf.heading("Booking status");
    pdf.bars([
        { label: "Completed", value: completed },
        { label: "In progress", value: total - completed - unsuccessful },
        { label: "Unsuccessful", value: unsuccessful },
    ]);

    pdf.heading("Laboratories");
    const labs = [...new Set(bookings.map((booking) => booking.lab.name))].sort();
    if (labs.length) {
        pdf.table(
            [
                { label: "Laboratory", width: 0.34 },
                { label: "Bookings", width: 0.13, align: "right" },
                { label: "Completed", width: 0.14, align: "right" },
                { label: "Paid revenue", width: 0.2, align: "right" },
                { label: "Avg. report time", width: 0.19, align: "right" },
            ],
            labs.map((lab) => {
                const rows = bookings.filter((booking) => booking.lab.name === lab);
                const speed = turnaround.find((row) => row.lab === lab);
                return [
                    lab,
                    String(rows.length),
                    String(rows.filter((row) => row.status === "REPORT_READY").length),
                    bdt(rows.filter((row) => row.payment?.status === "PAID").reduce((sum, row) => sum + row.total, 0)),
                    speed ? `${speed.averageHours} h` : "-",
                ];
            }),
        );
    } else {
        pdf.paragraph("No bookings were made in this month.");
    }

    const popular = new Map<string, number>();
    bookings.flatMap((booking) => booking.items).forEach((item) => popular.set(item.name, (popular.get(item.name) ?? 0) + 1));
    if (popular.size) {
        pdf.heading("Most booked tests and packages");
        pdf.bars([...popular].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([label, value]) => ({ label, value })));
    }
    return { filename: `monthly-report-${month}.pdf`, file: pdf.build("MediConnect administration") };
};

export const statsService = { getStats, getMonthlyReportPdf };
