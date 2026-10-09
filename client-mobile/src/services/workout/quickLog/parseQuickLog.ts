/**
 * Quick log: "3 sets incline db press 12 10 9" -> an exercise name and sets.
 *
 * No AI on purpose. Gym notes are a small language -- sets, reps, a weight and
 * a unit -- and the exercise list is already on the phone, so a parser is
 * instant, free and works with no connection. Each logged line can be undone
 * or moved to another exercise, so a misread costs one tap.
 *
 * Pure and dependency-free so the unit tests can run it under plain Node.
 */

export type QuickLogSet = {
    /** Null when the line named sets but no reps ("3 sets bench"). */
    reps: number | null;
    /** Always kilograms -- the app stores kg. Null means "keep the plan's". */
    weightKg: number | null;
};

export type QuickLogEntry = {
    /** The line as typed, for the confirm card and for learned aliases. */
    raw: string;
    /** What is left once the numbers and filler are taken out. */
    exerciseText: string;
    sets: QuickLogSet[];
    /** Cardio values; null when the line did not mention them. */
    distanceKm: number | null;
    durationMinutes: number | null;
};

const LB_TO_KG = 0.45359237;
const MILE_TO_KM = 1.609344;
const MAX_SETS = 20;
const MAX_REPS = 500;
const MAX_WEIGHT_KG = 700;
// "3x10" is sets x reps; "100x5" is weight x reps. Nobody does more than this
// many sets of one exercise, so a bigger left-hand number is a weight.
const MAX_SETS_IN_NXM = 10;

const NUM = "(\\d+(?:\\.\\d+)?)";
const WEIGHT_UNIT = "(kgs?|kilos?|kilograms?|lbs?|pounds?)";
// After a rep count: the number is not followed by a unit, a decimal, or a
// set word -- so "60kg 65kg" never reads 65 as reps.
const NOT_WEIGHT_OR_SETS = "(?![.\\d])(?!\\s*(?:kgs?|kilos?|kilograms?|lbs?|pounds?|sets?|rounds?)\\b)";
// A bare number this many times the reps beside it, at either end of the
// list, is the weight: "bench 12 10 8 60", "squat 100 5 5 5".
const WEIGHT_RATIO = 2;
const MIN_BARE_WEIGHT = 15;

// Words that say how something was done rather than what was done.
const FILLER_WORDS = new Set([
    "a", "an", "and", "at", "did", "do", "done", "each", "for", "i", "my", "of",
    "on", "per", "rep", "reps", "round", "rounds", "set", "sets", "side", "sides",
    "the", "then", "times", "to", "with", "x", "bw", "bodyweight",
    "hand", "hands", "using",
]);

const toKg = (value: number, unit: string | undefined) =>
    unit && /^(lb|pound)/.test(unit) ? roundWeight(value * LB_TO_KG) : value;

// Plates come in 0.5 kg steps at the finest; a converted 61.234 kg reads as noise.
const roundWeight = (value: number) => Math.round(value * 10) / 10;

const isValidReps = (value: number) =>
    Number.isInteger(value) && value > 0 && value <= MAX_REPS;

const isValidWeight = (value: number) =>
    Number.isFinite(value) && value >= 0 && value <= MAX_WEIGHT_KG;

/**
 * Runs `pattern` over `text`, hands each match to `onMatch`, and blanks the
 * matched span out so later passes do not read the same numbers twice. Spaces
 * rather than deletion keep the remaining numbers in their typed order.
 */
function consume(
    text: string,
    pattern: RegExp,
    onMatch: (match: RegExpExecArray) => boolean | void
): string {
    return text.replace(pattern, (...args) => {
        const match = args.slice(0, -2) as unknown as RegExpExecArray;
        const keep = onMatch(match) === false;
        return keep ? match[0] : " ".repeat(match[0].length);
    });
}

function normalizeLine(line: string) {
    return ` ${line.toLowerCase()} `
        .replace(/[×✕]/g, "x")
        .replace(/[–—]/g, " ")
        // A decimal comma right before a unit is a decimal: "12,5kg".
        .replace(/(\d),(\d{1,2})(?=\s*(?:kgs?|kilos?|kilograms?|lbs?|pounds?)\b)/g, "$1.$2")
        // List separators. Anywhere else a comma separates reps: "12,10,8".
        .replace(/[,;/+&|]/g, " ")
        // "12reps" / "3sets" -> "12 reps" / "3 sets" so word boundaries work.
        .replace(/(\d)(reps?|sets?|rounds?)\b/g, "$1 $2");
}

/**
 * Which leftover number, if any, is a weight typed without a unit.
 *
 * Only ever one at either end of the list, and only when something marks it
 * out: the other numbers are labelled reps ("10 reps 60"), the list is one
 * longer than the stated set count ("3 sets 12 10 9 20"), or it dwarfs the
 * reps beside it ("12 10 8 60", "100 5 5 5"). "pull ups 10 8 6" is left alone.
 */
function findBareWeight(
    leftovers: Array<{ value: number; labelled: boolean }>,
    setCount: number | null
): number | null {
    const last = leftovers.length - 1;
    const edges = [0, last];

    const unlabelled = leftovers
        .map((item, index) => ({ ...item, index }))
        .filter((item) => !item.labelled);
    if (unlabelled.length === 1 && leftovers.some((item) => item.labelled)) {
        return unlabelled[0]!.index;
    }

    if (setCount !== null && leftovers.length === setCount + 1) {
        // The odd one out is whichever end is heavier -- if it looks like a
        // weight at all. "2 sets 10 8 6" is just more reps than sets.
        const index = leftovers[last]!.value >= leftovers[0]!.value ? last : 0;
        const value = leftovers[index]!.value;
        const rest = leftovers.filter((_, other) => other !== index).map((item) => item.value);
        if (value >= MIN_BARE_WEIGHT && value > Math.max(...rest)) {
            return index;
        }
    }

    if (leftovers.length < 3) {
        return null;
    }

    for (const index of edges) {
        const value = leftovers[index]!.value;
        const rest = leftovers.filter((_, other) => other !== index).map((item) => item.value);
        if (
            !leftovers[index]!.labelled &&
            value >= MIN_BARE_WEIGHT &&
            value >= WEIGHT_RATIO * Math.max(...rest)
        ) {
            return index;
        }
    }

    return null;
}

export function parseQuickLogLine(line: string): QuickLogEntry | null {
    const raw = line.trim();
    if (!raw) {
        return null;
    }

    let text = normalizeLine(raw);
    // Declared through `as` so TypeScript does not narrow them to their
    // initial value: most are only ever assigned inside `consume` callbacks.
    let durationMinutes = null as number | null;
    let distanceKm = null as number | null;
    let globalWeight = null as number | null;
    // Weights given once each, in order, for a run of sets: "3x10 60kg 65kg 70kg".
    const weightList: number[] = [];
    let setCount = null as number | null;
    let bodyweight = false as boolean;
    const pairs: QuickLogSet[] = [];
    let nxm = null as { sets: number; reps: number } | null;

    const addDuration = (minutes: number) => {
        durationMinutes = (durationMinutes ?? 0) + minutes;
    };
    const addDistance = (km: number) => {
        distanceKm = (distanceKm ?? 0) + km;
    };

    // --- Cardio: time and distance ------------------------------------
    text = consume(text, /(\d+):([0-5]\d)\b/g, (m) => {
        addDuration(Number(m[1]) + Number(m[2]) / 60);
    });
    text = consume(text, new RegExp(`${NUM}\\s*(?:hours?|hrs?|h)\\b`, "g"), (m) => {
        addDuration(Number(m[1]) * 60);
    });
    text = consume(text, new RegExp(`${NUM}\\s*(minutes?|mins?|m)\\b`, "g"), (m) => {
        const value = Number(m[1]);
        // A bare "m" after a big number is metres: "500m row", not 500 minutes.
        if (m[2] === "m" && value >= 100) {
            addDistance(value / 1000);
            return;
        }
        addDuration(value);
    });
    text = consume(text, new RegExp(`${NUM}\\s*(?:seconds?|secs?|s)\\b`, "g"), (m) => {
        addDuration(Number(m[1]) / 60);
    });
    text = consume(text, new RegExp(`${NUM}\\s*(?:km|kms|kilometers?|kilometres?|k)\\b`, "g"), (m) => {
        addDistance(Number(m[1]));
    });
    text = consume(text, new RegExp(`${NUM}\\s*(?:mi|miles?)\\b`, "g"), (m) => {
        addDistance(Number(m[1]) * MILE_TO_KM);
    });
    text = consume(text, new RegExp(`${NUM}\\s*(?:meters?|metres?)\\b`, "g"), (m) => {
        addDistance(Number(m[1]) / 1000);
    });

    // --- Sets x reps x weight: "3x10x60" ------------------------------
    text = consume(
        text,
        new RegExp(`\\b(\\d+)\\s*x\\s*(\\d+)\\s*x\\s*${NUM}\\s*${WEIGHT_UNIT}?`, "g"),
        (m) => {
            const sets = Number(m[1]);
            const reps = Number(m[2]);
            const weight = toKg(Number(m[3]), m[4]);
            if (sets < 1 || sets > MAX_SETS || !isValidReps(reps) || !isValidWeight(weight)) {
                return false;
            }
            nxm = { sets, reps };
            globalWeight = weight;
        }
    );

    // --- "a x b", with or without a unit on either side ---------------
    const bareNxm: Array<{ left: number; right: number }> = [];
    // "3x10 2x20kg" is two 20 kg dumbbells, not two reps: a "2 x <weight>"
    // beside another "a x b" names the weight in each hand.
    const xCount = (text.match(/\d\s*x\s*\d/g) ?? []).length;
    text = consume(
        text,
        new RegExp(`${NUM}\\s*${WEIGHT_UNIT}?\\s*x\\s*${NUM}\\s*${WEIGHT_UNIT}?`, "g"),
        (m) => {
            const left = Number(m[1]);
            const right = Number(m[3]);
            if (m[2]) {
                // "60kg x 12": weight then reps.
                const weight = toKg(left, m[2]);
                if (!isValidReps(right) || !isValidWeight(weight)) return false;
                pairs.push({ reps: right, weightKg: weight });
                return;
            }
            if (m[4]) {
                const weight = toKg(right, m[4]);
                if (left === 2 && xCount >= 2 && isValidWeight(weight)) {
                    weightList.push(weight);
                    return;
                }
                // "12 x 60kg": reps then weight.
                if (!isValidReps(left) || !isValidWeight(weight)) return false;
                pairs.push({ reps: left, weightKg: weight });
                return;
            }
            bareNxm.push({ left, right });
        }
    );

    // One bare "a x b" with a small left side is sets x reps ("3x10");
    // anything else is a run of weight x reps sets ("100x5 100x5 90x6").
    if (bareNxm.length === 1 && bareNxm[0]!.left <= MAX_SETS_IN_NXM && isValidReps(bareNxm[0]!.right)) {
        nxm = { sets: bareNxm[0]!.left, reps: bareNxm[0]!.right };
    } else {
        for (const { left, right } of bareNxm) {
            if (isValidReps(right) && isValidWeight(left)) {
                pairs.push({ reps: right, weightKg: left });
            }
        }
    }

    // --- A weight per set, with units ---------------------------------
    // "60kg 12, 65kg 10" (weight first) or "12 reps 20kg, 10 reps 22kg"
    // (reps first). Which one is decided by whether the first number on the
    // line carries a unit, since both read the same in the middle.
    const unitCount = (text.match(new RegExp(`\\d\\s*${WEIGHT_UNIT}\\b`, "g")) ?? []).length;
    if (unitCount >= 2) {
        const firstNumberHasUnit = new RegExp(`^[^\\d]*${NUM}\\s*${WEIGHT_UNIT}\\b`).test(text);
        text = firstNumberHasUnit
            ? consume(
                text,
                new RegExp(`${NUM}\\s*${WEIGHT_UNIT}\\b\\s*(?:for\\s+|x\\s*)?(\\d+)\\b${NOT_WEIGHT_OR_SETS}`, "g"),
                (m) => {
                    const weight = toKg(Number(m[1]), m[2]);
                    const reps = Number(m[3]);
                    if (!isValidReps(reps) || !isValidWeight(weight)) return false;
                    pairs.push({ reps, weightKg: weight });
                }
            )
            : consume(
                text,
                new RegExp(`\\b(\\d+)\\s*(?:reps?\\s*)?(?:@\\s*|at\\s+|with\\s+|x\\s*)?${NUM}\\s*${WEIGHT_UNIT}\\b`, "g"),
                (m) => {
                    const reps = Number(m[1]);
                    const weight = toKg(Number(m[2]), m[3]);
                    if (!isValidReps(reps) || !isValidWeight(weight)) return false;
                    pairs.push({ reps, weightKg: weight });
                }
            );
    }

    // --- A weight per set, without units: "12 @ 20, 10 @ 22" ---------
    const atPairPattern = new RegExp(`\\b(\\d+)\\s*(?:reps?\\s*)?@\\s*${NUM}`, "g");
    if ((text.match(atPairPattern) ?? []).length >= 2) {
        text = consume(text, atPairPattern, (m) => {
            const reps = Number(m[1]);
            const weight = Number(m[2]);
            if (!isValidReps(reps) || !isValidWeight(weight)) return false;
            pairs.push({ reps, weightKg: weight });
        });
    }

    // --- The weight, said with a word: "weight 60", "with 20", "wt 60" -
    text = consume(
        text,
        new RegExp(`\\b(?:weight|wt|w|with|using)\\s*:?\\s*${NUM}\\s*${WEIGHT_UNIT}?\\b(?!\\s*(?:reps?|sets?|rounds?)\\b)`, "g"),
        (m) => {
            const weight = toKg(Number(m[1]), m[2]);
            if (!isValidWeight(weight)) return false;
            weightList.push(weight);
        }
    );
    text = consume(text, /\b(?:weight|wt)\b/g, () => undefined);

    // --- Weights with a unit: "@ 60kg", "135 lbs" ---------------------
    text = consume(text, new RegExp(`(?:@\\s*|\\bat\\s+)?${NUM}\\s*${WEIGHT_UNIT}\\b`, "g"), (m) => {
        const weight = toKg(Number(m[1]), m[2]);
        if (!isValidWeight(weight)) return false;
        weightList.push(weight);
    });
    text = consume(text, new RegExp(`(?:@\\s*|\\bat\\s+)${NUM}`, "g"), (m) => {
        const weight = Number(m[1]);
        if (!isValidWeight(weight)) return false;
        weightList.push(weight);
    });
    text = consume(text, /\b(?:bw|bodyweight|body weight)\b/g, () => {
        bodyweight = true;
    });

    // --- Set count: "3 sets", "4 rounds" ------------------------------
    text = consume(text, /\b(\d+)\s*(?:sets?|rounds?)\b/g, (m) => {
        const sets = Number(m[1]);
        if (sets < 1 || sets > MAX_SETS) return false;
        setCount = sets;
    });

    // --- Whatever numbers are left are reps, in typed order ----------
    // "45 degree leg press" keeps its 45: a number naming the exercise is not
    // a rep count. A number with "reps" after it is a rep count for certain.
    const leftovers: Array<{ value: number; labelled: boolean }> = [];
    text = consume(
        text,
        new RegExp(`\\b${NUM}\\b(?!\\s*(?:degrees?|deg|°))(\\s*reps?\\b)?`, "g"),
        (m) => {
            leftovers.push({ value: Number(m[1]), labelled: Boolean(m[2]) });
        }
    );

    const decided = nxm !== null || pairs.length > 0;
    if (!decided && weightList.length === 0 && leftovers.length >= 2) {
        const bareWeightIndex = findBareWeight(leftovers, setCount);
        if (bareWeightIndex !== null) {
            weightList.push(leftovers[bareWeightIndex]!.value);
            leftovers.splice(bareWeightIndex, 1);
        }
    }

    let reps: number[] = [];
    for (const { value } of leftovers) {
        if (isValidReps(value) && !decided) {
            reps.push(value);
        } else if (weightList.length === 0 && isValidWeight(value)) {
            // "bench 3x10 60": the reps are already known, so a lone extra
            // number is the weight. A decimal is never a rep count either.
            weightList.push(value);
        }
    }

    // --- Build the sets ----------------------------------------------
    let sets: QuickLogSet[];
    if (pairs.length > 0) {
        sets = pairs;
    } else if (nxm) {
        const { sets: count, reps: perSet } = nxm;
        sets = Array.from({ length: count }, (): QuickLogSet => ({ reps: perSet, weightKg: null }));
    } else if (reps.length > 0) {
        // "3 sets 12 10" pads with the last value; more reps than the stated
        // set count means the count was a slip, so the reps win.
        if (setCount !== null && reps.length === 1) {
            reps = Array.from({ length: setCount }, () => reps[0]!);
        } else if (setCount !== null && setCount > reps.length) {
            const last = reps[reps.length - 1]!;
            reps = [...reps, ...Array.from({ length: setCount - reps.length }, () => last)];
        }
        sets = reps.map((value) => ({ reps: value, weightKg: null }));
    } else if (setCount !== null) {
        sets = Array.from({ length: setCount }, () => ({ reps: null, weightKg: null }));
    } else {
        sets = [];
    }

    sets = sets.slice(0, MAX_SETS);
    // One weight covers every set; several are taken in order, the last one
    // carrying on ("3x10 60kg 65kg" -> 60, 65, 65). The "3x10x60" form set
    // its weight directly and wins over a stray number elsewhere.
    const weights = bodyweight
        ? [0]
        : globalWeight !== null
            ? [globalWeight]
            : weightList;
    if (weights.length > 0) {
        sets = sets.map((set, index) =>
            set.weightKg === null
                ? { ...set, weightKg: weights[Math.min(index, weights.length - 1)]! }
                : set
        );
    }

    const exerciseText = text
        .replace(/[^a-z0-9°\s'-]/g, " ")
        .split(/\s+/)
        .filter((word) => word && !FILLER_WORDS.has(word) && !/^-+$/.test(word))
        .join(" ")
        .trim();

    return {
        raw,
        exerciseText,
        sets,
        distanceKm: distanceKm === null ? null : Math.round(distanceKm * 100) / 100,
        durationMinutes: durationMinutes === null ? null : Math.round(durationMinutes * 10) / 10,
    };
}

/**
 * One entry per exercise. New lines and ";" separate exercises; commas do not,
 * because "12,10,8" is one exercise's reps.
 */
export function parseQuickLog(input: string): QuickLogEntry[] {
    return input
        .split(/[\n;]+/)
        .map(parseQuickLogLine)
        .filter((entry): entry is QuickLogEntry => entry !== null);
}
