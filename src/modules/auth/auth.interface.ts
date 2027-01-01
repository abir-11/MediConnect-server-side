import { Gender, Role } from "../../../prisma/generated/prisma/enums";

export interface IRegisterPayload {
    role: Role;
    name: string;
    email: string;
    password: string;
    phone: string;
    address: string;
    // Diagnostic lab
    ownerName?: string;
    area?: string;
    licenseNo?: string;
    licenseDoc?: string;
    // Sample collector
    experience?: string;
    identityDoc?: string;
    // Patient
    birthDate?: string;
    gender?: Gender;
}

export interface ILoginPayload {
    email: string;
    password: string;
}

export interface IUpdateProfilePayload {
    name?: string;
    phone?: string;
    address?: string;
    avatar?: string;
    // Patient
    birthDate?: string;
    gender?: Gender;
    // Sample collector
    area?: string;
    experience?: string;
    isAvailable?: boolean;
}

export interface IChangePasswordPayload {
    currentPassword: string;
    newPassword: string;
}
