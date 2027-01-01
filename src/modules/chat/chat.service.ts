import httpStatus from "http-status";
import { Prisma } from "../../../prisma/generated/prisma/client";
import { Role } from "../../../prisma/generated/prisma/enums";
import { prisma } from "../../lib/prisma";
import { TAuthUser } from "../../middleware/auth";
import { AppError } from "../../utils/AppError";
import * as v from "../../utils/validate";
import { IMessagePayload } from "./chat.interface";

const personSelect = { id: true, name: true, role: true, avatar: true } satisfies Prisma.UserSelect;

/**
 * Who this user may write to:
 * - admin: everyone, and everyone may write to an admin for support
 * - patient: every lab, and the collectors on their own bookings
 * - lab: every collector, and the patients who booked with them
 * - collector: the patients and labs on their own visits
 * Anyone who already has a conversation can also reply to it.
 */
const allowedContacts = (user: TAuthUser): Prisma.UserWhereInput => {
    const rules: Prisma.UserWhereInput[] = [
        { role: Role.ADMIN },
        { conversationsA: { some: { userBId: user.id } } },
        { conversationsB: { some: { userAId: user.id } } },
    ];
    if (user.role === Role.ADMIN) rules.push({});
    if (user.role === Role.PATIENT) {
        rules.push({ role: Role.LAB }, { collectorBookings: { some: { patientId: user.id } } });
    }
    if (user.role === Role.LAB) {
        rules.push({ role: Role.COLLECTOR }, { patientBookings: { some: { lab: { userId: user.id } } } });
    }
    if (user.role === Role.COLLECTOR) {
        rules.push(
            { patientBookings: { some: { collectorId: user.id } } },
            { labProfile: { bookings: { some: { collectorId: user.id } } } },
        );
    }
    return { id: { not: user.id }, status: "APPROVED", OR: rules };
};

const pair = (a: string, b: string) => (a < b ? { userAId: a, userBId: b } : { userAId: b, userBId: a });

const getContacts = async (user: TAuthUser) => {
    const [people, conversations, unread] = await Promise.all([
        prisma.user.findMany({ where: allowedContacts(user), select: personSelect, orderBy: { name: "asc" }, take: 300 }),
        prisma.conversation.findMany({
            where: { OR: [{ userAId: user.id }, { userBId: user.id }] },
            include: { messages: { orderBy: { createdAt: "desc" }, take: 1 } },
        }),
        prisma.message.groupBy({
            by: ["conversationId"],
            where: {
                readAt: null,
                senderId: { not: user.id },
                conversation: { OR: [{ userAId: user.id }, { userBId: user.id }] },
            },
            _count: { _all: true },
        }),
    ]);
    const unreadById = new Map(unread.map((row) => [row.conversationId, row._count._all]));
    const byPerson = new Map(conversations.map((c) => [c.userAId === user.id ? c.userBId : c.userAId, c]));

    return people
        .map((person) => {
            const conversation = byPerson.get(person.id);
            return {
                ...person,
                lastMessage: conversation?.messages[0] ?? null,
                unread: conversation ? (unreadById.get(conversation.id) ?? 0) : 0,
            };
        })
        .sort((a, b) => (b.lastMessage?.createdAt.getTime() ?? 0) - (a.lastMessage?.createdAt.getTime() ?? 0));
};

const findContact = async (user: TAuthUser, otherId: string) => {
    const contact = await prisma.user.findFirst({ where: { AND: [{ id: otherId }, allowedContacts(user)] }, select: personSelect });
    if (!contact) throw new AppError(httpStatus.FORBIDDEN, "You cannot chat with this person");
    return contact;
};

/** The latest messages with one person. Opening them marks them as read. */
const getMessages = async (user: TAuthUser, otherId: string) => {
    const contact = await findContact(user, otherId);
    const conversation = await prisma.conversation.findUnique({ where: { userAId_userBId: pair(user.id, otherId) } });
    if (!conversation) return { contact, messages: [] };

    await prisma.message.updateMany({
        where: { conversationId: conversation.id, senderId: otherId, readAt: null },
        data: { readAt: new Date() },
    });
    const messages = await prisma.message.findMany({
        where: { conversationId: conversation.id },
        orderBy: { createdAt: "desc" },
        take: 100,
    });
    return { contact, messages: messages.reverse() };
};

const sendMessage = async (user: TAuthUser, otherId: string, payload: IMessagePayload) => {
    await findContact(user, otherId);
    const text = v.optionalText(payload.text, "Message", 2000);
    const fileUrl = v.fileUrl(payload.fileUrl, "Attachment");
    if (!text && !fileUrl) throw new AppError(httpStatus.BAD_REQUEST, "Write a message or attach a file");

    const users = pair(user.id, otherId);
    const conversation = await prisma.conversation.upsert({
        where: { userAId_userBId: users },
        create: users,
        update: { updatedAt: new Date() },
    });
    return prisma.message.create({ data: { conversationId: conversation.id, senderId: user.id, text, fileUrl } });
};

export const chatService = { getContacts, getMessages, sendMessage };
