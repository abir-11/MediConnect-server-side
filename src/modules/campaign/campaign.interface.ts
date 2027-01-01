import { CampaignAudience } from "../../../prisma/generated/prisma/enums";

export interface ICampaignPayload {
    title: string;
    body: string;
    audience: CampaignAudience;
    /** YYYY-MM-DD in Bangladesh time. Today or earlier publishes at once. */
    publishDate: string;
    imageUrl?: string;
}
