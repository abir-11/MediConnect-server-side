import { prisma } from "../../lib/prisma";
import { TAuthUser } from "../../middleware/auth";
import { TPagination } from "../../utils/pagination";

export const notify = async (userIds: (string | null | undefined)[], title: string, body: string) => {
    const ids = [...new Set(userIds.filter((id): id is string => Boolean(id)))];
    if (!ids.length) return;
    await prisma.notification.createMany({ data: ids.map((userId) => ({ userId, title, body })) });
};

export const notifyAdmins = async (title: string, body: string) => {
    const admins = await prisma.user.findMany({ where: { role: "ADMIN", status: "APPROVED" }, select: { id: true } });
    await notify(admins.map((admin) => admin.id), title, body);
};

const getMyNotifications = async (user: TAuthUser, { page, limit, skip }: TPagination) => {
    const where = { userId: user.id };
    const [notifications, total, unread] = await Promise.all([
        prisma.notification.findMany({ where, orderBy: { createdAt: "desc" }, skip, take: limit }),
        prisma.notification.count({ where }),
        prisma.notification.count({ where: { ...where, isRead: false } }),
    ]);
    return { data: { notifications, unread }, meta: { page, limit, total } };
};

const markAllRead = async (user: TAuthUser) => {
    await prisma.notification.updateMany({ where: { userId: user.id, isRead: false }, data: { isRead: true } });
    return null;
};

export const notificationService = { getMyNotifications, markAllRead };
