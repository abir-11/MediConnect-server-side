import { CONCERNS } from "./insight.constant";

const MIN_SCORE = 0.36;
const COMMON_WORDS = ["test", "profile", "function", "blood", "routine"];

type Vector = Map<string, number>;

/** Pieces of 3 to 5 letters, inside each word. Banglish spelling varies a lot, so whole words would rarely match. */
const letterGroups = (text: string) => {
    const groups: string[] = [];
    for (const word of text.toLowerCase().split(/\s+/).filter(Boolean)) {
        const padded = ` ${word} `;
        for (let size = 3; size <= 5; size++) {
            for (let start = 0; start === 0 || start + size <= padded.length; start++) {
                groups.push(padded.slice(start, start + size));
            }
            if (padded.length <= size) break;
        }
    }
    return groups;
};

const count = (items: string[]) => {
    const counts: Vector = new Map();
    for (const item of items) counts.set(item, (counts.get(item) ?? 0) + 1);
    return counts;
};

const phrases = CONCERNS.flatMap((concern, owner) => concern.phrases.map((phrase) => ({ owner, groups: letterGroups(phrase) })));
const phrasesWith = count(phrases.flatMap(({ groups }) => [...new Set(groups)]));

/** TF-IDF: a letter group that is rare among the phrases says more than a common one. */
const toVector = (groups: string[]): Vector => {
    const vector: Vector = new Map();
    for (const [group, times] of count(groups)) {
        const found = phrasesWith.get(group);
        if (found) vector.set(group, (1 + Math.log(times)) * (Math.log((1 + phrases.length) / (1 + found)) + 1));
    }
    const length = Math.hypot(...vector.values()) || 1;
    return new Map([...vector].map(([group, weight]) => [group, weight / length]));
};

const phraseVectors = phrases.map(({ owner, groups }) => ({ owner, vector: toVector(groups) }));

const similarity = (a: Vector, b: Vector) => {
    let sum = 0;
    for (const [group, weight] of a) sum += weight * (b.get(group) ?? 0);
    return sum;
};

/** How well the text fits each concern, from 0 to 1. */
const scoreConcerns = (text: string) => {
    // Each part is scored alone, so "thirsty, hair fall" finds both concerns
    const parts = text.split(/[,.;\n]|\band\b|\bar\b/).filter((part) => part.trim().length > 2);
    const vectors = [...parts, text].map((part) => toVector(letterGroups(part)));
    const scores = CONCERNS.map(() => 0);
    for (const { owner, vector } of phraseVectors) {
        scores[owner] = Math.max(scores[owner], ...vectors.map((part) => similarity(part, vector)));
    }
    return scores;
};

const wordsOf = (text: string) => text.toLowerCase().match(/[a-z0-9]{3,}/g) ?? [];

/** Finds the tests that fit a description in English or Banglish. */
export const recommendTests = (text: string, tests: { id: string; name: string }[], limit = 4) => {
    const concernScores = scoreConcerns(text);
    const textWords = new Set(wordsOf(text));

    const scored = tests.map(({ id, name }) => {
        let score = 0;
        let reason = "";
        CONCERNS.forEach((concern, i) => {
            const position = concern.keywords.findIndex((keyword) => name.toLowerCase().includes(keyword));
            // Earlier keywords are the more specific tests for the concern
            const weighted = position < 0 ? 0 : concernScores[i] * (1 - 0.04 * position);
            if (weighted > score) {
                score = weighted;
                reason = concern.topic;
            }
        });
        // Naming the test itself always counts
        if (wordsOf(name).some((word) => !COMMON_WORDS.includes(word) && textWords.has(word))) {
            score = Math.max(score, 0.9);
            reason ||= "You mentioned this test";
        }
        return { testId: id, name, score: Math.round(Math.min(score, 1) * 100) / 100, reason };
    });
    return scored
        .filter((row) => row.score >= MIN_SCORE)
        .sort((a, b) => b.score - a.score)
        .slice(0, limit);
};
