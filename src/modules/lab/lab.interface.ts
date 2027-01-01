export interface ILabProfilePayload {
    name?: string;
    ownerName?: string;
    about?: string;
    area?: string;
    city?: string;
    hours?: string;
    licenseNo?: string;
    licenseDoc?: string;
    logo?: string;
    cover?: string;
}

export interface ILabTestPayload {
    testId: string;
    price: number;
    deliveryHours: number;
    isAvailable?: boolean;
}

export interface ILabPricingPayload {
    /** null removes the override, so the platform default applies again. */
    collectionFee?: number | null;
    commissionRate?: number | null;
}
