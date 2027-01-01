import { ITurnaroundFacts, IVisitFacts } from "./insight.interface";

/*
 * Simple formulas with assumed weights, not trained on real bookings. They are
 * hints for the lab. Tune the numbers when there is enough real booking history.
 */

const round = (value: number, digits: number) => Number(value.toFixed(digits));

/** Hours from sample collection to the report: a busy lab and many tests take a larger share of the promised time. */
export const predictTurnaround = ({ promisedHours, testCount, labActiveLoad, hasCulture }: ITurnaroundFacts) => {
    const share = 0.62 + 0.012 * testCount + 0.0065 * Math.min(labActiveLoad, 60) + (hasCulture ? 0.08 : 0);
    return { estimatedHours: round(share * promisedHours, 1), lateRisk: share > 0.95 };
};

/** Chance that a home visit fails: long fasting late in the day and past failures raise it. */
export const predictVisitRisk = ({ fastingHours, slotHour, leadDays, pastVisits, pastFailures }: IVisitFacts) => {
    // Smoothed, so one failure in one visit does not count as "always fails"
    const failureRate = (Math.min(pastFailures, pastVisits) + 0.2) / (pastVisits + 2);
    const lateFasting = fastingHours * Math.max(0, slotHour - 9);
    const score = -3.1 + 0.04 * fastingHours + 0.025 * lateFasting + 0.05 * Math.min(leadDays, 30) + 4.5 * failureRate;
    const probability = 1 / (1 + Math.exp(-score));
    const level: "low" | "medium" | "high" = probability >= 0.3 ? "high" : probability >= 0.15 ? "medium" : "low";

    const tips: string[] = [];
    if (fastingHours && slotHour >= 11) tips.push("This test needs fasting. A morning slot is easier for the patient.");
    if (fastingHours) tips.push(`Remind the patient to fast for ${fastingHours} hours.`);
    if (pastFailures) tips.push("A past visit failed. Call the patient before the collector leaves.");
    if (leadDays >= 7) tips.push("The visit is more than a week away. Confirm it the day before.");
    return { probability: round(probability, 3), level, tips };
};
