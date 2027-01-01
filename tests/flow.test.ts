/**
 * Runs the whole booking flow against a real database.
 * Needs TEST_DATABASE_URL (default: mediconnect_test on localhost) with the
 * migrations applied. All data in that database is deleted first.
 */
import assert from "node:assert/strict";
import { AddressInfo } from "node:net";
import { after, before, test } from "node:test";

const url = process.env.TEST_DATABASE_URL || "postgresql://postgres:postgres@localhost:5432/mediconnect_test";
if (!new URL(url).pathname.endsWith("_test")) throw new Error("The test database name must end with _test");
process.env.DATABASE_URL = url;
process.env.JWT_ACCESS_SECRET = "test-access";
process.env.JWT_REFRESH_SECRET = "test-refresh";
process.env.BCRYPT_SALR_ROUNDS = "4";
process.env.REDIS_URL = process.env.TEST_REDIS_URL || "";

const { default: app } = await import("../src/app");
const { prisma } = await import("../src/lib/prisma");
const { connectRedis, disconnectRedis, cache } = await import("../src/lib/redis");
const { todayInDhaka } = await import("../src/utils/dates");

const server = app.listen(0);
const base = `http://localhost:${(server.address() as AddressInfo).port}/api`;
const tokens: Record<string, string> = {};
const ids: Record<string, string> = {};

const call = async (method: string, path: string, who?: string, body?: unknown) => {
    const res = await fetch(base + path, {
        method,
        headers: { "Content-Type": "application/json", ...(who ? { Authorization: `Bearer ${tokens[who]}` } : {}) },
        body: body === undefined ? undefined : JSON.stringify(body),
    });
    const isJson = res.headers.get("content-type")?.includes("json");
    return { status: res.status, body: isJson ? await res.json() : Buffer.from(await res.arrayBuffer()) };
};
const ok = async (method: string, path: string, who?: string, body?: unknown) => {
    const res = await call(method, path, who, body);
    assert.ok(res.status < 300, `${method} ${path}: ${res.status} ${JSON.stringify(res.body)}`);
    return res.body.data;
};
const refused = async (status: number, method: string, path: string, who?: string, body?: unknown) => {
    const res = await call(method, path, who, body);
    assert.equal(res.status, status, `${method} ${path}: ${JSON.stringify(res.body)}`);
};

const inDays = (days: number) => new Date(new Date(`${todayInDhaka()}T00:00:00Z`).getTime() + days * 86_400_000).toISOString().slice(0, 10);
const SLOT = "10:00 AM - 12:00 PM";

const register = async (who: string, role: string, extra = {}) => {
    const user = await ok("POST", "/auth/register", undefined, {
        role, name: who, email: `${who}@test.com`, password: "secret1", phone: "01700", address: "Dhaka", ...extra,
    });
    assert.equal(user.password, undefined);
    ids[who] = user.id;
};
const login = async (who: string) => {
    tokens[who] = (await ok("POST", "/auth/login", undefined, { email: `${who}@test.com`, password: "secret1" })).accessToken;
};
const newBooking = (extra = {}) =>
    ok("POST", "/bookings", "nadia", {
        labId: ids.labProfile, testIds: [ids.cbc], address: "House 1", collectionDate: inDays(1), slot: SLOT, paymentMethod: "ONLINE", ...extra,
    });

before(async () => {
    connectRedis();
    if (process.env.REDIS_URL) await new Promise((resolve) => setTimeout(resolve, 500));
    const tables = await prisma.$queryRaw<{ tablename: string }[]>`select tablename from pg_tables where schemaname = 'public' and tablename <> '_prisma_migrations'`;
    await prisma.$executeRawUnsafe(`truncate ${tables.map((t) => `"${t.tablename}"`).join(", ")} cascade`);
    await cache.clearCatalog();
    for (const email of ["nadia", "nobody"]) await cache.del(`login:${email}@test.com`);
    const bcrypt = await import("bcryptjs");
    await prisma.user.create({
        data: { name: "admin", email: "admin@test.com", phone: "1", password: await bcrypt.hash("secret1", 4), role: "ADMIN", status: "APPROVED" },
    });
    await login("admin");
});

after(async () => {
    server.close();
    disconnectRedis();
    await prisma.$disconnect();
});

test("accounts need admin approval, and nobody can register as admin", async () => {
    await refused(400, "POST", "/auth/register", undefined, { role: "ADMIN", name: "x", email: "x@test.com", password: "secret1", phone: "1", address: "x" });
    const lab = { ownerName: "Dr", area: "Dhanmondi", licenseNo: "L1" };
    await register("lab", "LAB", lab);
    await register("otherlab", "LAB", lab);
    await register("sabbir", "COLLECTOR", { area: "Dhanmondi", experience: "3 years" });
    await register("mitu", "COLLECTOR", { area: "Gulshan", experience: "3 years" });
    await register("nadia", "PATIENT");
    await register("arif", "PATIENT");
    await refused(409, "POST", "/auth/register", undefined, { role: "PATIENT", name: "x", email: "NADIA@test.com", password: "secret1", phone: "1", address: "x" });

    await refused(403, "POST", "/auth/login", undefined, { email: "lab@test.com", password: "secret1" });
    for (const who of ["lab", "otherlab", "sabbir", "mitu", "nadia", "arif"]) {
        await ok("PATCH", `/users/${ids[who]}/status`, "admin", { status: "APPROVED" });
        await login(who);
    }
    await refused(403, "PATCH", `/users/${ids.lab}/status`, "nadia", { status: "BANNED" });
    await refused(401, "GET", "/bookings");
});

test("catalogue: admin adds tests, labs set prices, guests compare", async () => {
    const category = await ok("POST", "/categories", "admin", { name: "Hematology" });
    const make = (name: string, sampleType: string) =>
        ok("POST", "/tests", "admin", { name, categoryId: category.id, description: "d", sampleType, fastingHours: 8, preparation: "p" });
    ids.cbc = (await make("CBC", "Blood")).id;
    ids.urine = (await make("Urine R/E", "Urine")).id;
    await refused(409, "DELETE", `/categories/${category.id}`, "admin");
    await refused(403, "POST", "/tests", "lab", {});

    assert.deepEqual((await ok("GET", "/tests")).map((t: any) => t.minPrice), [null, null]);
    await ok("PUT", "/labs/me/tests", "lab", { testId: ids.cbc, price: 450, deliveryHours: 12 });
    await ok("PUT", "/labs/me/tests", "lab", { testId: ids.urine, price: 250, deliveryHours: 24 });
    await ok("PUT", "/labs/me/tests", "otherlab", { testId: ids.cbc, price: 400, deliveryHours: 24 });
    await refused(400, "PUT", "/labs/me/tests", "lab", { testId: ids.cbc, price: -5, deliveryHours: 12 });

    // The cached list above must be refreshed by the price change
    const cbc = (await ok("GET", "/tests?sort=low")).find((t: any) => t.id === ids.cbc);
    assert.deepEqual([cbc.minPrice, cbc.labCount], [400, 2]);
    assert.deepEqual((await ok("GET", `/tests/${ids.cbc}`)).labTests.map((t: any) => t.price), [400, 450]);

    ids.labProfile = (await ok("GET", "/labs/me", "lab")).id;
    ids.pack = (await ok("POST", "/packages", "lab", { name: "Basic", description: "d", price: 600, originalPrice: 700, deliveryHours: 24, testIds: [ids.cbc, ids.urine] })).id;
    await refused(400, "POST", "/packages", "lab", { name: "Bad", description: "d", price: 800, originalPrice: 700, deliveryHours: 24, testIds: [ids.cbc] });
    await refused(404, "PUT", `/packages/${ids.pack}`, "otherlab", { name: "Mine", description: "d", price: 1, originalPrice: 2, deliveryHours: 1, testIds: [ids.cbc] });

    const publicLab = JSON.stringify(await ok("GET", `/labs/${ids.labProfile}`));
    assert.ok(!/licenseNo|commissionRate|password/.test(publicLab));
});

test("full journey: booking, payment, OTP, samples, handover, report, review", async () => {
    await ok("PATCH", "/settings", "admin", { collectionFee: 100, commissionRate: 10 });
    const member = await ok("POST", "/family", "nadia", { name: "Father R", relationship: "Father", birthDate: "1960-01-01", gender: "MALE" });
    await refused(404, "POST", "/bookings", "arif", { labId: ids.labProfile, testIds: [ids.cbc], familyMemberId: member.id, address: "x", collectionDate: inDays(1), slot: SLOT, paymentMethod: "CASH" });

    const booking = await newBooking({ testIds: [], packageIds: [ids.pack], familyMemberId: member.id, total: 1 });
    assert.deepEqual([booking.subtotal, booking.discount, booking.total, booking.status], [700, 100, 700, "PENDING"]);
    assert.equal(booking.commissionAmount, undefined);
    const path = `/bookings/${booking.id}`;
    assert.equal((await ok("GET", path, "lab")).commissionAmount, 60);

    const paid = await ok("POST", `/payments/${booking.id}/pay`, "nadia", { provider: "bKash" });
    assert.equal(paid.status, "PAID");
    await refused(409, "POST", `/payments/${booking.id}/pay`, "nadia", { provider: "bKash" });

    // Other people cannot see or change it
    await refused(404, "GET", path, "arif");
    await refused(404, "PATCH", `${path}/approve`, "otherlab");
    await refused(404, "GET", path, "sabbir");
    await refused(409, "PATCH", `${path}/assign`, "lab", { collectorId: ids.sabbir });

    await ok("PATCH", `${path}/approve`, "lab");
    await refused(409, "PATCH", `${path}/approve`, "lab");
    await refused(400, "PATCH", `${path}/assign`, "lab", { collectorId: ids.arif });
    await ok("PATCH", `${path}/assign`, "lab", { collectorId: ids.sabbir });
    await refused(409, "GET", `${path}/otp`, "nadia");
    await refused(409, "PATCH", `${path}/verify-otp`, "sabbir", { otp: "123456" });

    const started = await ok("PATCH", `${path}/start`, "sabbir");
    const { otp } = await ok("GET", `${path}/otp`, "nadia");
    assert.match(otp, /^\d{6}$/);
    // The collector must not be able to find the OTP anywhere in the API
    const visible = JSON.stringify([started, await ok("GET", path, "sabbir"), await ok("GET", "/notifications", "sabbir"), await ok("GET", path, "lab")]);
    assert.ok(!visible.includes(otp));
    await refused(403, "GET", `${path}/otp`, "sabbir");
    await refused(404, "PATCH", `${path}/verify-otp`, "mitu", { otp });
    await refused(400, "PATCH", `${path}/verify-otp`, "sabbir", { otp: otp === "111111" ? "222222" : "111111" });

    const collected = await ok("PATCH", `${path}/verify-otp`, "sabbir", { otp });
    assert.deepEqual(collected.samples.map((s: any) => s.sampleType).sort(), ["Blood", "Urine"]);
    assert.notEqual(collected.samples[0].code, collected.samples[1].code);

    await ok("PATCH", `${path}/handover`, "sabbir", { receivedBy: "Front desk" });
    await refused(409, "PATCH", `${path}/handover`, "sabbir", { receivedBy: "Again" });
    await refused(409, "PATCH", `${path}/stage`, "lab", { status: "PROCESSING" });
    await ok("PATCH", `${path}/stage`, "lab", { status: "RECEIVED" });
    await refused(400, "PATCH", `${path}/stage`, "lab", { status: "REPORT_READY" });
    await ok("PATCH", `${path}/stage`, "lab", { status: "PROCESSING" });

    // Public tracker hides the name
    const tracked = await ok("GET", `/samples/track/${collected.samples[0].code.toLowerCase()}`);
    assert.equal(tracked.status, "PROCESSING");
    assert.ok(!JSON.stringify(tracked).includes("Father"));

    await refused(400, "POST", `/reports/${booking.id}`, "lab", { signedBy: "Dr A" });
    await refused(400, "POST", `/reports/${booking.id}`, "lab", { signedBy: "Dr A", fileUrl: "javascript:alert(1)" });
    await refused(409, "POST", `/reviews/${booking.id}`, "nadia", { rating: 5 });
    await ok("POST", `/reports/${booking.id}`, "lab", { signedBy: "Dr A", results: [{ parameter: "Hemoglobin", value: "9.5", unit: "g/dL", refLow: 12, refHigh: 16 }] });
    await ok("POST", `/reports/${booking.id}`, "lab", { signedBy: "Dr B", results: [{ parameter: "Hemoglobin", value: "9.9", unit: "g/dL", refLow: 12, refHigh: 16 }] });

    const history = await ok("GET", `/reports?familyMemberId=${member.id}`, "nadia");
    assert.deepEqual(history.map((r: any) => [r.signedBy, r.results.length]), [["Dr B", 1]]);
    assert.equal((await ok("GET", "/reports?familyMemberId=self", "nadia")).length, 0);
    await refused(404, "GET", `/reports/${booking.id}`, "arif");
    await refused(403, "GET", `/reports/${booking.id}`, "sabbir");

    for (const [file, who] of [[`/reports/${booking.id}/pdf`, "nadia"], [`/invoices/${booking.id}/pdf`, "nadia"], [`/invoices/${booking.id}/pdf`, "lab"], [`/stats/monthly-report?month=${todayInDhaka().slice(0, 7)}`, "admin"]]) {
        const res = await call("GET", file, who);
        assert.equal(res.status, 200, file);
        assert.equal(res.body.subarray(0, 5).toString(), "%PDF-");
        // "mission (10%)" is written only on the lab/admin copy; the parentheses are escaped in the PDF
        if (file.startsWith("/invoices")) assert.equal(res.body.includes("commission"), who === "lab");
    }
    await refused(404, "GET", `/invoices/${booking.id}/pdf`, "arif");

    await ok("POST", `/reviews/${booking.id}`, "nadia", { rating: 4, comment: "Good" });
    await refused(409, "POST", `/reviews/${booking.id}`, "nadia", { rating: 1 });
    const lab = (await ok("GET", "/labs")).find((l: any) => l.id === ids.labProfile);
    assert.deepEqual([lab.rating, lab.reviewCount], [4, 1]);

    const stats = await ok("GET", "/stats", "admin");
    assert.deepEqual([stats.revenue, stats.commission, stats.turnaround.length], [700, 60, 1]);
});

test("failed visit can be rescheduled; cancel refunds; cash is recorded", async () => {
    const booking = await newBooking();
    const path = `/bookings/${booking.id}`;
    await ok("POST", `/payments/${booking.id}/pay`, "nadia", { provider: "Card" });
    await ok("PATCH", `${path}/reschedule`, "lab", { collectionDate: inDays(2), slot: SLOT });
    await ok("PATCH", `${path}/assign`, "lab", { collectorId: ids.sabbir });
    await ok("PATCH", `${path}/start`, "sabbir");
    await refused(409, "PATCH", `${path}/cancel`, "nadia");
    const failed = await ok("PATCH", `${path}/fail`, "sabbir", { reason: "NOT_FASTING", note: "Had breakfast" });
    assert.deepEqual([failed.status, failed.failureReason], ["FAILED", "NOT_FASTING"]);
    const again = await ok("PATCH", `${path}/reschedule`, "lab", { collectionDate: inDays(3), slot: SLOT });
    assert.deepEqual([again.status, again.collector, again.failureReason], ["APPROVED", null, null]);
    assert.ok(again.prediction.visit.tips.some((tip: string) => tip.includes("past visit failed")));
    const cancelled = await ok("PATCH", `${path}/cancel`, "nadia");
    assert.deepEqual([cancelled.status, cancelled.payment.status], ["CANCELLED", "REFUNDED"]);
    await refused(409, "POST", `/payments/${booking.id}/pay`, "nadia", { provider: "Card" });

    const cash = await newBooking({ paymentMethod: "CASH" });
    await ok("PATCH", `/bookings/${cash.id}/approve`, "lab");
    await ok("PATCH", `/bookings/${cash.id}/assign`, "lab", { collectorId: ids.sabbir });
    await ok("PATCH", `/bookings/${cash.id}/start`, "sabbir");
    const { otp } = await ok("GET", `/bookings/${cash.id}/otp`, "nadia");
    const done = await ok("PATCH", `/bookings/${cash.id}/verify-otp`, "sabbir", { otp, cashReceived: true });
    assert.deepEqual([done.payment.status, done.payment.method], ["PAID", "CASH"]);
});

test("booking input is checked", async () => {
    const good = { labId: ids.labProfile, testIds: [ids.cbc], address: "x", collectionDate: inDays(1), slot: SLOT, paymentMethod: "CASH" };
    for (const bad of [{ testIds: [] }, { testIds: ["nope"] }, { collectionDate: inDays(-1) }, { collectionDate: "2026-02-31" }, { slot: "midnight" }, { paymentMethod: "GOLD" }, { address: "" }]) {
        await refused(400, "POST", "/bookings", "nadia", { ...good, ...bad });
    }
    await refused(403, "POST", "/bookings", "lab", good);
});

test("OTP guesses are limited", async () => {
    const booking = await newBooking();
    const path = `/bookings/${booking.id}`;
    await ok("PATCH", `${path}/approve`, "lab");
    await ok("PATCH", `${path}/assign`, "lab", { collectorId: ids.sabbir });
    await ok("PATCH", `${path}/start`, "sabbir");
    const { otp } = await ok("GET", `${path}/otp`, "nadia");
    for (let i = 0; i < 5; i += 1) await refused(400, "PATCH", `${path}/verify-otp`, "sabbir", { otp: "000000" });
    await refused(429, "PATCH", `${path}/verify-otp`, "sabbir", { otp });
});

test("chat only between people who work together", async () => {
    await ok("POST", `/chat/${ids.lab}`, "nadia", { text: "Hello" });
    const contact = (await ok("GET", "/chat", "lab")).find((c: any) => c.id === ids.nadia);
    assert.deepEqual([contact.unread, contact.lastMessage.text], [1, "Hello"]);
    await ok("POST", `/chat/${ids.nadia}`, "lab", { text: "Hi" });
    assert.equal((await ok("GET", `/chat/${ids.nadia}`, "lab")).messages.length, 2);
    assert.equal((await ok("GET", "/chat", "lab")).find((c: any) => c.id === ids.nadia).unread, 0);
    await ok("POST", `/chat/${ids.nadia}`, "sabbir", { text: "On my way" });
    await ok("POST", `/chat/${ids.lab}`, "sabbir", { text: "Handing over" });
    for (const [who, other] of [["arif", "nadia"], ["arif", "sabbir"], ["mitu", "nadia"], ["otherlab", "nadia"], ["nadia", "nadia"]]) {
        await refused(403, "POST", `/chat/${ids[other]}`, who, { text: "x" });
        await refused(403, "GET", `/chat/${ids[other]}`, who);
    }
});

test("campaigns reach the chosen audience", async () => {
    await ok("POST", "/campaigns", "admin", { title: "For labs", body: "b", audience: "LAB", publishDate: todayInDhaka() });
    const later = await ok("POST", "/campaigns", "admin", { title: "Later", body: "b", audience: "ALL", publishDate: inDays(3) });
    assert.equal(later.status, "SCHEDULED");
    const titles = async (who: string) => (await ok("GET", "/notifications", who)).notifications.map((n: any) => n.title);
    assert.ok((await titles("lab")).includes("For labs"));
    assert.ok(!(await titles("nadia")).includes("For labs"));
    assert.equal((await ok("GET", "/campaigns/active")).length, 0);
    await ok("PATCH", `/campaigns/${later.id}/publish`, "admin");
    assert.ok((await titles("nadia")).includes("Later"));
    assert.equal((await ok("GET", "/campaigns/active")).length, 1);
});

test("sessions: refresh, logout, ban and login limit", async () => {
    const session = await ok("POST", "/auth/login", undefined, { email: "nadia@test.com", password: "secret1" });
    await ok("POST", "/auth/refresh-token", undefined, { refreshToken: session.refreshToken });
    await refused(401, "POST", "/auth/refresh-token", undefined, { refreshToken: session.accessToken });
    await ok("POST", "/auth/logout", undefined, { refreshToken: session.refreshToken });
    await refused(401, "POST", "/auth/refresh-token", undefined, { refreshToken: session.refreshToken });

    await ok("PATCH", `/users/${ids.arif}/status`, "admin", { status: "BANNED" });
    await refused(403, "GET", "/bookings", "arif");

    for (let i = 0; i < 10; i += 1) await refused(401, "POST", "/auth/login", undefined, { email: "nobody@test.com", password: "wrong1" });
    await refused(429, "POST", "/auth/login", undefined, { email: "nobody@test.com", password: "wrong1" });
});

test("support messages reach the admin, who can reset a password", async () => {
    const message = { name: "Nadia", email: "nadia@test.com", message: "I forgot my password", topic: "PASSWORD_RESET" };
    await ok("POST", "/support", undefined, message);
    await refused(400, "POST", "/support", undefined, { ...message, email: "x" });
    await refused(403, "GET", "/support", "nadia");
    const [saved] = await ok("GET", "/support?status=OPEN", "admin");
    assert.equal(saved.topic, "PASSWORD_RESET");
    await ok("PATCH", `/support/${saved.id}/status`, "admin", { status: "RESOLVED" });

    await refused(403, "PATCH", `/users/${ids.nadia}/reset-password`, "nadia");
    const { temporaryPassword } = await ok("PATCH", `/users/${ids.nadia}/reset-password`, "admin");
    await refused(401, "POST", "/auth/login", undefined, { email: "nadia@test.com", password: "secret1" });
    await ok("POST", "/auth/login", undefined, { email: "nadia@test.com", password: temporaryPassword });
});

test("health trends are per person, and tomorrow's visit gets a reminder", async () => {
    const trends = await ok("GET", "/reports/trends", "nadia");
    assert.ok(Array.isArray(trends));
    for (const trend of trends) assert.ok(trend.points.every((point: { value: number }) => Number.isFinite(point.value)));
    await refused(403, "GET", "/reports/trends", "admin");

    const { sendVisitReminders } = await import("../src/modules/booking/booking.reminder");
    await prisma.booking.updateMany({ data: { status: "APPROVED", collectionDate: new Date(`${inDays(1)}T00:00:00Z`) } });
    assert.ok((await sendVisitReminders()) > 0);
    const { notifications } = await ok("GET", "/notifications", "nadia");
    assert.ok(notifications.some((item: { title: string }) => item.title === "Sample collection tomorrow"));
});
