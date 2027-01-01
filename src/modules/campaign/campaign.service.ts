import httpStatus from "http-status";
import { Campaign } from "../../../prisma/generated/prisma/client";
import { CampaignAudience } from "../../../prisma/generated/prisma/enums";
import { prisma } from "../../lib/prisma";
import { TAuthUser } from "../../middleware/auth";
import { AppError } from "../../utils/AppError";
import * as v from "../../utils/validate";
import { notify } from "../notification/notification.service";
import { ICampaignPayload } from "./campaign.interface";

const getAllCampaigns = () => prisma.campaign.findMany({ orderBy: { createdAt: "desc" } });

/** Shown on the public home page. */
const getActiveCampaigns = () =>
    prisma.campaign.findMany({
        where: {
            status: "PUBLISHED",
            audience: "ALL",
            publishAt: { gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) },
        },
        orderBy: { publishAt: "desc" },
        take: 3,
        select: { id: true, title: true, body: true, imageUrl: true, publishAt: true },
    });

const publish = async (campaign: Campaign) => {
    // Only the call that flips the status sends the notifications
    const { count } = await prisma.campaign.updateMany({
        where: { id: campaign.id, status: "SCHEDULED" },
        data: { status: "PUBLISHED", publishAt: new Date() },
    });
    if (!count) return;
    const users = await prisma.user.findMany({
        where: { status: "APPROVED", role: campaign.audience === "ALL" ? { not: "ADMIN" } : campaign.audience },
        select: { id: true },
    });
    await notify(users.map((user) => user.id), campaign.title, campaign.body);
};

const createCampaign = async (user: TAuthUser, payload: ICampaignPayload) => {
    const day = v.date(payload.publishDate, "Publish date").toISOString().slice(0, 10);
    const campaign = await prisma.campaign.create({
        data: {
            createdById: user.id,
            title: v.text(payload.title, "Title", 150),
            body: v.text(payload.body, "Message", 2000),
            audience: v.oneOf(payload.audience, CampaignAudience, "Audience"),
            imageUrl: v.fileUrl(payload.imageUrl, "Banner"),
            publishAt: new Date(`${day}T00:00:00+06:00`),
        },
    });
    if (campaign.publishAt <= new Date()) await publish(campaign);
    return prisma.campaign.findUniqueOrThrow({ where: { id: campaign.id } });
};

const publishNow = async (id: string) => {
    const campaign = await prisma.campaign.findUnique({ where: { id } });
    if (!campaign) throw new AppError(httpStatus.NOT_FOUND, "Campaign not found");
    await publish(campaign);
    return prisma.campaign.findUniqueOrThrow({ where: { id } });
};

const deleteCampaign = async (id: string) => {
    await prisma.campaign.delete({ where: { id } });
    return null;
};

/** Run by the cron job in server.ts. */
export const publishDueCampaigns = async () => {
    const due = await prisma.campaign.findMany({ where: { status: "SCHEDULED", publishAt: { lte: new Date() } } });
    for (const campaign of due) await publish(campaign);
};

export const campaignService = { getAllCampaigns, getActiveCampaigns, createCampaign, publishNow, deleteCampaign };
