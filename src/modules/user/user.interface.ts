import { Role, UserStatus } from "../../../prisma/generated/prisma/enums";

export interface IUserFilter {
    role?: Role;
    status?: UserStatus;
    search?: string;
}

export interface IUpdateUserStatusPayload {
    status: UserStatus;
}
