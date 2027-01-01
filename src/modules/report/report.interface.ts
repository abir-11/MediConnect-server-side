export interface IReportResultPayload {
    parameter: string;
    value: string;
    unit?: string;
    refLow?: number | null;
    refHigh?: number | null;
}

export interface IReportPayload {
    signedBy: string;
    remarks?: string;
    fileUrl?: string;
    results?: IReportResultPayload[];
}

export interface IReportFilter {
    familyMemberId?: string;
    search?: string;
}
