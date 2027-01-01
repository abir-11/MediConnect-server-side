import { Request } from "express";

export type TPagination = { page: number; limit: number; skip: number };

export const getPagination = (query: Request["query"], defaultLimit = 100): TPagination => {
    const page = Math.min(Math.max(Math.trunc(Number(query.page)) || 1, 1), 100_000);
    const limit = Math.min(Math.max(Math.trunc(Number(query.limit)) || defaultLimit, 1), 200);
    return { page, limit, skip: (page - 1) * limit };
};

/** A query value as text. Repeated or nested keys are ignored. */
export const queryText = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim().slice(0, 100) : undefined);
