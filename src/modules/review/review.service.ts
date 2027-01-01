import httpStatus from "http-status";
import { prisma } from "../../lib/prisma";
import { cache } from "../../lib/redis";
import { TAuthUser } from "../../middleware/auth";
import { AppError } from "../../utils/AppError";
import * as v from "../../utils/validate";
import { findBooking } from "../booking/booking.shared";
import { getOwnLab } from "../lab/lab.service";
import { IReviewPayload } from "./review.interface";

const createReview = async (user: TAuthUser, bookingId: string, payload: IReviewPayload) => {
    const booking = await findBooking(user, bookingId);
    if (booking.status !== "REPORT_READY") {
        throw new AppError(httpStatus.CONFLICT, "You can review a lab after the report is ready");
    }
    const review = await prisma.review.create({
        data: {
            bookingId,
            labId: booking.labId,
            patientId: user.id,
            rating: v.integer(payload.rating, "Rating", 1, 5),
            comment: v.optionalText(payload.comment, "Comment"),
        },
    });
    await cache.clearCatalog();
    return review;
};

/** Good recent reviews for the home page, with the last name shortened. */
const getHighlights = () =>
    cache.catalog("review-highlights", async () => {
        const reviews = await prisma.review.findMany({
            where: { rating: { gte: 4 }, comment: { not: null } },
            orderBy: { createdAt: "desc" },
            take: 4,
            select: {
                id: true,
                rating: true,
                comment: true,
                patient: { select: { name: true } },
                lab: { select: { name: true } },
            },
        });
        return reviews.map(({ patient, ...review }) => {
            const [first, ...rest] = patient.name.split(/\s+/);
            const last = rest.at(-1);
            return { ...review, name: last ? `${first} ${[...last][0]}.` : first };
        });
    });

const getMyLabReviews = async (user: TAuthUser) => {
    const lab = await getOwnLab(user);
    return prisma.review.findMany({
        where: { labId: lab.id },
        orderBy: { createdAt: "desc" },
        include: { patient: { select: { name: true } }, booking: { select: { code: true } } },
    });
};

export const reviewService = { createReview, getHighlights, getMyLabReviews };
