import { REPORT_NOTE } from "./insight.constant";
import { IAnalysedRow, IResultRow } from "./insight.interface";

const analyseRow = ({ parameter, value, refLow, refHigh }: IResultRow): IAnalysedRow => {
    const number = value.trim() ? Number(value.replaceAll(",", "")) : NaN;
    if (!Number.isFinite(number) || (refLow === null && refHigh === null)) {
        return { parameter, flag: "unknown", severity: "none", message: `Result: ${value}. No range to compare with.` };
    }
    const isLow = refLow !== null && number < refLow;
    const isHigh = refHigh !== null && number > refHigh;
    if (!isLow && !isHigh) return { parameter, flag: "normal", severity: "none", message: "Within the reference range." };

    // Distance outside the limit, compared with the width of the range (or the limit itself)
    const limit = (isLow ? refLow : refHigh)!;
    const width = refLow !== null && refHigh !== null && refHigh > refLow ? refHigh - refLow : Math.abs(limit) || 1;
    const marked = Math.abs(number - limit) / width > 0.5;
    return {
        parameter,
        flag: isLow ? "low" : "high",
        severity: marked ? "marked" : "mild",
        message: `${marked ? "Clearly" : "Slightly"} ${isLow ? "below" : "above"} the reference range.`,
    };
};

/** Compares each result with the lab's own reference range. Null when the report has no typed results. */
export const analyseReport = (results: IResultRow[]) => {
    if (!results.length) return null;
    const rows = results.map(analyseRow);
    const compared = rows.filter((row) => row.flag !== "unknown");
    const abnormal = compared.filter((row) => row.flag !== "normal");

    let summary = `All ${compared.length} compared values are within the reference range.`;
    if (!compared.length) {
        summary = "There are no numbers with a reference range to compare in this report.";
    } else if (abnormal.length) {
        const names = abnormal.map((row) => `${row.parameter} (${row.flag})`).join(", ");
        summary = `${abnormal.length} of ${compared.length} compared values are outside the reference range: ${names}.`;
        if (abnormal.some((row) => row.severity === "marked")) {
            summary += " At least one is clearly outside, so please see a doctor soon.";
        }
    }
    return { rows, abnormalCount: abnormal.length, summary, note: REPORT_NOTE };
};
