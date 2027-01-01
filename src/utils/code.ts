import { randomInt } from "crypto";

// No 0/O/1/I/L, so a code can be read from a label or over the phone.
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export const randomCode = (prefix: string, length: number) =>
    `${prefix}-${Array.from({ length }, () => ALPHABET[randomInt(ALPHABET.length)]).join("")}`;

export const randomOtp = () => String(randomInt(100_000, 1_000_000));
