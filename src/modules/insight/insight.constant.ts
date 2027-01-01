/** Words that connect a health concern to tests. Put the most specific test keyword first. */
export const CONCERNS: { topic: string; keywords: string[]; phrases: string[] }[] = [
    {
        topic: "Diabetes and blood sugar",
        keywords: ["glucose", "hba1c", "sugar", "diabetes"],
        phrases: [
            "diabetes", "high blood sugar", "very thirsty", "frequent urination at night", "sudden weight loss with hunger",
            "wounds heal slowly", "sugar barse", "bar bar prosrab hoy", "khub pipasha lage", "diabetes ache kina",
            "family history of diabetes",
        ],
    },
    {
        topic: "Heart and cholesterol",
        keywords: ["lipid", "cholesterol", "troponin"],
        phrases: [
            "high cholesterol", "heart health check", "high blood pressure", "overweight and fatty food",
            "family history of heart disease", "cholesterol beshi", "pressure beshi", "heart er shomossha", "buk dhorfor kore",
            "smoker heart risk",
        ],
    },
    {
        topic: "Thyroid",
        keywords: ["thyroid", "tsh"],
        phrases: [
            "thyroid problem", "gaining weight for no reason", "always feeling cold", "hair fall", "neck swelling",
            "irregular period and tired", "chul pore jacche", "ojon bere jacche", "golay fola", "thyroid er shomossha",
            "mood swings and dry skin",
        ],
    },
    {
        topic: "Anemia and general blood health",
        keywords: ["cbc", "complete blood", "ferritin", "iron", "esr"],
        phrases: [
            "always tired and weak", "feeling exhausted every day", "no energy", "pale skin", "dizzy when standing",
            "short of breath on stairs", "low hemoglobin", "heavy periods", "durbol lage", "matha ghure", "rokto shunnota",
            "shorir durbol", "easy bruising",
        ],
    },
    {
        topic: "Infection and fever",
        keywords: ["culture", "cbc", "complete blood", "esr", "dengue", "widal", "crp"],
        phrases: [
            "fever for several days", "chills and fever", "body ache with fever", "infection", "jor hoyeche",
            "koyek din dhore jor", "high fever", "jor komche na", "shorir betha ar jor", "kapuni diye jor",
        ],
    },
    {
        topic: "Urinary problems",
        keywords: ["urine"],
        phrases: [
            "burning when urinating", "urine infection", "cloudy urine", "blood in urine", "lower belly pain when urinating",
            "prosrabe jala pora", "prosrab e betha", "uti",
        ],
    },
    {
        topic: "Liver",
        keywords: ["liver", "lft", "bilirubin", "hepatitis"],
        phrases: [
            "yellow eyes", "jaundice", "dark urine and pale stool", "fatty liver", "pain in upper right belly", "chokh holud",
            "jondis", "liver er shomossha", "loss of appetite and nausea", "bomi bomi bhab",
        ],
    },
    {
        topic: "Kidney",
        keywords: ["kidney", "kft", "creatinine", "urea"],
        phrases: [
            "swollen feet and face", "kidney problem", "less urine than usual", "high creatinine", "foamy urine",
            "kidney er shomossha", "pa fule gese", "mukh fola", "long term painkiller use", "back pain near kidneys",
        ],
    },
    {
        topic: "Bones and vitamin D",
        keywords: ["vitamin d", "calcium"],
        phrases: [
            "bone pain", "muscle weakness", "joint pain", "back pain", "rarely go out in the sun", "harer betha", "gite betha",
            "komor betha", "vitamin d kom", "muscle cramps",
        ],
    },
];

/** These need a doctor or hospital now, not a home collection. */
export const URGENT =
    /chest pain|can'?t breathe|cannot breathe|trouble breathing|difficulty breathing|unconscious|fainted|passed out|stroke|face droop|slurred speech|heavy bleeding|vomiting blood|seizure|suicid|buke? (khub )?(betha|batha|byatha)|shash (nite|kosto)|shashkosto|oggan|khichuni/i;

export const SUGGESTION_NOTE = "This is a suggestion from your words, not a diagnosis. Ask a doctor which tests you need.";
export const URGENT_NOTE =
    "What you describe can be an emergency. Please go to a hospital or call 999 now instead of waiting for a test.";
export const REPORT_NOTE =
    "This only compares numbers with the lab's reference range. It is not a diagnosis. Please discuss the report with a doctor.";
