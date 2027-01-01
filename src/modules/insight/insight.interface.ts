export interface ISuggestPayload {
    text: string;
}

export interface IVisitFacts {
    fastingHours: number;
    slotHour: number;
    leadDays: number;
    pastVisits: number;
    pastFailures: number;
}

export interface ITurnaroundFacts {
    promisedHours: number;
    testCount: number;
    labActiveLoad: number;
    hasCulture: boolean;
}

export interface IResultRow {
    parameter: string;
    value: string;
    refLow: number | null;
    refHigh: number | null;
}

export interface IAnalysedRow {
    parameter: string;
    flag: "low" | "normal" | "high" | "unknown";
    severity: "none" | "mild" | "marked";
    message: string;
}
