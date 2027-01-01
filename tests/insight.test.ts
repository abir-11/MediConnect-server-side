import assert from "node:assert/strict";
import { test } from "node:test";
import { URGENT } from "../src/modules/insight/insight.constant";
import { predictTurnaround, predictVisitRisk } from "../src/modules/insight/insight.prediction";
import { recommendTests } from "../src/modules/insight/insight.recommender";
import { analyseReport } from "../src/modules/insight/insight.report";

const CBC = "Complete Blood Count (CBC)";
const TESTS = [
    CBC, "Fasting Blood Glucose", "HbA1c", "Lipid Profile", "Liver Function Test (LFT)", "Kidney Function Test (KFT)",
    "Thyroid Profile (T3, T4, TSH)", "Vitamin D (25-OH)", "Urine Routine Examination", "Blood Culture",
].map((name) => ({ id: name, name }));
const suggest = (text: string) => recommendTests(text, TESTS).map((row) => row.name);

test("suggests a fitting test in English and Banglish", () => {
    const cases: [string, string][] = [
        ["I am very thirsty and urinate a lot at night", "Fasting Blood Glucose"],
        ["amar chul pore jacche ar ojon barche", "Thyroid Profile (T3, T4, TSH)"],
        ["khub durbol lage, matha ghure", CBC],
        ["prosrab e jala pora kore", "Urine Routine Examination"],
        ["exhausted all day long", CBC],
        ["tin din dhore jor", "Blood Culture"],
        ["my eyes look yellow", "Liver Function Test (LFT)"],
        ["lipid test korte chai", "Lipid Profile"],
        ["hater ar komorer har betha", "Vitamin D (25-OH)"],
    ];
    for (const [text, expected] of cases) assert.ok(suggest(text).slice(0, 2).includes(expected), `${text}: ${suggest(text)}`);
});

test("unrelated text gives no suggestion, an emergency is flagged", () => {
    for (const text of ["football match tomorrow", "what is the weather", "ami bari jabo", "price of rice"]) {
        assert.deepEqual(suggest(text), [], text);
    }
    for (const text of ["severe chest pain", "buke betha ar shash nite kosto"]) assert.ok(URGENT.test(text), text);
});

test("predictions follow load, fasting and past failures", () => {
    const quiet = predictTurnaround({ promisedHours: 24, testCount: 1, labActiveLoad: 0, hasCulture: false });
    const busy = predictTurnaround({ promisedHours: 24, testCount: 8, labActiveLoad: 60, hasCulture: false });
    assert.ok(quiet.estimatedHours < busy.estimatedHours && !quiet.lateRisk && busy.lateRisk);
    const easy = predictVisitRisk({ fastingHours: 0, slotHour: 8, leadDays: 1, pastVisits: 10, pastFailures: 0 });
    const hard = predictVisitRisk({ fastingHours: 12, slotHour: 16, leadDays: 10, pastVisits: 4, pastFailures: 3 });
    assert.deepEqual([easy.level, hard.level, hard.tips.length], ["low", "high", 4]);
});

test("a report is compared with its reference range", () => {
    const analysis = analyseReport([
        { parameter: "Hemoglobin", value: "6.5", refLow: 12, refHigh: 16 },
        { parameter: "Cholesterol", value: "210", refLow: null, refHigh: 200 },
        { parameter: "TSH", value: "2.1", refLow: 0.4, refHigh: 4.5 },
        { parameter: "Culture", value: "No growth", refLow: null, refHigh: null },
        { parameter: "Odd", value: "nan", refLow: 1, refHigh: 2 },
    ])!;
    assert.deepEqual(
        analysis.rows.map((row) => `${row.flag} ${row.severity}`),
        ["low marked", "high mild", "normal none", "unknown none", "unknown none"],
    );
    assert.equal(analysis.abnormalCount, 2);
    assert.equal(analyseReport([]), null);
});
