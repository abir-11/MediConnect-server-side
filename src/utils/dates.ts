const TIME_ZONE = "Asia/Dhaka";

/** Today in Bangladesh as YYYY-MM-DD, whatever time zone the server runs in. */
export const todayInDhaka = () => new Date().toLocaleDateString("en-CA", { timeZone: TIME_ZONE });

/** A Dhaka calendar day at UTC midnight, matching how @db.Date columns are read. */
export const dateOnly = (day: string) => new Date(`${day}T00:00:00.000Z`);

/** Start and end (exclusive) of a YYYY-MM month in Dhaka time (UTC+6, no DST). */
export const monthRange = (month: string) => {
    const [year, number] = month.split("-").map(Number);
    const next = number === 12 ? `${year + 1}-01` : `${year}-${String(number + 1).padStart(2, "0")}`;
    return { start: new Date(`${month}-01T00:00:00+06:00`), end: new Date(`${next}-01T00:00:00+06:00`) };
};

/** The last `count` months as YYYY-MM, oldest first. */
export const recentMonths = (count: number) => {
    const [year, month] = todayInDhaka().split("-").map(Number);
    return Array.from({ length: count }, (_, i) =>
        new Date(Date.UTC(year, month - count + i, 1)).toISOString().slice(0, 7),
    );
};

export const monthOf = (value: Date) =>
    value.toLocaleDateString("en-CA", { timeZone: TIME_ZONE }).slice(0, 7);

export const formatDate = (value: Date) =>
    value.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: TIME_ZONE });
