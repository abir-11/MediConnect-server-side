import httpStatus from "http-status";
import { Prisma, ReportResult } from "../../../prisma/generated/prisma/client";
import { Role } from "../../../prisma/generated/prisma/enums";
import { prisma } from "../../lib/prisma";
import { TAuthUser } from "../../middleware/auth";
import { AppError } from "../../utils/AppError";
import { formatDate } from "../../utils/dates";
import { TPagination } from "../../utils/pagination";
import { PdfDocument } from "../../utils/pdf";
import * as v from "../../utils/validate";
import { bookingPerson, bookingScope, findBooking, moveBooking } from "../booking/booking.shared";
import { analyseReport } from "../insight/insight.report";
import { notify } from "../notification/notification.service";
import { IReportFilter, IReportPayload, IReportResultPayload } from "./report.interface";

const reportInclude = {
    results: { orderBy: { position: "asc" } },
    booking: {
        select: {
            id: true,
            code: true,
            familyMemberId: true,
            collectionDate: true,
            patient: { select: { id: true, name: true } },
            familyMember: { select: { id: true, name: true, relationship: true, gender: true } },
            lab: { select: { id: true, name: true, area: true, city: true } },
            items: { select: { name: true } },
            samples: { select: { code: true, sampleType: true, collectedAt: true } },
        },
    },
} satisfies Prisma.ReportInclude;

const parseResult = (row: IReportResultPayload, position: number) => {
    const limit = (value: unknown, label: string) =>
        value === undefined || value === null || value === "" ? null : v.decimal(value, label, -1_000_000, 100_000_000);
    const result = {
        position,
        parameter: v.text(row?.parameter, "Parameter", 120),
        value: v.text(row?.value, "Result value", 120),
        unit: v.optionalText(row?.unit, "Unit", 40),
        refLow: limit(row?.refLow, "Reference low"),
        refHigh: limit(row?.refHigh, "Reference high"),
    };
    if (result.refLow !== null && result.refHigh !== null && result.refLow > result.refHigh) {
        throw new AppError(httpStatus.BAD_REQUEST, `${result.parameter}: the low limit is above the high limit`);
    }
    return result;
};

/** Publishes the report. Calling it again replaces a report that had a mistake. */
const publishReport = async (user: TAuthUser, bookingId: string, payload: IReportPayload) => {
    const booking = await findBooking(user, bookingId);
    const rows = payload.results ?? [];
    if (!Array.isArray(rows) || rows.length > 100) throw new AppError(httpStatus.BAD_REQUEST, "Results are not valid");
    const results = rows.map(parseResult);
    const data = {
        signedBy: v.text(payload.signedBy, "Signed by", 120),
        remarks: v.optionalText(payload.remarks, "Remarks", 2000) ?? null,
        fileUrl: v.fileUrl(payload.fileUrl, "Report file") ?? null,
    };
    if (!results.length && !data.fileUrl) {
        throw new AppError(httpStatus.BAD_REQUEST, "Add the results or upload the report file");
    }

    const isCorrection = booking.status === "REPORT_READY";
    await moveBooking({
        id: bookingId,
        userId: user.id,
        from: [isCorrection ? "REPORT_READY" : "PROCESSING"],
        to: "REPORT_READY",
        note: isCorrection ? "Report corrected" : null,
        also: (tx) =>
            tx.report.upsert({
                where: { bookingId },
                create: { bookingId, ...data, results: { create: results } },
                update: { ...data, results: { deleteMany: {}, create: results } },
            }),
    });
    await notify(
        [booking.patientId],
        isCorrection ? "Report corrected" : "Report ready",
        `The report for ${bookingPerson(booking)} (${booking.code}) is ready to view.`,
    );
    return prisma.report.findUniqueOrThrow({ where: { bookingId }, include: reportInclude });
};

const getReports = async (user: TAuthUser, filter: IReportFilter, { page, limit, skip }: TPagination) => {
    const where: Prisma.ReportWhereInput = {
        booking: {
            AND: [
                bookingScope(user),
                { familyMemberId: filter.familyMemberId === "self" ? null : filter.familyMemberId },
                filter.search
                    ? {
                          OR: [
                              { code: { contains: filter.search, mode: "insensitive" } },
                              { items: { some: { name: { contains: filter.search, mode: "insensitive" } } } },
                          ],
                      }
                    : {},
            ],
        },
    };
    const [data, total] = await Promise.all([
        prisma.report.findMany({ where, orderBy: { publishedAt: "desc" }, skip, take: limit, include: reportInclude }),
        prisma.report.count({ where }),
    ]);
    return { data, meta: { page, limit, total } };
};

/** Every measured value of one person over time, oldest first. Without an id it is the account holder. */
const getTrends = async (user: TAuthUser, familyMemberId?: string) => {
    const reports = await prisma.report.findMany({
        where: { booking: { patientId: user.id, familyMemberId: !familyMemberId || familyMemberId === "self" ? null : familyMemberId } },
        orderBy: { publishedAt: "desc" },
        take: 100,
        select: { bookingId: true, publishedAt: true, results: { orderBy: { position: "asc" } } },
    });

    type TTrend = Pick<ReportResult, "parameter" | "unit" | "refLow" | "refHigh"> & {
        points: { bookingId: string; date: Date; value: number }[];
    };
    const trends = new Map<string, TTrend>();
    // Newest first, so the reference range shown is the latest one
    for (const { bookingId, publishedAt, results } of reports) {
        for (const { parameter, unit, refLow, refHigh, value } of results) {
            const number = value.trim() ? Number(value.replaceAll(",", "")) : NaN;
            if (!Number.isFinite(number)) continue;
            const key = `${parameter}|${unit ?? ""}`.toLowerCase();
            const trend = trends.get(key) ?? { parameter, unit, refLow, refHigh, points: [] };
            trend.points.unshift({ bookingId, date: publishedAt, value: number });
            trends.set(key, trend);
        }
    }
    return [...trends.values()].sort((a, b) => b.points.length - a.points.length || a.parameter.localeCompare(b.parameter));
};

const getSingleReport = async (user: TAuthUser, bookingId: string) => {
    // A collector carries the sample but has no reason to read the result
    if (user.role === Role.COLLECTOR) throw new AppError(httpStatus.FORBIDDEN, "You cannot open medical reports");
    const report = await prisma.report.findFirst({
        where: { bookingId, booking: bookingScope(user) },
        include: reportInclude,
    });
    if (!report) throw new AppError(httpStatus.NOT_FOUND, "Report not found");
    return { ...report, analysis: analyseReport(report.results) };
};

export const resultFlag = ({ value, refLow, refHigh }: Pick<ReportResult, "value" | "refLow" | "refHigh">) => {
    const number = Number(value);
    if (!value.trim() || Number.isNaN(number) || (refLow === null && refHigh === null)) return "";
    if (refLow !== null && number < refLow) return "Low";
    if (refHigh !== null && number > refHigh) return "High";
    return "Normal";
};

export const referenceRange = ({ refLow, refHigh }: Pick<ReportResult, "refLow" | "refHigh">) => {
    if (refLow !== null && refHigh !== null) return `${refLow} - ${refHigh}`;
    if (refHigh !== null) return `Up to ${refHigh}`;
    return refLow !== null ? `${refLow} or more` : "-";
};

const getReportPdf = async (user: TAuthUser, bookingId: string) => {
    const report = await getSingleReport(user, bookingId);
    const { booking } = report;
    const pdf = new PdfDocument("Diagnostic Test Report", booking.code);
    pdf.details([
        ["Patient", bookingPerson(booking)],
        ["Laboratory", `${booking.lab.name}, ${booking.lab.area}`],
        ["Sample ID", booking.samples.map((sample) => `${sample.code} (${sample.sampleType})`).join(", ") || "-"],
        ["Tests", booking.items.map((item) => item.name).join(", ")],
        ["Collected", formatDate(booking.samples[0]?.collectedAt ?? booking.collectionDate)],
        ["Reported", formatDate(report.publishedAt)],
    ]);
    pdf.heading("Results");
    if (report.results.length) {
        pdf.table(
            [
                { label: "Parameter", width: 0.36 },
                { label: "Result", width: 0.18 },
                { label: "Unit", width: 0.14 },
                { label: "Reference", width: 0.2 },
                { label: "Flag", width: 0.12 },
            ],
            report.results.map((row) => [row.parameter, row.value, row.unit ?? "", referenceRange(row), resultFlag(row)]),
        );
    } else {
        pdf.paragraph("The laboratory uploaded the full report as a separate file. Open it from Medical Reports.");
    }
    if (report.remarks) {
        pdf.heading("Remarks");
        pdf.paragraph(report.remarks);
    }
    pdf.paragraph(`Authorised by: ${report.signedBy}`);
    return { filename: `report-${booking.code}.pdf`, file: pdf.build("Please discuss these results with your doctor") };
};

export const reportService = { publishReport, getReports, getTrends, getSingleReport, getReportPdf };
