import * as v from "../../utils/validate";
import { testService } from "../test/test.service";
import { SUGGESTION_NOTE, URGENT, URGENT_NOTE } from "./insight.constant";
import { ISuggestPayload } from "./insight.interface";
import { recommendTests } from "./insight.recommender";

/** Suggests bookable tests from symptoms or concerns in the patient's own words. */
const suggestTests = async (payload: ISuggestPayload) => {
    const text = v.text(payload.text, "Description", 500);
    const tests = await testService.getAllTests({});
    const urgent = URGENT.test(text);
    return {
        recommendations: recommendTests(text, tests.filter((test) => test.labCount > 0)),
        urgent,
        note: urgent ? URGENT_NOTE : SUGGESTION_NOTE,
    };
};

export const insightService = { suggestTests };
