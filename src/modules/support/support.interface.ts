import { SupportStatus, SupportTopic } from "../../../prisma/generated/prisma/enums";

export interface ISupportPayload {
    topic?: SupportTopic;
    name: string;
    email: string;
    phone?: string;
    message: string;
}

export interface IUpdateSupportPayload {
    status: SupportStatus;
}
