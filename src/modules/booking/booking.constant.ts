export const SLOTS = ["08:00 AM - 10:00 AM", "10:00 AM - 12:00 PM", "12:00 PM - 02:00 PM", "02:00 PM - 04:00 PM", "04:00 PM - 06:00 PM"];

/** Hour (24h, Dhaka) each slot starts, in the same order as SLOTS. */
export const SLOT_START = [8, 10, 12, 14, 16];

export const MAX_DAYS_AHEAD = 60;

export const FAILURE_LABELS = {
    PATIENT_UNAVAILABLE: "Patient unavailable",
    NOT_FASTING: "Patient not fasting",
    WRONG_ADDRESS: "Wrong address",
    PATIENT_REFUSED: "Patient refused",
    OTHER: "Other",
};
