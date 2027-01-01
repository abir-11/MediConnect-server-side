import { Gender } from "../../../prisma/generated/prisma/enums";
import { prisma } from "../../lib/prisma";
import { TAuthUser } from "../../middleware/auth";
import * as v from "../../utils/validate";
import { IFamilyMemberPayload } from "./family.interface";

const parse = (payload: IFamilyMemberPayload) => ({
    name: v.text(payload.name, "Name", 120),
    relationship: v.text(payload.relationship, "Relationship", 60),
    birthDate: v.date(payload.birthDate, "Date of birth"),
    gender: v.oneOf(payload.gender, Gender, "Gender"),
    phone: v.optionalText(payload.phone, "Phone", 20),
    notes: v.optionalText(payload.notes, "Notes"),
});

const getMyFamily = (user: TAuthUser) =>
    prisma.familyMember.findMany({
        where: { patientId: user.id, isActive: true },
        orderBy: { createdAt: "asc" },
        include: { _count: { select: { bookings: true } } },
    });

const addMember = (user: TAuthUser, payload: IFamilyMemberPayload) =>
    prisma.familyMember.create({ data: { ...parse(payload), patientId: user.id } });

const updateMember = (user: TAuthUser, id: string, payload: IFamilyMemberPayload) =>
    prisma.familyMember.update({ where: { id, patientId: user.id, isActive: true }, data: parse(payload) });

/** Hidden, not deleted: old bookings and reports still belong to this person. */
const removeMember = async (user: TAuthUser, id: string) => {
    await prisma.familyMember.update({ where: { id, patientId: user.id }, data: { isActive: false } });
    return null;
};

export const familyService = { getMyFamily, addMember, updateMember, removeMember };
