/**
 * Pure geometry and scoring for the Exercise/Diet detail radars.
 *
 * Deliberately import-free, like the other directly-tested modules in this
 * repo: the edge cases that break a radar (zero everywhere, a single populated
 * axis, values far past their limit) are all arithmetic, and they are much
 * cheaper to catch here than on a device. The macro target shares are passed in
 * rather than imported so this file stays loadable by the node test runner.
 */

/** Label -> target share of daily calories, for payloads that omit `scoring`
 *  or `target`. Callers pass `GLOBAL_MACRO_TARGET_SHARES`; tests pass their own. */
export type MacroTargetShares = Readonly<Record<string, number>>;

export type ProfileMetric = {
    label: string;
    value: number;
    scoring?: "target" | "minimum" | "maximum" | "distribution";
    target?: number;
    /**
     * Where a workout target came from. Only "planned" is a number the user
     * actually wrote down; the other two are labelled "est." so they are never
     * read as their own plan.
     *
     * - `planned`   — the split names this muscle's share directly.
     * - `estimated` — inherited from the parent group's unattributed share.
     * - `reference` — the split allocates this muscle nothing, so it falls back
     *                 to an evenly balanced share of a full program.
     */
    targetSource?: "planned" | "estimated" | "reference";
};

export type DetailVisualization = "nutrition-radar" | "workout-radar";

export const MAXIMUM_NUTRIENT_LABELS = new Set<string>([
    "Sugar",
    "Sat Fat",
    "Trans Fat",
    "Cholesterol",
    "Sodium",
]);

export const clampPercent = (value: number) => Math.max(0, Math.min(100, value));

/** The canvas is square and has to fit the card's content box. This was once a
 *  hardcoded 300, which overflowed and clipped on 320dp screens. The cap is
 *  what a phone wider than 340dp is allowed to use — it stops a tablet from
 *  blowing the web up to the width of the card. */
export const BASE_CHART_SIZE = 340;
export const MIN_CHART_SIZE = 240;

/**
 * Web and label radii, in canvas units at `BASE_CHART_SIZE`.
 *
 * Rendered radius is `radius * (size / BASE_CHART_SIZE)`, so these are ratios
 * in disguise: raising `BASE_CHART_SIZE` alone only lets a wide screen use more
 * of its width, it does not make the web any larger a share of the canvas.
 * Both have to move to grow the graph.
 *
 * The gap between the two is the room label text has before it hits the edge —
 * `getChartLabelPlacement` clamps rather than letting a word run off, so
 * closing that gap costs legibility rather than pixels. The expanded view keeps
 * a wider gap because it plots fourteen labels instead of six.
 */
export const RADAR_RADIUS = {
    collapsed: 112,
    expanded: 100,
} as const;

export const RADAR_LABEL_RADIUS = {
    collapsed: 134,
    expanded: 124,
} as const;

export const RADAR_RING_RATIOS = [0.25, 0.5, 0.75, 1] as const;

/** Where "100% of goal" sits on the workout web. The band outside it is
 *  reserved for overshoot, so being over target has visible magnitude. */
export const WORKOUT_TARGET_RING_RATIO = 0.68;
/** Overshoot saturates the outer ring at this multiple of target. */
export const WORKOUT_OVERSHOOT_CEILING = 1.5;

/** The same idea on the nutrition web: the dashed ring is 100% of the goal or
 *  limit, and only "maximum" nutrients can push into the band beyond it. */
export const NUTRITION_GOAL_RING_RATIO = 0.75;
/** Percent of limit at which the overflow band is full. */
export const NUTRITION_OVERFLOW_CEILING = 200;

export function getChartSize(availableWidth: number) {
    if (!Number.isFinite(availableWidth) || availableWidth <= 0) {
        return BASE_CHART_SIZE;
    }

    return Math.min(Math.max(availableWidth, MIN_CHART_SIZE), BASE_CHART_SIZE);
}

export function getMetricScoring(
    metric: ProfileMetric,
    macroShares: MacroTargetShares = {}
): NonNullable<ProfileMetric["scoring"]> {
    if (metric.scoring) {
        return metric.scoring;
    }

    if (macroShares[metric.label] !== undefined) {
        return "target";
    }

    if (MAXIMUM_NUTRIENT_LABELS.has(metric.label)) {
        return "maximum";
    }

    return "minimum";
}

export function getMetricTarget(
    metric: ProfileMetric,
    macroShares: MacroTargetShares = {}
) {
    return Math.max(
        metric.target
            ?? macroShares[metric.label]
            ?? 100,
        1
    );
}

/**
 * A "maximum" nutrient (sugar, sodium, sat fat) at or past its limit. These are
 * the axes where a fuller web is *worse*, so they are flagged rather than
 * blending in with the goal axes, where fuller is better.
 */
export function isOverNutritionLimit(
    metric: ProfileMetric,
    macroShares: MacroTargetShares = {}
) {
    return getMetricScoring(metric, macroShares) === "maximum"
        && metric.value >= getMetricTarget(metric, macroShares);
}

/**
 * Position on the metric's own scale, as a percentage of its goal or limit.
 *
 * Deliberately uncapped for "maximum" nutrients: the overflow band needs to
 * know how far past the limit the value sits. Macros ("target") are a share of
 * total calories and cannot meaningfully exceed their goal, so they score by
 * closeness in either direction and stay capped; a "minimum" nutrient caps too,
 * because exceeding a fiber goal is simply "met", not a warning.
 */
export function getNutritionBalanceScore(
    metric: ProfileMetric,
    macroShares: MacroTargetShares = {}
) {
    const value = Math.max(metric.value, 0);
    const target = getMetricTarget(metric, macroShares);

    switch (getMetricScoring(metric, macroShares)) {
        case "target":
            return clampPercent(100 - (Math.abs(value - target) / target) * 100);
        case "maximum":
            return (value / target) * 100;
        case "minimum":
            return clampPercent((value / target) * 100);
        default:
            return clampPercent(value);
    }
}

/**
 * Score to radius, as a fraction of the outer ring.
 *
 * The square root is a *perceptual* correction, not an exact area identity: a
 * reader judges a radar vertex by the wedge it spans, and wedge area grows with
 * the square of the radius, so a linear radius makes small values look far
 * smaller than they are. Taking the root makes that perceived wedge grow in
 * step with the value. (The polygon's true area still depends on neighbouring
 * axes, so no single-axis area claim holds exactly.)
 *
 * The cost is that radius is no longer linear in value — you cannot read
 * "twice as far out means twice as much" off the web. That is what the
 * tap-to-inspect readout and the tile grid are for.
 *
 * There is no minimum radius: a floor made a 1% metric render at the same
 * distance as a mid-range one. The point markers keep small values visible.
 */
export function getRadarVisualRatio(score: number) {
    const normalized = clampPercent(score) / 100;
    return normalized <= 0 ? 0 : Math.sqrt(normalized);
}

/**
 * Nutrition mapping. 0–100% of goal eases across to the dashed goal ring;
 * anything beyond runs into the outer band and saturates there, so 101% and
 * 300% are distinguishable on the web instead of both pinning to the edge.
 */
export function getNutritionVisualRatio(score: number) {
    if (!Number.isFinite(score) || score <= 0) {
        return 0;
    }

    if (score <= 100) {
        return NUTRITION_GOAL_RING_RATIO * Math.sqrt(score / 100);
    }

    const overflow = Math.min(
        (score - 100) / (NUTRITION_OVERFLOW_CEILING - 100),
        1
    );

    return Math.min(
        NUTRITION_GOAL_RING_RATIO + (1 - NUTRITION_GOAL_RING_RATIO) * overflow,
        1
    );
}

/**
 * The goal, phrased in the same unit the tile's value is in.
 *
 * Macros are a share of total calories, so the goal is another share and worth
 * printing outright. "minimum" and "maximum" values are *already* a percentage
 * of their own goal or limit, which makes "goal 100%" vacuous — the useful
 * statement there is the gap, so those report how far short, how much headroom
 * is left, or how far past the limit the intake sits.
 *
 * A zero on those two is reported as "not logged" rather than "100% short" or
 * "100% headroom". Most logged foods carry no micronutrient data at all, and
 * the diary cannot tell an absent value from a genuine zero — so claiming the
 * user is 100% short of their iron goal states something we do not know. Macros
 * are exempt: they are derived from calories, which every meal has.
 */
export function getMetricGoalLabel(
    metric: ProfileMetric,
    macroShares: MacroTargetShares = {}
): string | null {
    const target = getMetricTarget(metric, macroShares);
    const value = Math.max(metric.value, 0);

    switch (getMetricScoring(metric, macroShares)) {
        case "target":
            return `goal ${Math.round(target)}%`;
        case "minimum":
            if (value <= 0) return "not logged";
            return value >= target
                ? "goal met"
                : `${Math.round(target - value)}% short`;
        case "maximum":
            if (value <= 0) return "not logged";
            return value > target
                ? `${Math.round(value - target)}% over limit`
                : `${Math.round(target - value)}% headroom`;
        default:
            return null;
    }
}

/**
 * The share of each parent group's planned work that no sub-muscle claimed,
 * spread evenly across that parent's canonical children.
 *
 * A split written against top-level groups — or one whose catalog entries only
 * carry a parent muscle group — says how much work "Back" gets but not how it
 * divides, which left every sub-muscle with a goal of zero. Even is the neutral
 * reading of "some Back work, unspecified"; the caller marks what comes out of
 * here as an estimate so it never reads as a share the plan actually named.
 *
 * Work the catalog *did* attribute to a named sub-muscle is subtracted first,
 * so a plan that names Lats directly is not double-counted — only the leftover
 * spreads, and it spreads over Lats too, since that leftover could be any part
 * of the group.
 *
 * The taxonomy is passed in rather than imported, like the macro shares above,
 * so this file stays loadable by the node test runner.
 */
export function getEstimatedChildWeights(
    parentCounts: Map<string, number>,
    childCounts: Map<string, number>,
    parentByChild: Map<string, string>,
    childrenByParent: Readonly<Record<string, string[]>>
) {
    const estimated = new Map<string, number>();

    Object.entries(childrenByParent).forEach(([parentLabel, children]) => {
        if (!children.length) {
            return;
        }

        let attributed = 0;
        childCounts.forEach((weight, childLabel) => {
            if (parentByChild.get(childLabel) === parentLabel) {
                attributed += weight;
            }
        });

        const remainder = (parentCounts.get(parentLabel) ?? 0) - attributed;
        if (remainder <= 0) {
            return;
        }

        children.forEach((childLabel) => {
            estimated.set(childLabel, remainder / children.length);
        });
    });

    return estimated;
}

/**
 * The share a muscle would get in an evenly balanced program: each parent group
 * takes an equal slice of the week, divided equally among its own heads.
 *
 * This is the fallback for a muscle the split allocates nothing — not a
 * remainder to divide, but a plain "nothing here". Those are the muscles most
 * worth a number: a plan whose back work is all lats says nothing about traps,
 * and "no goal at all" reads as if traps did not matter. It is a reference, not
 * a reading of the user's plan, so the caller tags it `reference` and the tile
 * says the plan does not name it.
 *
 * Groups are weighted evenly rather than by size or typical volume: any other
 * weighting would be a training opinion invented here, and the number is only
 * meant to be a sane default to measure neglect against.
 */
export function getBalancedChildShare(
    childLabel: string,
    parentByChild: Readonly<Record<string, string>>,
    childrenByParent: Readonly<Record<string, string[]>>
) {
    const parentCount = Object.keys(childrenByParent).length;
    const parent = parentByChild[childLabel];
    const siblings = parent ? childrenByParent[parent] : undefined;

    if (!parentCount || !siblings?.length) {
        return 0;
    }

    return Math.round(100 / parentCount / siblings.length);
}

export function getWorkoutMetricTarget(metric: ProfileMetric) {
    return typeof metric.target === "number" && Number.isFinite(metric.target)
        ? clampPercent(metric.target)
        : null;
}

/**
 * The number this muscle is being judged against, and how far off it is.
 *
 * Numbers only. The verdicts this used to carry — "skipped", "not trained",
 * "on plan", "not in plan" — restated what the tile already shows: the focus
 * percentage is right above, and the bar draws the gap. A tile with a goal and
 * no gap text is on plan; one reading 0% was not trained. Saying it in words
 * as well only crowded the tile.
 *
 * "est." stays, because it is the one thing not visible anywhere else: the
 * target was inferred rather than named by the split. A target of zero means
 * the plan says nothing about this muscle, which is not a goal of zero to be
 * measured against, so nothing is printed at all.
 */
export function getWorkoutGoalLabel(metric: ProfileMetric): string | null {
    const target = getWorkoutMetricTarget(metric);
    const value = clampPercent(metric.value);

    if (target === null || target <= 0) {
        return null;
    }

    const goal = `${metric.targetSource === "planned" || metric.targetSource == null
        ? "goal"
        : "est. goal"} ${Math.round(target)}%`;
    const difference = Math.round(value - target);

    if (value <= 0 || difference === 0) {
        return goal;
    }

    return difference > 0
        ? `${goal} · ${difference}% over`
        : `${goal} · ${Math.abs(difference)}% under`;
}

/**
 * Workout mapping. With a planned target the axis is normalized to it, so the
 * dashed ring means "on plan" on every spoke; without one the axis is relative
 * to the busiest muscle in the period.
 */
export function getWorkoutRadarVisualRatio(
    value: number,
    target: number | null,
    highestValue: number
) {
    const safeValue = clampPercent(value);
    if (target === null) {
        return highestValue > 0
            ? getRadarVisualRatio((safeValue / highestValue) * 100)
            : 0;
    }

    if (target <= 0) {
        return safeValue > 0 ? 1 : 0;
    }

    const relativeToTarget = safeValue / target;
    if (relativeToTarget <= 1) {
        return WORKOUT_TARGET_RING_RATIO * Math.sqrt(relativeToTarget);
    }

    const overTargetProgress = Math.min(
        (relativeToTarget - 1) / (WORKOUT_OVERSHOOT_CEILING - 1),
        1
    );

    return Math.min(
        WORKOUT_TARGET_RING_RATIO
            + (1 - WORKOUT_TARGET_RING_RATIO) * overTargetProgress,
        1
    );
}

/**
 * Where the goal marker sits on a tile's bar, leaving the band beyond it for
 * overshoot — the same arrangement as the webs' dashed rings, so "past the
 * marker" means the same thing everywhere on the card.
 */
export const METRIC_BAR_GOAL_RATIO = 0.7;

export type MetricBar = {
    /** Fill width, 0–1 of the track. */
    fill: number;
    /** Marker position, 0–1 of the track, or null when there is no goal to
     *  mark and the bar is only showing relative size. */
    goal: number | null;
    isOver: boolean;
};

/**
 * Fill for a bar reading "percent of this metric's own goal".
 *
 * Deliberately *linear*, unlike the radar's square-rooted radius: a radar
 * vertex is judged by the wedge it spans, but a bar is judged by its length,
 * and length is the one encoding a reader can compare directly. That is the
 * whole reason for the bar — the web cannot be read as "twice as far means
 * twice as much", and this can.
 *
 * Past the goal the fill keeps moving into the outer band and saturates at
 * `overshootCeiling` percent, so 101% and 300% are distinguishable instead of
 * both pinning to the end of the track.
 */
export function getMetricBarFill(
    percentOfGoal: number,
    overshootCeiling: number
) {
    if (!Number.isFinite(percentOfGoal) || percentOfGoal <= 0) {
        return 0;
    }

    if (percentOfGoal <= 100) {
        return METRIC_BAR_GOAL_RATIO * (percentOfGoal / 100);
    }

    const headroom = Math.max(overshootCeiling - 100, 1);
    const overshoot = Math.min((percentOfGoal - 100) / headroom, 1);

    return Math.min(
        METRIC_BAR_GOAL_RATIO + (1 - METRIC_BAR_GOAL_RATIO) * overshoot,
        1
    );
}

/**
 * The muscle tile's bar: recorded focus against its planned share.
 *
 * With no planned share there is nothing to mark, so the bar falls back to the
 * muscle's size relative to the busiest one in the period — the same fallback
 * the web uses, which keeps the two readings of an unplanned muscle consistent.
 */
export function getWorkoutMetricBar(
    metric: ProfileMetric,
    highestValue: number
): MetricBar {
    const value = clampPercent(metric.value);
    const target = getWorkoutMetricTarget(metric);

    if (target === null || target <= 0) {
        return {
            fill: highestValue > 0 ? Math.min(value / highestValue, 1) : 0,
            goal: null,
            isOver: false,
        };
    }

    return {
        fill: getMetricBarFill((value / target) * 100, WORKOUT_OVERSHOOT_CEILING * 100),
        goal: METRIC_BAR_GOAL_RATIO,
        isOver: value > target,
    };
}

/** The nutrient tile's bar: intake against that nutrient's own goal or limit. */
export function getNutritionMetricBar(
    metric: ProfileMetric,
    macroShares: MacroTargetShares = {}
): MetricBar {
    const score = getNutritionBalanceScore(metric, macroShares);

    return {
        fill: getMetricBarFill(score, NUTRITION_OVERFLOW_CEILING),
        goal: METRIC_BAR_GOAL_RATIO,
        isOver: isOverNutritionLimit(metric, macroShares),
    };
}

export function getMetricValueContext(
    metric: ProfileMetric,
    visualization: DetailVisualization,
    macroShares: MacroTargetShares = {}
) {
    if (visualization === "workout-radar") {
        return "focus";
    }

    switch (getMetricScoring(metric, macroShares)) {
        case "target":
            return "intake";
        case "maximum":
            return "of limit";
        case "minimum":
            return "of goal";
        default:
            return "recorded";
    }
}

export function getChartPoint(
    index: number,
    total: number,
    radius: number,
    center: number
) {
    const angle = -2 * Math.PI / 3 + (index * 2 * Math.PI) / Math.max(total, 1);

    return {
        x: center + radius * Math.cos(angle),
        y: center + radius * Math.sin(angle),
    };
}

export function getChartLabelText(label: string) {
    if (label.trim().toLowerCase() === "cholesterol") {
        return "Chol.";
    }

    return label;
}

export function getChartLabelPlacement(
    index: number,
    total: number,
    radius: number,
    center: number,
    size: number,
    text: string,
    fontSize: number
) {
    const point = getChartPoint(index, total, radius, center);
    const dx = point.x - center;
    const dy = point.y - center;
    const dist = Math.max(Math.hypot(dx, dy), 0.0001);
    const cosDir = dx / dist;
    const sinDir = dy / dist;

    // Anchor follows each spoke's direction so labels sit at the end of their own
    // axis line; a deadzone keeps the near-vertical (top/bottom) labels centered.
    const horizontalDeadzone = 0.3;
    let textAnchor: "start" | "middle" | "end" = "middle";
    if (cosDir > horizontalDeadzone) {
        textAnchor = "start";
    } else if (cosDir < -horizontalDeadzone) {
        textAnchor = "end";
    }

    // Keep each word on-canvas without snapping to a fixed column: a label only
    // shifts inward when it would actually clip, and only by the amount needed.
    // A label wider than the canvas is pinned to the padding rather than pushed
    // off the opposite edge, so an over-long muscle name still starts on-screen.
    const pad = 6;
    const approxWidth = Math.min(text.length * fontSize * 0.6, size - pad * 2);
    let x = point.x;
    if (textAnchor === "start") {
        x = Math.max(pad, Math.min(point.x, size - pad - approxWidth));
    } else if (textAnchor === "end") {
        x = Math.min(size - pad, Math.max(point.x, pad + approxWidth));
    } else {
        x = Math.max(pad + approxWidth / 2, Math.min(size - pad - approxWidth / 2, point.x));
    }

    // Nudge vertically along the spoke: top labels lift slightly, bottom labels
    // drop slightly, side labels stay visually centered on the axis end.
    const verticalNudge = 4 + sinDir * 5;
    const y = Math.max(12, Math.min(size - 10, point.y)) + verticalNudge;

    return { x, y, textAnchor };
}
