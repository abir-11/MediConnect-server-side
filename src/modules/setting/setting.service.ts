import { prisma } from "../../lib/prisma";
import { cache } from "../../lib/redis";
import * as v from "../../utils/validate";
import { ISettingPayload } from "./setting.interface";

/** Creates the single settings row with its defaults the first time. */
export const getSetting = () => prisma.setting.upsert({ where: { id: 1 }, create: { id: 1 }, update: {} });

const updateSetting = async (payload: ISettingPayload) => {
    const data = {
        collectionFee:
            payload.collectionFee === undefined ? undefined : v.integer(payload.collectionFee, "Home collection charge", 0, 10_000),
        commissionRate:
            payload.commissionRate === undefined ? undefined : v.decimal(payload.commissionRate, "Commission rate", 0, 100),
    };
    const setting = await prisma.setting.upsert({ where: { id: 1 }, create: { id: 1, ...data }, update: data });
    await cache.clearCatalog();
    return setting;
};

export const settingService = { getSetting, updateSetting };
