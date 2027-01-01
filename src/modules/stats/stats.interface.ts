export interface IMonthlyPoint {
    month: string;
    bookings: number;
    revenue: number;
}

export interface ITurnaround {
    labId: string;
    lab: string;
    reports: number;
    averageHours: number;
    /** Share of reports published within the promised time, 0-100. */
    onTimeRate: number;
}
