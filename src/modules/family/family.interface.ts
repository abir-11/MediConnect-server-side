import { Gender } from "../../../prisma/generated/prisma/enums";

export interface IFamilyMemberPayload {
    name: string;
    relationship: string;
    birthDate: string;
    gender: Gender;
    phone?: string;
    notes?: string;
}
