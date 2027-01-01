/**
 * Fills an EMPTY database with an admin, demo accounts, a test catalogue and
 * about six months of fictional bookings. It stops if any user already exists.
 */
import bcrypt from "bcryptjs";
import { BookingStatus, Gender } from "./generated/prisma/enums";
import { prisma } from "../src/lib/prisma";
import { SLOTS } from "../src/modules/booking/booking.constant";
import { randomCode } from "../src/utils/code";
import { dateOnly } from "../src/utils/dates";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

// A fixed sequence, so every seed gives the same demo data
let state = 42;
const random = () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
};
const pick = <T>(list: T[]) => list[Math.floor(random() * list.length)];

const CATEGORIES = [
    ["Hematology", "Blood cells, clotting and blood disorders"],
    ["Biochemistry", "Sugar, fats, liver and kidney markers"],
    ["Hormone", "Thyroid, vitamin and reproductive hormones"],
    ["Microbiology", "Bacteria and other infections"],
];

const NO_FASTING = "No fasting needed. Drink water as usual and keep one arm easy to reach.";

type TTestSeed = {
    name: string;
    category: string;
    description: string;
    sampleType?: string;
    fastingHours?: number;
    preparation?: string;
    price: number;
    hours: number;
    results: [parameter: string, unit: string, low: number | null, high: number | null][];
};

const TESTS: TTestSeed[] = [
    { name: "Complete Blood Count (CBC)", category: "Hematology", description: "Measures red and white blood cells and platelets for an overview of your blood health.", price: 450, hours: 12, results: [["Hemoglobin", "g/dL", 12, 16], ["White blood cells", "10^3/uL", 4, 11], ["Platelets", "10^3/uL", 150, 410]] },
    { name: "ESR", category: "Hematology", description: "Shows how quickly red blood cells settle, a general sign of inflammation.", price: 250, hours: 12, results: [["ESR", "mm/hr", 0, 20]] },
    { name: "Fasting Blood Glucose", category: "Biochemistry", description: "Measures fasting blood sugar to screen for and monitor diabetes.", fastingHours: 8, preparation: "Do not eat for 8 to 12 hours. Plain water is fine. Ask your doctor before changing diabetes medicine.", price: 300, hours: 12, results: [["Fasting glucose", "mmol/L", 3.9, 6.1]] },
    { name: "HbA1c", category: "Biochemistry", description: "Shows your average blood sugar over the last two to three months.", price: 900, hours: 24, results: [["HbA1c", "%", 4, 5.7]] },
    { name: "Lipid Profile", category: "Biochemistry", description: "Measures cholesterol and triglycerides for a clearer view of heart health.", fastingHours: 9, preparation: "Do not eat for 9 to 12 hours. Plain water is fine. Avoid a heavy or fatty meal the night before.", price: 1100, hours: 24, results: [["Total cholesterol", "mg/dL", null, 200], ["HDL cholesterol", "mg/dL", 40, null], ["LDL cholesterol", "mg/dL", null, 130], ["Triglycerides", "mg/dL", null, 150]] },
    { name: "Liver Function Test (LFT)", category: "Biochemistry", description: "Measures enzymes, proteins and bilirubin linked to liver health.", preparation: "Fasting is usually not needed. Tell the collector about any medicines you take.", price: 1300, hours: 24, results: [["ALT", "U/L", 7, 56], ["AST", "U/L", 10, 40], ["Total bilirubin", "mg/dL", 0.1, 1.2]] },
    { name: "Kidney Function Test (KFT)", category: "Biochemistry", description: "Measures creatinine, urea and other markers of kidney function.", preparation: "Fasting is usually not needed. Avoid hard exercise the day before.", price: 1250, hours: 24, results: [["Creatinine", "mg/dL", 0.6, 1.3], ["Urea", "mg/dL", 15, 40]] },
    { name: "Thyroid Profile (T3, T4, TSH)", category: "Hormone", description: "Checks thyroid hormones to see how well the thyroid gland works.", preparation: "No fasting needed. Tell the lab if you take biotin or thyroid medicine.", price: 1450, hours: 24, results: [["TSH", "mIU/L", 0.4, 4.5], ["Free T4", "ng/dL", 0.8, 1.8], ["Free T3", "pg/mL", 2.3, 4.2]] },
    { name: "Vitamin D (25-OH)", category: "Hormone", description: "Measures vitamin D, which supports bones, muscles and immunity.", price: 2800, hours: 48, results: [["Vitamin D", "ng/mL", 30, 100]] },
    { name: "Serum Ferritin", category: "Hematology", description: "Measures stored iron to look for iron deficiency.", price: 1200, hours: 24, results: [["Ferritin", "ng/mL", 15, 200]] },
    { name: "Urine Routine Examination", category: "Microbiology", description: "Looks for signs of infection, sugar and protein in urine.", sampleType: "Urine", preparation: "Collect a clean mid-stream sample in the container from the collector.", price: 250, hours: 12, results: [["Pus cells", "/HPF", 0, 5], ["Urine protein", "mg/dL", 0, 15]] },
    { name: "Urine Culture", category: "Microbiology", description: "Finds the bacteria behind a urinary infection.", sampleType: "Urine", preparation: "Collect a clean mid-stream sample, before starting antibiotics if possible.", price: 900, hours: 96, results: [] },
    { name: "Blood Culture", category: "Microbiology", description: "Checks a blood sample for signs of a bloodstream infection.", price: 1750, hours: 120, results: [] },
];

const LABS = [
    { email: "greenlife", name: "GreenLife Diagnostics", owner: "Dr. Imran Chowdhury", area: "Dhanmondi", hours: "8:00 AM - 9:00 PM", factor: 1, speed: 0.75 },
    { email: "citylab", name: "CityLab Diagnostics", owner: "Dr. Sadia Islam", area: "Gulshan", hours: "7:30 AM - 8:00 PM", factor: 1.18, speed: 0.6 },
    { email: "apex", name: "Apex Diagnostic Center", owner: "Dr. Kamal Hossain", area: "Uttara", hours: "8:00 AM - 7:00 PM", factor: 1.07, speed: 0.95 },
];

const PACKAGES = [
    { name: "Basic Health Package", description: "An everyday wellness check.", tests: ["Complete Blood Count (CBC)", "Fasting Blood Glucose", "Urine Routine Examination"], off: 0.18 },
    { name: "Full Body Check-up", description: "A broader overview of blood, sugar, heart, liver, kidney and thyroid.", tests: ["Complete Blood Count (CBC)", "Fasting Blood Glucose", "Lipid Profile", "Liver Function Test (LFT)", "Kidney Function Test (KFT)", "Thyroid Profile (T3, T4, TSH)"], off: 0.22 },
    { name: "Diabetes Care Package", description: "Blood sugar and kidney markers for people living with diabetes.", tests: ["Fasting Blood Glucose", "HbA1c", "Kidney Function Test (KFT)"], off: 0.2 },
    { name: "Women's Health Package", description: "Blood count, iron, thyroid and vitamin D.", tests: ["Complete Blood Count (CBC)", "Serum Ferritin", "Thyroid Profile (T3, T4, TSH)", "Vitamin D (25-OH)"], off: 0.17 },
];

const COMMENTS = [
    "The collector was on time and explained every step.",
    "Booked for my father without a trip across town. Very easy.",
    "Comparing prices in one place helped me choose the lab.",
    "The report came a little earlier than promised.",
];

const FLOW: BookingStatus[] = ["PENDING", "APPROVED", "ASSIGNED", "ON_THE_WAY", "COLLECTED", "RECEIVED", "PROCESSING", "REPORT_READY"];

const resultValue = (low: number | null, high: number | null) => {
    const from = low ?? (high ?? 1) * 0.5;
    const to = high ?? from * 1.6;
    // About one result in six falls outside its range
    const position = random() < 0.16 ? 1.05 + random() * 0.25 : 0.15 + random() * 0.7;
    const value = from + (to - from) * position;
    return String(Number(value.toFixed(value < 20 ? 1 : 0)));
};

const main = async () => {
    const adminPassword = process.env.ADMIN_PASSWORD;
    const demoPassword = process.env.DEMO_PASSWORD;
    if (!adminPassword || !demoPassword) throw new Error("Set ADMIN_PASSWORD and DEMO_PASSWORD in .env first");
    if (await prisma.user.count()) {
        console.log("The database already has users, so nothing was seeded.");
        return;
    }

    const [adminHash, demoHash] = await Promise.all([bcrypt.hash(adminPassword, 10), bcrypt.hash(demoPassword, 10)]);
    const now = Date.now();
    const joined = new Date(now - 200 * DAY);
    const account = (email: string, name: string, phone: string) => ({
        email: `${email}@mediconnect.com`,
        name,
        phone,
        password: demoHash,
        status: "APPROVED" as const,
        createdAt: joined,
    });

    const admin = await prisma.user.create({
        data: { ...account("admin", "Ayesha Karim", "01700000001"), email: process.env.ADMIN_EMAIL || "admin@mediconnect.com", password: adminHash, role: "ADMIN" },
    });
    await prisma.setting.create({ data: { id: 1, collectionFee: 150, commissionRate: 8 } });

    const categories = new Map<string, string>();
    for (const [name, description] of CATEGORIES) {
        const category = await prisma.testCategory.create({ data: { name, description } });
        categories.set(name, category.id);
    }
    const testIds = new Map<string, string>();
    for (const test of TESTS) {
        const created = await prisma.test.create({
            data: {
                name: test.name,
                categoryId: categories.get(test.category)!,
                description: test.description,
                sampleType: test.sampleType ?? "Blood",
                fastingHours: test.fastingHours ?? 0,
                preparation: test.preparation ?? NO_FASTING,
            },
        });
        testIds.set(test.name, created.id);
    }

    const labs = [];
    for (const [index, lab] of LABS.entries()) {
        const priceOf = (test: TTestSeed) => Math.round((test.price * lab.factor) / 10) * 10;
        const hoursOf = (test: TTestSeed) => Math.max(6, Math.round(test.hours * (index === 1 ? 0.8 : 1)));
        // The third lab does not run cultures
        const offered = TESTS.filter((test) => index < 2 || !test.name.includes("Culture"));
        const user = await prisma.user.create({
            data: {
                ...account(lab.email, lab.name, `0170000001${index}`),
                role: "LAB",
                address: `${lab.area}, Dhaka`,
                labProfile: {
                    create: {
                        name: lab.name,
                        ownerName: lab.owner,
                        area: lab.area,
                        hours: lab.hours,
                        licenseNo: `DEMO-LIC-${100 + index}`,
                        about: `${lab.name} runs routine and special tests in ${lab.area}, with sample collection from home.`,
                        tests: { create: offered.map((test) => ({ testId: testIds.get(test.name)!, price: priceOf(test), deliveryHours: hoursOf(test) })) },
                        packages: {
                            create: PACKAGES.map((pack) => {
                                const tests = TESTS.filter((test) => pack.tests.includes(test.name));
                                const originalPrice = tests.reduce((sum, test) => sum + priceOf(test), 0);
                                return {
                                    name: pack.name,
                                    description: pack.description,
                                    originalPrice,
                                    price: Math.round((originalPrice * (1 - pack.off)) / 50) * 50,
                                    deliveryHours: Math.max(...tests.map(hoursOf)),
                                    items: { create: tests.map((test) => ({ testId: testIds.get(test.name)! })) },
                                };
                            }),
                        },
                    },
                },
            },
            include: { labProfile: { include: { tests: { include: { test: true } }, packages: { include: { items: { include: { test: true } } } } } } },
        });
        labs.push({ ...user.labProfile!, userId: user.id, speed: lab.speed });
    }

    const collectors = [];
    for (const [index, [email, name, area]] of [["sabbir", "Sabbir Hasan", "Dhanmondi"], ["mitu", "Mitu Akter", "Gulshan"]].entries()) {
        collectors.push(
            await prisma.user.create({
                data: {
                    ...account(email, name, `0170000002${index}`),
                    role: "COLLECTOR",
                    collectorProfile: { create: { area, experience: `${3 + index} years of home sample collection` } },
                },
            }),
        );
    }

    const patients = [];
    for (const [index, [email, name, gender, address]] of [
        ["nadia", "Nadia Rahman", "FEMALE", "House 12, Road 8A, Dhanmondi, Dhaka"],
        ["arif", "Arif Hossain", "MALE", "House 7, Road 11, Banani, Dhaka"],
        ["tania", "Tania Sultana", "FEMALE", "Flat 4B, Sector 7, Uttara, Dhaka"],
    ].entries()) {
        patients.push(
            await prisma.user.create({
                data: {
                    ...account(email, name, `0170000003${index}`),
                    address,
                    role: "PATIENT",
                    patientProfile: { create: { gender: gender as Gender, birthDate: dateOnly(`199${index + 1}-04-1${index}`) } },
                    familyMembers:
                        index === 0
                            ? {
                                  create: [
                                      { name: "Abdur Rahman", relationship: "Father", gender: "MALE", birthDate: dateOnly("1958-08-14"), notes: "Diabetic" },
                                      { name: "Rokeya Begum", relationship: "Mother", gender: "FEMALE", birthDate: dateOnly("1963-02-20") },
                                  ],
                              }
                            : undefined,
                },
                include: { familyMembers: true },
            }),
        );
    }

    // Accounts waiting for the admin
    await prisma.user.create({
        data: { ...account("metrocare", "MetroCare Lab", "01700000041"), status: "PENDING", createdAt: new Date(now - DAY), role: "LAB", labProfile: { create: { name: "MetroCare Lab", ownerName: "Dr. Tanzina Ahmed", area: "Mirpur", licenseNo: "DEMO-LIC-201" } } },
    });
    await prisma.user.create({
        data: { ...account("farhana", "Farhana Akter", "01700000042"), status: "PENDING", createdAt: new Date(now - 2 * DAY), role: "COLLECTOR", collectorProfile: { create: { area: "Mohammadpur", experience: "2 years at a private clinic" } } },
    });
    await prisma.user.create({
        data: { ...account("rahim", "Rahim Uddin", "01700000043"), status: "PENDING", createdAt: new Date(now - 4 * HOUR), role: "PATIENT", patientProfile: { create: { gender: "MALE" } } },
    });

    // Six months of finished bookings, then a few open ones
    const plan: { daysAgo: number; status: BookingStatus }[] = Array.from({ length: 64 }, (_, i) => ({
        daysAgo: Math.round(175 - i * 2.65),
        status: i % 13 === 6 ? "FAILED" : i % 17 === 9 ? "CANCELLED" : i % 29 === 20 ? "REJECTED" : "REPORT_READY",
    }));
    plan.push(
        { daysAgo: 1, status: "PROCESSING" },
        { daysAgo: 1, status: "RECEIVED" },
        { daysAgo: 0.4, status: "COLLECTED" },
        { daysAgo: 0.6, status: "ASSIGNED" },
        { daysAgo: 0.5, status: "APPROVED" },
        { daysAgo: 0.3, status: "PENDING" },
        { daysAgo: 0.2, status: "PENDING" },
        { daysAgo: 0.1, status: "PENDING" },
    );

    for (const [index, { daysAgo, status }] of plan.entries()) {
        const lab = labs[random() < 0.45 ? 0 : random() < 0.6 ? 1 : 2];
        const patient = random() < 0.5 ? patients[0] : pick(patients);
        const member = patient.familyMembers.length && random() < 0.55 ? pick(patient.familyMembers) : null;
        const usePackage = random() < 0.25;
        const chosen = usePackage ? [] : [...new Set([pick(lab.tests), ...(random() < 0.35 ? [pick(lab.tests)] : [])])];
        const pack = usePackage ? pick(lab.packages) : null;
        const items = pack
            ? [{ packageId: pack.id, name: pack.name, price: pack.price, originalPrice: pack.originalPrice }]
            : chosen.map((offer) => ({ testId: offer.testId, name: offer.test.name, price: offer.price, originalPrice: offer.price }));
        const testNames = pack ? pack.items.map((item) => item.test.name) : chosen.map((offer) => offer.test.name);
        const promisedHours = pack ? pack.deliveryHours : Math.max(...chosen.map((offer) => offer.deliveryHours));

        const subtotal = items.reduce((sum, item) => sum + item.originalPrice, 0);
        const testsTotal = items.reduce((sum, item) => sum + item.price, 0);
        const total = testsTotal + 150;
        const createdAt = new Date(now - daysAgo * DAY);
        const open = !["REPORT_READY", "FAILED", "CANCELLED", "REJECTED"].includes(status);
        const collectionDay = new Date((open && FLOW.indexOf(status) < 4 ? now + (status === "ASSIGNED" ? 0 : DAY) : createdAt.getTime() + (open ? 0 : DAY)));
        const collector = pick(collectors);

        const path: BookingStatus[] =
            status === "FAILED" ? ["PENDING", "APPROVED", "ASSIGNED", "ON_THE_WAY", "FAILED"]
            : status === "CANCELLED" ? ["PENDING", "APPROVED", "CANCELLED"]
            : status === "REJECTED" ? ["PENDING", "REJECTED"]
            : FLOW.slice(0, FLOW.indexOf(status) + 1);
        // Hours after booking that each step happened
        const step = open ? 0.35 : 1;
        const collectedAfter = 26 * step;
        const reportAfter = collectedAfter + promisedHours * lab.speed * (0.7 + random() * 0.6);
        const offsets: Partial<Record<BookingStatus, number>> = { PENDING: 0, APPROVED: 2 * step, REJECTED: 3, CANCELLED: 5, ASSIGNED: 5 * step, ON_THE_WAY: 25 * step, FAILED: 26, COLLECTED: collectedAfter, RECEIVED: collectedAfter + 2 * step, PROCESSING: collectedAfter + 4 * step, REPORT_READY: Math.max(reportAfter, collectedAfter + 5) };
        const at = (s: BookingStatus) => new Date(Math.min(createdAt.getTime() + offsets[s]! * HOUR, now - (FLOW.length - path.indexOf(s)) * 60_000));

        const hasCollector = path.includes("ASSIGNED");
        const collected = path.includes("COLLECTED");
        const done = status === "REPORT_READY";
        const paidOnline = random() < 0.65;
        const paid = done || collected || (paidOnline && status !== "PENDING");
        const types = [...new Set(TESTS.filter((test) => testNames.includes(test.name)).map((test) => test.sampleType ?? "Blood"))];
        const rows = TESTS.filter((test) => testNames.includes(test.name)).flatMap((test) => test.results);

        await prisma.booking.create({
            data: {
                code: randomCode("MC", 6),
                patientId: patient.id,
                familyMemberId: member?.id,
                labId: lab.id,
                collectorId: hasCollector ? collector.id : null,
                address: patient.address!,
                collectionDate: dateOnly(collectionDay.toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" })),
                slot: status === "ASSIGNED" ? SLOTS[4] : SLOTS[index % SLOTS.length],
                subtotal,
                discount: subtotal - testsTotal,
                collectionFee: 150,
                total,
                commissionRate: 8,
                commissionAmount: Math.round(testsTotal * 0.08),
                promisedHours,
                status,
                failureReason: status === "FAILED" ? pick(["PATIENT_UNAVAILABLE", "NOT_FASTING"] as const) : null,
                statusNote: status === "REJECTED" ? "No free collector on this day" : null,
                createdAt,
                items: { create: items },
                logs: {
                    create: path.map((s) => ({
                        status: s,
                        createdAt: at(s),
                        userId: ["PENDING", "CANCELLED"].includes(s) ? patient.id : ["ON_THE_WAY", "COLLECTED", "FAILED"].includes(s) ? collector.id : lab.userId,
                    })),
                },
                samples: collected
                    ? {
                          create: types.map((sampleType) => ({
                              code: randomCode("SM", 8),
                              sampleType,
                              collectedAt: at("COLLECTED"),
                              ...(path.includes("RECEIVED") ? { handedOverAt: at("RECEIVED"), receivedAt: at("RECEIVED"), receivedBy: "Front desk" } : {}),
                          })),
                      }
                    : undefined,
                payment: {
                    create: {
                        amount: total,
                        method: paidOnline ? "ONLINE" : "CASH",
                        createdAt,
                        ...(paid
                            ? {
                                  status: ["CANCELLED", "REJECTED"].includes(status) ? "REFUNDED" : "PAID",
                                  provider: paidOnline ? pick(["bKash", "Nagad", "Card"]) : "Cash",
                                  transactionId: randomCode(paidOnline ? "TXN" : "CASH", 12),
                                  paidAt: paidOnline ? createdAt : at(collected ? "COLLECTED" : "PENDING"),
                              }
                            : {}),
                    },
                },
                report: done
                    ? {
                          create: {
                              signedBy: "Demo Lab Reviewer",
                              remarks: "Fictional results for demonstration only.",
                              publishedAt: at("REPORT_READY"),
                              results: {
                                  create: rows.length
                                      ? rows.map(([parameter, unit, refLow, refHigh], position) => ({ position, parameter, unit, refLow, refHigh, value: resultValue(refLow, refHigh) }))
                                      : [{ position: 0, parameter: "Culture", value: "No growth" }],
                              },
                          },
                      }
                    : undefined,
                review: done && index % 3 === 0 ? { create: { labId: lab.id, patientId: patient.id, rating: random() < 0.7 ? 5 : 4, comment: COMMENTS[(index / 3) % COMMENTS.length], createdAt: new Date(at("REPORT_READY").getTime() + 1000) } } : undefined,
            },
        });
    }

    const campaign = {
        title: "Preventive health week",
        body: "Compare check-up packages from verified labs and book a home collection that suits you.",
    };
    await prisma.campaign.create({ data: { ...campaign, createdById: admin.id, status: "PUBLISHED", publishAt: new Date(now - DAY) } });
    await prisma.notification.createMany({
        data: [...labs.map((lab) => lab.userId), ...collectors.map((c) => c.id), ...patients.map((p) => p.id)].map((userId) => ({
            userId,
            title: campaign.title,
            body: campaign.body,
            createdAt: new Date(now - DAY),
        })),
    });

    const [userAId, userBId] = [patients[0].id, labs[0].userId].sort();
    await prisma.conversation.create({
        data: {
            userAId,
            userBId,
            messages: { create: { senderId: labs[0].userId, text: "Hello Nadia! Let us know if you have a question about your test." } },
        },
    });

    console.log("Seeded the database.");
    console.log(`Admin: ${admin.email} (ADMIN_PASSWORD)`);
    console.log("Demo (DEMO_PASSWORD): greenlife@, citylab@, apex@, sabbir@, mitu@, nadia@, arif@, tania@mediconnect.com");
};

main()
    .catch((error) => {
        console.error(error);
        process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
