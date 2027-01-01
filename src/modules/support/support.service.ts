import httpStatus from "http-status";
import { SupportStatus, SupportTopic } from "../../../prisma/generated/prisma/enums";
import { prisma } from "../../lib/prisma";
import { cache } from "../../lib/redis";
import { AppError } from "../../utils/AppError";
import { TPagination } from "../../utils/pagination";
import * as v from "../../utils/validate";
import { notifyAdmins } from "../notification/notification.service";
import { ISupportPayload, IUpdateSupportPayload } from "./support.interface";

const MESSAGE_LIMIT = 5;
const MESSAGE_WINDOW = 60 * 60;

const createMessage = async (payload: ISupportPayload) => {
    const topic = payload.topic ? v.oneOf(payload.topic, SupportTopic, "Topic") : SupportTopic.QUESTION;
    const data = {
        topic,
        name: v.text(payload.name, "Name", 120),
        email: v.email(payload.email),
        phone: v.optionalText(payload.phone, "Phone", 20),
        message: v.text(payload.message, "Message", 2000),
    };
    const sent = await cache.increment(`support:${data.email}`, MESSAGE_WINDOW);
    if (sent > MESSAGE_LIMIT) {
        throw new AppError(httpStatus.TOO_MANY_REQUESTS, "You have sent several messages already. Please try again in an hour");
    }
    await prisma.supportMessage.create({ data });
    await notifyAdmins(
        topic === SupportTopic.PASSWORD_RESET ? "Password help needed" : "New support message",
        `${data.name} (${data.email}) wrote to support.`,
    );
    return null;
};

const getMessages = async (status: string | undefined, { page, limit, skip }: TPagination) => {
    const where = { status: status && v.oneOf(status, SupportStatus, "Status") } as { status?: SupportStatus };
    const [data, total] = await Promise.all([
        prisma.supportMessage.findMany({ where, orderBy: { createdAt: "desc" }, skip, take: limit }),
        prisma.supportMessage.count({ where }),
    ]);
    return { data, meta: { page, limit, total } };
};

const updateStatus = (id: string, payload: IUpdateSupportPayload) =>
    prisma.supportMessage.update({ where: { id }, data: { status: v.oneOf(payload.status, SupportStatus, "Status") } });

export const supportService = { createMessage, getMessages, updateStatus };
