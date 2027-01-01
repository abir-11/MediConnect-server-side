import httpStatus from "http-status";
import { AppError } from "./AppError";

const fail = (message: string): never => {
    throw new AppError(httpStatus.BAD_REQUEST, message);
};

/** Required, trimmed text. */
export const text = (value: unknown, label: string, max = 255): string => {
    if (typeof value !== "string" || !value.trim()) return fail(`${label} is required`);
    const result = value.trim();
    if (result.length > max) return fail(`${label} is too long (max ${max} characters)`);
    return result;
};

/** Optional text. undefined = not sent, null = cleared. */
export const optionalText = (value: unknown, label: string, max = 1000): string | null | undefined => {
    if (value === undefined) return undefined;
    if (value === null || value === "") return null;
    return text(value, label, max);
};

export const email = (value: unknown): string => {
    const result = text(value, "Email").toLowerCase();
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result) ? result : fail("Email is not valid");
};

export const password = (value: unknown): string => {
    if (typeof value !== "string" || value.length < 6) return fail("Password must be at least 6 characters");
    // bcrypt only reads the first 72 bytes
    if (Buffer.byteLength(value) > 72) return fail("Password is too long");
    return value;
};

export const integer = (value: unknown, label: string, min: number, max: number): number => {
    const result = typeof value === "string" && value.trim() ? Number(value) : value;
    if (typeof result !== "number" || !Number.isInteger(result) || result < min || result > max) {
        return fail(`${label} must be a whole number from ${min} to ${max}`);
    }
    return result;
};

export const decimal = (value: unknown, label: string, min: number, max: number): number => {
    const result = typeof value === "string" && value.trim() ? Number(value) : value;
    if (typeof result !== "number" || !Number.isFinite(result) || result < min || result > max) {
        return fail(`${label} must be a number from ${min} to ${max}`);
    }
    return result;
};

export const boolean = (value: unknown, label: string): boolean =>
    typeof value === "boolean" ? value : fail(`${label} must be true or false`);

export const oneOf = <T extends string>(value: unknown, options: Record<string, T>, label: string): T => {
    const allowed = Object.values(options);
    return allowed.includes(value as T) ? (value as T) : fail(`${label} must be one of: ${allowed.join(", ")}`);
};

/** YYYY-MM-DD, returned as a UTC midnight Date for a Prisma @db.Date column. */
export const date = (value: unknown, label: string): Date => {
    const raw = text(value, label);
    const result = new Date(`${raw}T00:00:00.000Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(raw) || Number.isNaN(result.getTime()) || result.toISOString().slice(0, 10) !== raw) {
        return fail(`${label} must be a valid date (YYYY-MM-DD)`);
    }
    return result;
};

/** Uploaded file link. Only https, so a javascript: link can never be stored. */
export const fileUrl = (value: unknown, label: string): string | null | undefined => {
    const result = optionalText(value, label, 1000);
    if (result && !result.startsWith("https://")) return fail(`${label} must be an https link`);
    return result;
};

export const idList = (value: unknown, label: string): string[] => {
    if (value === undefined || value === null) return [];
    if (!Array.isArray(value) || value.length > 50 || value.some((id) => typeof id !== "string")) {
        return fail(`${label} must be a list of ids`);
    }
    return [...new Set(value as string[])];
};
