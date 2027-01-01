import { createClient } from "redis";
import config from "../config";

/**
 * Small key/value store on top of Redis.
 * If Redis is not running, values are kept in memory instead, so the API still
 * works on a machine without Redis (single server only, lost on restart).
 */
const memory = new Map<string, { value: string; expiresAt: number }>();

const client = createClient({
    url: config.redis_url,
    disableOfflineQueue: true,
    socket: {
        connectTimeout: 3000,
        reconnectStrategy: (retries) => Math.min(retries * 500, 10_000),
    },
});

let lastError = "";
client.on("error", (error) => {
    const message = error.code || error.message;
    if (message !== lastError) console.log("Redis unavailable, using memory store:", message);
    lastError = message;
});
client.on("ready", () => {
    lastError = "";
    console.log("Redis connected");
});

const readMemory = (key: string) => {
    const entry = memory.get(key);
    if (!entry) return null;
    if (entry.expiresAt < Date.now()) {
        memory.delete(key);
        return null;
    }
    return entry.value;
};

const run = async <T>(command: () => Promise<T>, fallback: () => T): Promise<T> => {
    if (!client.isReady) return fallback();
    try {
        return await command();
    } catch {
        return fallback();
    }
};

export const connectRedis = () => {
    if (!config.redis_url) {
        console.log("REDIS_URL is empty, using memory store");
        return;
    }
    // Not awaited: the client keeps retrying in the background.
    client.connect().catch(() => undefined);
};

export const disconnectRedis = () => {
    if (client.isOpen) client.destroy();
};

const get = (key: string) =>
    run<string | null>(async () => (await client.get(key)) as string | null, () => readMemory(key));

const set = (key: string, value: string, ttlSeconds: number) =>
    run<void>(
        async () => {
            await client.set(key, value, { EX: ttlSeconds });
        },
        () => {
            memory.set(key, { value, expiresAt: Date.now() + ttlSeconds * 1000 });
        },
    );

const del = (key: string) =>
    run<void>(
        async () => {
            await client.del(key);
        },
        () => {
            memory.delete(key);
        },
    );

/** Adds one to a counter. The expiry starts with the first hit. */
const increment = (key: string, ttlSeconds: number) =>
    run<number>(
        async () => {
            const count = Number(await client.incr(key));
            if (count === 1) await client.expire(key, ttlSeconds);
            return count;
        },
        () => {
            const count = Number(readMemory(key) ?? 0) + 1;
            const expiresAt = memory.get(key)?.expiresAt ?? Date.now() + ttlSeconds * 1000;
            memory.set(key, { value: String(count), expiresAt });
            return count;
        },
    );

const CATALOG_VERSION = "catalog:version";
const CATALOG_TTL = 60 * 5;
const VERSION_TTL = 60 * 60 * 24 * 30;

/** Caches public catalogue data (tests, labs, packages) until something in it changes. */
const catalog = async <T>(key: string, load: () => Promise<T>): Promise<T> => {
    const version = (await get(CATALOG_VERSION)) ?? "0";
    const cacheKey = `catalog:${version}:${key}`;
    const cached = await get(cacheKey);
    if (cached) return JSON.parse(cached) as T;

    const fresh = await load();
    await set(cacheKey, JSON.stringify(fresh), CATALOG_TTL);
    return fresh;
};

/** Call after any change to tests, labs, packages, prices, reviews or lab approval. */
const clearCatalog = () => set(CATALOG_VERSION, String(Date.now()), VERSION_TTL);

export const cache = { get, set, del, increment, catalog, clearCatalog };
