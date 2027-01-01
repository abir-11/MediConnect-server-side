import { BookingStatus, FailureReason, PaymentMethod } from "../../../prisma/generated/prisma/enums";

export interface ICreateBookingPayload {
    labId: string;
    /** Empty when the test is for the account holder. */
    familyMemberId?: string;
    testIds?: string[];
    packageIds?: string[];
    address: string;
    collectionDate: string;
    slot: string;
    instructions?: string;
    prescriptionUrl?: string;
    paymentMethod: PaymentMethod;
}

export interface IBookingFilter {
    status?: BookingStatus;
    search?: string;
    familyMemberId?: string;
    date?: string;
}

export interface IReschedulePayload {
    collectionDate: string;
    slot: string;
}

export interface IFailVisitPayload {
    reason: FailureReason;
    note?: string;
    imageUrl?: string;
}

export interface IVerifyOtpPayload {
    otp: string;
    /** True when the collector took a cash payment at the visit. */
    cashReceived?: boolean;
}
