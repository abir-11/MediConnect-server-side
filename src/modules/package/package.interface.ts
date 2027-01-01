export interface IPackagePayload {
    name: string;
    description: string;
    price: number;
    originalPrice: number;
    deliveryHours: number;
    testIds: string[];
    isActive?: boolean;
}
