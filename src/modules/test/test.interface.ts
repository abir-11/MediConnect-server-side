export interface ITestPayload {
    name: string;
    categoryId: string;
    description: string;
    sampleType: string;
    fastingHours: number;
    preparation: string;
    isActive?: boolean;
}

export interface ITestFilter {
    search?: string;
    category?: string;
    labId?: string;
    sort?: string;
    all?: boolean;
}
