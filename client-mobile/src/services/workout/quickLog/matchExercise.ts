/**
 * Finding the exercise a quick-log line means.
 *
 * Gym shorthand ("incline db press", "ohp", "dumble curl") against the names in
 * the catalog ("Incline Dumbbell Press", "Overhead Press", "Dumbbell Curl").
 * Words are expanded through a shorthand table, compared one by one with a
 * small typo allowance, and the exercises already in today's routine are
 * preferred -- "incline press" on chest day is the incline press on the plan.
 *
 * Pure and dependency-free, like the parser, so the tests run it under Node.
 */

export type QuickLogTrackingType = "strength" | "cardio";

export type QuickLogCatalogItem = {
    id: string;
    name: string;
    trackingType: QuickLogTrackingType;
};

export type QuickLogRoutineItem = {
    id: string;
    title: string;
    exerciseCatalogId: string | null;
    trackingType: QuickLogTrackingType;
};

export type ExerciseMatch = {
    /** Stable across renders: "routine:<id>" or "catalog:<id>". */
    key: string;
    name: string;
    /** Set when the exercise is already in the running workout. */
    workoutExerciseId: string | null;
    catalogId: string | null;
    trackingType: QuickLogTrackingType;
    score: number;
};

export type MatchResult = {
    /** The match to preselect; null when nothing came close. */
    best: ExerciseMatch | null;
    /** True when the best match is clear enough to log without a choice. */
    confident: boolean;
    /** The best few, for the "did you mean" buttons. */
    candidates: ExerciseMatch[];
};

/** A learned correction: what the user typed -> what they meant. */
export type PersonalAliases = Record<string, { catalogId: string | null; title: string }>;

type MatchSources = {
    routine: QuickLogRoutineItem[];
    catalog: QuickLogCatalogItem[];
    aliases?: PersonalAliases;
};

// Single-word shorthand and common misspellings.
const WORD_ALIASES: Record<string, string> = {
    db: "dumbbell",
    dbs: "dumbbell",
    dumble: "dumbbell",
    dumbel: "dumbbell",
    dumbell: "dumbbell",
    dumbbel: "dumbbell",
    dumbels: "dumbbell",
    dumbells: "dumbbell",
    dumbles: "dumbbell",
    bb: "barbell",
    kb: "kettlebell",
    ohp: "overhead press",
    rdl: "romanian deadlift",
    rdls: "romanian deadlift",
    sldl: "stiff leg deadlift",
    dl: "deadlift",
    deads: "deadlift",
    pullup: "pull up",
    pullups: "pull up",
    chinup: "chin up",
    chinups: "chin up",
    pushup: "push up",
    pushups: "push up",
    situp: "sit up",
    situps: "sit up",
    // Too short for the plural rule, and "pull ups" is how most people type it.
    ups: "up",
    skullcrusher: "skull crusher",
    skullcrushers: "skull crusher",
    pulldowns: "pulldown",
    flys: "fly",
    flyes: "fly",
    flies: "fly",
    incl: "incline",
    decl: "decline",
    ext: "extension",
    exts: "extension",
    tri: "tricep",
    tris: "tricep",
    triceps: "tricep",
    bi: "bicep",
    bis: "bicep",
    biceps: "bicep",
    cg: "close grip",
    laterals: "lateral raise",
    lats: "lat",
};

// Whole-line shorthand: what a lifter means by the bare word.
const PHRASE_ALIASES: Record<string, string> = {
    bench: "bench press",
    squat: "back squat",
    curl: "bicep curl",
    "lat pull down": "lat pulldown",
    "pull down": "lat pulldown",
};

const MIN_SCORE = 0.45;
const CONFIDENT_SCORE = 0.8;
const CONFIDENT_GAP = 0.08;
const ROUTINE_BONUS = 0.12;
const MAX_CANDIDATES = 4;

function singular(word: string) {
    if (word.length <= 3) return word;
    if (word.endsWith("sses")) return word.slice(0, -2);
    if (/(ch|sh|x)es$/.test(word)) return word.slice(0, -2);
    if (word.endsWith("ss") || word.endsWith("us")) return word;
    if (word.endsWith("s")) return word.slice(0, -1);
    return word;
}

/**
 * Lowercased, shorthand expanded, plurals folded. Also the key a learned
 * correction is stored under, so "Incline DB press" and "incline db presses"
 * share one.
 */
export function normalizeExerciseText(text: string): string {
    const words = text
        .toLowerCase()
        .replace(/'/g, "")
        .replace(/[^a-z0-9°]+/g, " ")
        .split(" ")
        .filter(Boolean)
        .flatMap((word) => (WORD_ALIASES[word] ?? word).split(" "))
        .map(singular);

    const joined = words.join(" ");
    return PHRASE_ALIASES[joined] ?? joined;
}

function tokens(text: string) {
    return normalizeExerciseText(text).split(" ").filter(Boolean);
}

function levenshtein(a: string, b: string) {
    if (a === b) return 0;
    const previous = Array.from({ length: b.length + 1 }, (_, index) => index);
    for (let i = 1; i <= a.length; i += 1) {
        let diagonal = previous[0]!;
        previous[0] = i;
        for (let j = 1; j <= b.length; j += 1) {
            const above = previous[j]!;
            previous[j] = Math.min(
                above + 1,
                previous[j - 1]! + 1,
                diagonal + (a[i - 1] === b[j - 1] ? 0 : 1)
            );
            diagonal = above;
        }
    }
    return previous[b.length]!;
}

function wordSimilarity(a: string, b: string) {
    if (a === b) return 1;
    const shorter = Math.min(a.length, b.length);
    if (shorter >= 3 && (a.startsWith(b) || b.startsWith(a))) return 0.85;
    if (shorter < 4) return 0;
    const distance = levenshtein(a, b);
    if (distance === 1) return 0.8;
    if (distance === 2 && shorter >= 6) return 0.65;
    return 0;
}

/**
 * How well the typed words explain a name, from 0 to 1. Mostly "is every word
 * I typed in the name" (coverage), partly "does the name carry words I did not
 * type" (precision) -- so "incline press" prefers a three-word incline press
 * over a four-word one.
 */
function scoreName(query: string[], name: string[]) {
    if (query.length === 0 || name.length === 0) return 0;

    const coverage = query.reduce(
        (sum, word) => sum + Math.max(...name.map((candidate) => wordSimilarity(word, candidate))),
        0
    ) / query.length;
    const precision = name.reduce(
        (sum, word) => sum + Math.max(...query.map((candidate) => wordSimilarity(word, candidate))),
        0
    ) / name.length;

    return 0.65 * coverage + 0.35 * precision;
}

function buildCandidates({ routine, catalog }: MatchSources): Array<Omit<ExerciseMatch, "score">> {
    const routineCatalogIds = new Set(
        routine.map((exercise) => exercise.exerciseCatalogId).filter(Boolean)
    );

    return [
        ...routine.map((exercise) => ({
            key: `routine:${exercise.id}`,
            name: exercise.title,
            workoutExerciseId: exercise.id,
            catalogId: exercise.exerciseCatalogId,
            trackingType: exercise.trackingType,
        })),
        // An exercise already in the routine is offered once, as itself.
        ...catalog
            .filter((exercise) => !routineCatalogIds.has(exercise.id))
            .map((exercise) => ({
                key: `catalog:${exercise.id}`,
                name: exercise.name,
                workoutExerciseId: null,
                catalogId: exercise.id,
                trackingType: exercise.trackingType,
            })),
    ];
}

function rank(query: string, sources: MatchSources, minScore: number) {
    const queryTokens = tokens(query);
    if (queryTokens.length === 0) return [];

    return buildCandidates(sources)
        .map((candidate) => {
            const base = scoreName(queryTokens, tokens(candidate.name));
            const bonus = candidate.workoutExerciseId && base >= 0.5 ? ROUTINE_BONUS : 0;
            return { ...candidate, score: Math.round((base + bonus) * 1000) / 1000 };
        })
        .filter((candidate) => candidate.score >= minScore)
        .sort((left, right) => right.score - left.score || left.name.localeCompare(right.name));
}

function findLearned(query: string, sources: MatchSources): ExerciseMatch | null {
    const learned = sources.aliases?.[normalizeExerciseText(query)];
    if (!learned) return null;

    return buildCandidates(sources)
        .map((candidate) => ({ ...candidate, score: 2 }))
        .find((candidate) =>
            learned.catalogId
                ? candidate.catalogId === learned.catalogId
                : candidate.name.toLowerCase() === learned.title.toLowerCase()
        ) ?? null;
}

export function matchExercise(query: string, sources: MatchSources): MatchResult {
    const ranked = rank(query, sources, MIN_SCORE);
    const learned = findLearned(query, sources);

    if (learned) {
        return {
            best: learned,
            confident: true,
            candidates: [learned, ...ranked.filter((item) => item.key !== learned.key)]
                .slice(0, MAX_CANDIDATES),
        };
    }

    const [best, second] = ranked;
    if (!best) {
        return { best: null, confident: false, candidates: [] };
    }

    return {
        best,
        confident: best.score >= CONFIDENT_SCORE && (!second || best.score - second.score >= CONFIDENT_GAP),
        candidates: ranked.slice(0, MAX_CANDIDATES),
    };
}

/** For the "change exercise" search: looser, and a plain substring counts. */
export function searchExercisesForQuickLog(
    query: string,
    sources: MatchSources,
    limit = 8
): ExerciseMatch[] {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return [];

    const ranked = rank(query, sources, 0.3);
    const seen = new Set(ranked.map((item) => item.key));
    const substring = buildCandidates(sources)
        .filter((candidate) => !seen.has(candidate.key) && candidate.name.toLowerCase().includes(trimmed))
        .map((candidate) => ({ ...candidate, score: 0.3 }));

    return [...ranked, ...substring].slice(0, limit);
}
