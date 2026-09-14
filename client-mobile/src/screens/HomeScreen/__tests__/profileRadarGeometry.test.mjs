import assert from "node:assert/strict";
import test from "node:test";

import {
    BASE_CHART_SIZE,
    MIN_CHART_SIZE,
    NUTRITION_GOAL_RING_RATIO,
    WORKOUT_TARGET_RING_RATIO,
    getChartLabelPlacement,
    getChartPoint,
    getChartSize,
    getNutritionBalanceScore,
    getMetricGoalLabel,
    getNutritionVisualRatio,
    getRadarVisualRatio,
    getWorkoutGoalLabel,
    getWorkoutRadarVisualRatio,
    RADAR_LABEL_RADIUS,
    RADAR_RADIUS,
    getBalancedChildShare,
    getEstimatedChildWeights,
    getNutritionMetricBar,
    getWorkoutMetricBar,
    METRIC_BAR_GOAL_RATIO,
    isOverNutritionLimit,
} from "../profileRadarGeometry.ts";

// Widths the card's content box actually takes: 320dp and 360dp phones, a
// 390dp iPhone, and a tablet. The card is full-bleed with 16pt padding a side
// plus its 1pt borders.
const CONTENT_WIDTHS = [320, 360, 390, 768, 1024].map((screen) => screen - 34);

const LIMIT_METRIC = (value) => ({
    label: "Sodium",
    value,
    scoring: "maximum",
    target: 100,
});

const buildWeb = (metrics, size, isExpanded = false) => {
    const chartSize = getChartSize(size);
    const scale = chartSize / BASE_CHART_SIZE;
    const center = chartSize / 2;
    const radius = (isExpanded ? RADAR_RADIUS.expanded : RADAR_RADIUS.collapsed) * scale;
    const labelRadius = (isExpanded ? RADAR_LABEL_RADIUS.expanded : RADAR_LABEL_RADIUS.collapsed) * scale;
    const fontSize = isExpanded ? 9 : 11;
    const axes = metrics;

    return axes.map((metric, index) => {
        const ratio = getNutritionVisualRatio(getNutritionBalanceScore(metric));
        return {
            metric,
            ratio,
            point: getChartPoint(index, axes.length, radius * ratio, center),
            label: getChartLabelPlacement(
                index,
                axes.length,
                labelRadius,
                center,
                chartSize,
                metric.label,
                fontSize
            ),
            chartSize,
            center,
            radius,
        };
    });
};

test("radius mapping is continuous at zero and monotonic", () => {
    assert.equal(getRadarVisualRatio(0), 0);
    assert.ok(getRadarVisualRatio(1) < 0.11, "a 1% metric must not jump to a mid ring");

    let previous = -1;
    for (let score = 0; score <= 100; score += 1) {
        const ratio = getRadarVisualRatio(score);
        assert.ok(ratio >= previous, `ratio dipped at ${score}`);
        assert.ok(ratio >= 0 && ratio <= 1, `ratio out of range at ${score}`);
        previous = ratio;
    }
});

test("over-limit intake has visible magnitude, not just colour", () => {
    const atLimit = getNutritionVisualRatio(100);
    const justOver = getNutritionVisualRatio(101);
    const wellOver = getNutritionVisualRatio(148);
    const extreme = getNutritionVisualRatio(300);

    assert.equal(atLimit, NUTRITION_GOAL_RING_RATIO);
    assert.ok(justOver > atLimit, "101% must sit outside the goal ring");
    assert.ok(wellOver > justOver, "148% must read further out than 101%");
    assert.ok(extreme > wellOver || extreme === 1, "300% must not read as less than 148%");
    assert.equal(extreme, 1, "the outer ring is the ceiling");
});

test("workout overshoot also has magnitude and stays inside the ring", () => {
    const onTarget = getWorkoutRadarVisualRatio(20, 20, 40);
    assert.ok(Math.abs(onTarget - WORKOUT_TARGET_RING_RATIO) < 1e-9);

    const slightly = getWorkoutRadarVisualRatio(22, 20, 40);
    const far = getWorkoutRadarVisualRatio(30, 20, 40);
    assert.ok(slightly > onTarget && far > slightly);
    assert.ok(far <= 1);
});

test("scoring: minimum caps at met, maximum runs past the limit", () => {
    assert.equal(getNutritionBalanceScore({ label: "Fiber", value: 150, scoring: "minimum", target: 100 }), 100);
    assert.equal(getNutritionBalanceScore(LIMIT_METRIC(148)), 148);
    assert.equal(isOverNutritionLimit(LIMIT_METRIC(100)), true);
    assert.equal(isOverNutritionLimit(LIMIT_METRIC(99)), false);
    assert.equal(isOverNutritionLimit({ label: "Fiber", value: 150, scoring: "minimum", target: 100 }), false);
});

test("every diet tile states its goal, phrased in the value's own unit", () => {
    const goalOf = (metric) => getMetricGoalLabel(metric, { Protein: 30, Carbs: 45, Fats: 25 });

    // Macros are a share of calories, so the goal is another share.
    assert.equal(goalOf({ label: "Protein", value: 28, scoring: "target", target: 30 }), "goal 30%");
    // These values are already a percentage of their own goal, so the gap is
    // the useful number — "goal 100%" would say nothing.
    assert.equal(goalOf({ label: "Vitamin D", value: 8, scoring: "minimum", target: 100 }), "92% short");
    assert.equal(goalOf({ label: "Fiber", value: 120, scoring: "minimum", target: 100 }), "goal met");
    assert.equal(goalOf({ label: "Sodium", value: 148, scoring: "maximum", target: 100 }), "48% over limit");
    assert.equal(goalOf({ label: "Sugar", value: 60, scoring: "maximum", target: 100 }), "40% headroom");
    // Muscle focus has no goal of its own; the workout tiles print their own target.
    assert.equal(goalOf({ label: "Chest", value: 24, scoring: "distribution" }), null);

    // Most logged foods carry no micronutrient data, and a missing value is
    // indistinguishable from a real zero — so a zero must not claim the user is
    // 100% short of a goal, or has 100% of a limit spare.
    assert.equal(goalOf({ label: "Iron", value: 0, scoring: "minimum", target: 100 }), "not logged");
    assert.equal(goalOf({ label: "Sodium", value: 0, scoring: "maximum", target: 100 }), "not logged");
    // Macros come from calories, which every meal has, so zero there is real.
    assert.equal(goalOf({ label: "Protein", value: 0, scoring: "target", target: 30 }), "goal 30%");

    // A payload that omits scoring/target still resolves via the macro shares.
    assert.equal(goalOf({ label: "Carbs", value: 48 }), "goal 45%");
});

const CHILDREN_BY_PARENT = {
    Chest: ["Chest"],
    Back: ["Lats", "Traps", "Lower Back"],
    Legs: ["Quads", "Hamstrings", "Glutes", "Calves"],
    Shoulders: ["Front Delts", "Side Delts"],
    Arms: ["Biceps", "Triceps", "Forearms"],
    Core: ["Abs"],
};

const PARENT_BY_CHILD = Object.fromEntries(
    Object.entries(CHILDREN_BY_PARENT).flatMap(([parent, children]) =>
        children.map((child) => [child, parent])
    )
);

test("a parent group's unclaimed work spreads evenly over its sub-muscles", () => {
    // A split written against top-level groups: 60 units of Back work and 40 of
    // Legs, with nothing said about which head does it.
    const estimated = getEstimatedChildWeights(
        new Map([["Back", 60], ["Legs", 40]]),
        new Map(),
        new Map(),
        CHILDREN_BY_PARENT
    );

    assert.equal(estimated.get("Lats"), 20);
    assert.equal(estimated.get("Traps"), 20);
    assert.equal(estimated.get("Lower Back"), 20);
    assert.equal(estimated.get("Quads"), 10);
    assert.equal(estimated.get("Calves"), 10);
    // A parent with no planned work of its own estimates nothing.
    assert.equal(estimated.has("Biceps"), false);
    assert.equal(estimated.has("Abs"), false);
});

test("work the catalog already attributed is not estimated twice", () => {
    // 60 units of Back, 24 of which the catalog pinned to Lats. Only the
    // leftover 36 spreads — and it spreads over Lats too, since "some Back
    // work, unspecified" could be any head of the group.
    const estimated = getEstimatedChildWeights(
        new Map([["Back", 60]]),
        new Map([["Lats", 24]]),
        new Map([["Lats", "Back"]]),
        CHILDREN_BY_PARENT
    );

    assert.equal(estimated.get("Lats"), 12);
    assert.equal(estimated.get("Traps"), 12);
    assert.equal(estimated.get("Lower Back"), 12);

    // The parent's share is fully accounted for: nothing is invented, and
    // nothing planned goes missing.
    const total = 24 + [...estimated.values()].reduce((sum, weight) => sum + weight, 0);
    assert.equal(total, 60);
});

test("a fully attributed parent estimates nothing at all", () => {
    // Every unit of Back work already names a sub-muscle, so there is no
    // remainder to guess at and no tile should claim an estimate.
    const estimated = getEstimatedChildWeights(
        new Map([["Back", 60]]),
        new Map([["Lats", 40], ["Traps", 20]]),
        new Map([["Lats", "Back"], ["Traps", "Back"]]),
        CHILDREN_BY_PARENT
    );

    assert.equal(estimated.size, 0);

    // A sub-muscle the catalog names outside the canonical list still consumes
    // its parent's share, so it cannot leave a phantom remainder behind.
    const withDynamicChild = getEstimatedChildWeights(
        new Map([["Shoulders", 30]]),
        new Map([["Rear Delts", 30]]),
        new Map([["Rear Delts", "Shoulders"]]),
        CHILDREN_BY_PARENT
    );

    assert.equal(withDynamicChild.size, 0);
});

test("a muscle the split ignores still gets a balanced reference share", () => {
    const shareOf = (label) =>
        getBalancedChildShare(label, PARENT_BY_CHILD, CHILDREN_BY_PARENT);

    // Six groups, so each takes a sixth of the week; that sixth then divides
    // evenly among the group's own heads. These are exactly the muscles a split
    // written around lats, quads and biceps leaves with no share of their own.
    assert.equal(shareOf("Traps"), 6);
    assert.equal(shareOf("Lower Back"), 6);
    assert.equal(shareOf("Forearms"), 6);
    assert.equal(shareOf("Calves"), 4);
    // A group with one head keeps the whole sixth.
    assert.equal(shareOf("Abs"), 17);
    assert.equal(shareOf("Chest"), 17);

    // A label outside the taxonomy has no group to take a share of.
    assert.equal(shareOf("Serratus"), 0);
    assert.equal(getBalancedChildShare("Traps", PARENT_BY_CHILD, {}), 0);
});

test("the goal line is numbers only — no verdict the tile already shows", () => {
    // "skipped", "not trained", "on plan" and "not in plan" all restated what
    // the focus percentage and the bar right above them already say.
    assert.equal(getWorkoutGoalLabel({ label: "Lats", value: 0, target: 10 }), "goal 10%");
    assert.equal(getWorkoutGoalLabel({ label: "Back", value: 20, target: 20 }), "goal 20%");
    assert.equal(getWorkoutGoalLabel({ label: "Chest", value: 24, target: 20 }), "goal 20% · 4% over");
    assert.equal(getWorkoutGoalLabel({ label: "Legs", value: 9, target: 20 }), "goal 20% · 11% under");

    // "est." stays: that the target was inferred rather than written down is
    // the one thing not visible anywhere else on the tile.
    assert.equal(
        getWorkoutGoalLabel({ label: "Traps", value: 0, target: 10, targetSource: "estimated" }),
        "est. goal 10%"
    );
    assert.equal(
        getWorkoutGoalLabel({ label: "Calves", value: 0, target: 4, targetSource: "reference" }),
        "est. goal 4%"
    );
    assert.equal(
        getWorkoutGoalLabel({ label: "Quads", value: 14, target: 10, targetSource: "estimated" }),
        "est. goal 10% · 4% over"
    );
});

test("no target means no goal line at all, rather than a goal of zero", () => {
    // A target of zero is "the plan says nothing about this muscle", which is
    // not a number to be measured against — printing it read as a real goal.
    assert.equal(getWorkoutGoalLabel({ label: "Traps", value: 0, target: 0 }), null);
    assert.equal(getWorkoutGoalLabel({ label: "Front Delts", value: 6, target: 0 }), null);
    assert.equal(getWorkoutGoalLabel({ label: "Abs", value: 12 }), null);
    assert.equal(getWorkoutGoalLabel({ label: "Traps", value: 0 }), null);
    assert.equal(
        getWorkoutGoalLabel({ label: "Abs", value: 0, target: 0, targetSource: "estimated" }),
        null
    );
});

test("the tile bar is linear in value, unlike the web it sits under", () => {
    // The whole point of the bar: the radar's radius is square-rooted, so it
    // cannot be read as "twice as long means twice as much". This can.
    const quarter = getWorkoutMetricBar({ label: "Chest", value: 5, target: 20 }, 40);
    const half = getWorkoutMetricBar({ label: "Chest", value: 10, target: 20 }, 40);
    const onPlan = getWorkoutMetricBar({ label: "Chest", value: 20, target: 20 }, 40);

    assert.ok(Math.abs(half.fill - quarter.fill * 2) < 1e-9, "half must be twice the quarter");
    assert.ok(Math.abs(onPlan.fill - METRIC_BAR_GOAL_RATIO) < 1e-9, "on plan lands on the marker");
    assert.equal(onPlan.goal, METRIC_BAR_GOAL_RATIO);
    assert.equal(onPlan.isOver, false);
});

test("overshoot runs past the marker with magnitude, and stops at the end", () => {
    const bar = (value) => getWorkoutMetricBar({ label: "Chest", value, target: 20 }, 40);

    const justOver = bar(21);
    const wellOver = bar(26);
    const extreme = bar(100);

    assert.ok(justOver.fill > METRIC_BAR_GOAL_RATIO, "over target must clear the marker");
    assert.ok(wellOver.fill > justOver.fill, "further over must read further along");
    assert.equal(extreme.fill, 1, "the end of the track is the ceiling");
    assert.equal(justOver.isOver, true);

    // Every bar stays inside its track, whatever the inputs.
    for (const value of [0, 1, 19, 20, 21, 50, 100]) {
        const { fill } = bar(value);
        assert.ok(fill >= 0 && fill <= 1, `fill out of range at ${value}`);
    }
});

test("a muscle with no planned share is sized against the busiest one", () => {
    // Nothing to mark, so the bar shows relative size rather than implying a
    // goal the split never set — the same fallback the web uses.
    const busiest = getWorkoutMetricBar({ label: "Chest", value: 40 }, 40);
    const quiet = getWorkoutMetricBar({ label: "Calves", value: 10 }, 40);

    assert.equal(busiest.goal, null);
    assert.equal(busiest.fill, 1);
    assert.equal(quiet.fill, 0.25);
    assert.equal(quiet.isOver, false);

    // A period with nothing recorded has no busiest muscle to divide by.
    assert.equal(getWorkoutMetricBar({ label: "Abs", value: 0 }, 0).fill, 0);
    // A target of zero is "not in the plan", not a goal of zero to overshoot.
    assert.equal(getWorkoutMetricBar({ label: "Abs", value: 7, target: 0 }, 40).goal, null);
});

test("nutrient bars read against each nutrient's own goal or limit", () => {
    const shares = { Protein: 30, Carbs: 45, Fats: 25 };

    // A macro is scored by closeness to its share, so on-target fills to the
    // marker and cannot overshoot it.
    const onTarget = getNutritionMetricBar({ label: "Protein", value: 30, scoring: "target", target: 30 }, shares);
    assert.ok(Math.abs(onTarget.fill - METRIC_BAR_GOAL_RATIO) < 1e-9);
    assert.equal(onTarget.isOver, false);

    // A goal nutrient caps at "met" — exceeding a fiber goal is not a warning.
    const metGoal = getNutritionMetricBar({ label: "Fiber", value: 150, scoring: "minimum", target: 100 }, shares);
    assert.ok(Math.abs(metGoal.fill - METRIC_BAR_GOAL_RATIO) < 1e-9);
    assert.equal(metGoal.isOver, false);

    // A limit nutrient does run past the marker, and is flagged.
    const overLimit = getNutritionMetricBar({ label: "Sodium", value: 148, scoring: "maximum", target: 100 }, shares);
    assert.ok(overLimit.fill > METRIC_BAR_GOAL_RATIO);
    assert.equal(overLimit.isOver, true);
    assert.equal(
        getNutritionMetricBar({ label: "Sodium", value: 300, scoring: "maximum", target: 100 }, shares).fill,
        1
    );

    // Nothing logged is an empty bar, not a full one.
    assert.equal(getNutritionMetricBar({ label: "Iron", value: 0, scoring: "minimum", target: 100 }, shares).fill, 0);
});

test("no value ever escapes the canvas, across widths and edge cases", () => {
    const cases = {
        "all zero": [0, 0, 0, 0, 0, 0],
        "exactly 100": [100, 100, 100, 100, 100, 100],
        "just over": [101, 101, 101, 101, 101, 101],
        "well over": [148, 148, 148, 148, 148, 148],
        extreme: [300, 300, 300, 300, 300, 300],
        "single populated axis": [0, 0, 148, 0, 0, 0],
        mixed: [0, 45, 100, 101, 148, 300],
    };

    for (const width of CONTENT_WIDTHS) {
        for (const [name, values] of Object.entries(cases)) {
            const metrics = values.map((value, index) => LIMIT_METRIC(value, index));
            for (const node of buildWeb(metrics, width)) {
                const { point, chartSize, center, radius, ratio } = node;
                const distance = Math.hypot(point.x - center, point.y - center);

                assert.ok(Number.isFinite(point.x) && Number.isFinite(point.y), `NaN point in ${name} @${width}`);
                assert.ok(ratio >= 0 && ratio <= 1, `ratio out of range in ${name} @${width}`);
                assert.ok(
                    distance <= radius + 1e-6,
                    `${name} @${width}: point escaped the outer ring (${distance.toFixed(2)} > ${radius.toFixed(2)})`
                );
                assert.ok(
                    point.x >= 0 && point.x <= chartSize && point.y >= 0 && point.y <= chartSize,
                    `${name} @${width}: point outside the canvas`
                );
            }
        }
    }
});

test("all-zero collapses every vertex onto the centre", () => {
    for (const node of buildWeb(Array.from({ length: 6 }, () => LIMIT_METRIC(0)), 326)) {
        assert.equal(node.ratio, 0);
        assert.equal(node.point.x, node.center);
        assert.equal(node.point.y, node.center);
    }
});

test("a single populated axis leaves the rest at the centre", () => {
    const values = [0, 0, 148, 0, 0, 0];
    const web = buildWeb(values.map((value) => LIMIT_METRIC(value)), 326);

    assert.ok(web[2].ratio > NUTRITION_GOAL_RING_RATIO);
    for (const index of [0, 1, 3, 4, 5]) {
        assert.equal(web[index].ratio, 0);
    }
});

test("labels stay on canvas at every width, including very long ones", () => {
    const longLabels = [
        "Polyunsaturated Fatty Acids",
        "Chest",
        "Hamstrings and Glutes Complex",
        "B12",
        "Lower Back",
        "Vitamin D",
    ].map((label) => ({ label, value: 60, scoring: "maximum", target: 100 }));

    for (const width of CONTENT_WIDTHS) {
        for (const expanded of [false, true]) {
            const chartSize = getChartSize(width);
            const axes = longLabels;
            axes.forEach((metric, index) => {
                const label = getChartLabelPlacement(
                    index,
                    axes.length,
                    (expanded ? RADAR_LABEL_RADIUS.expanded : RADAR_LABEL_RADIUS.collapsed)
                        * (chartSize / BASE_CHART_SIZE),
                    chartSize / 2,
                    chartSize,
                    metric.label,
                    expanded ? 9 : 11
                );

                assert.ok(Number.isFinite(label.x) && Number.isFinite(label.y));
                assert.ok(label.x >= 0 && label.x <= chartSize, `label x off-canvas @${width}: ${label.x}`);
                assert.ok(label.y >= 0 && label.y <= chartSize, `label y off-canvas @${width}: ${label.y}`);
            });
        }
    }
});

test("canvas fits the card at 320dp and never grows past the base size", () => {
    // Phones narrower than the cap spend their whole content box on the web.
    // A 360dp screen used to be held at 300 with the leftover 26 wasted.
    assert.equal(getChartSize(320 - 34), 286);
    assert.equal(getChartSize(360 - 34), 326, "a 360dp phone uses its full width");
    assert.equal(getChartSize(390 - 34), BASE_CHART_SIZE, "wider phones stop at the cap");
    assert.equal(getChartSize(768 - 34), BASE_CHART_SIZE, "tablets must not stretch the web");
    assert.equal(getChartSize(0), BASE_CHART_SIZE, "pre-layout falls back to the base size");
    assert.equal(getChartSize(-5), BASE_CHART_SIZE);
    assert.equal(getChartSize(40), MIN_CHART_SIZE);
});

test("the web grew without pushing labels off the canvas", () => {
    // Both radii had to move: rendered radius is `radius * size / BASE`, so
    // raising the canvas cap alone would have left the web the same share of it.
    assert.ok(
        RADAR_RADIUS.collapsed / BASE_CHART_SIZE > 92 / 300,
        "the web must take a larger share of the canvas than it used to"
    );
    assert.ok(
        RADAR_RADIUS.expanded < RADAR_RADIUS.collapsed,
        "the expanded web pulls in to make room for fourteen labels"
    );

    // The gap between the label ring and the canvas edge is the room a word has
    // before it gets clamped, and the expanded view needs at least as much as
    // the collapsed one despite plotting more of them.
    const collapsedMargin = BASE_CHART_SIZE / 2 - RADAR_LABEL_RADIUS.collapsed;
    const expandedMargin = BASE_CHART_SIZE / 2 - RADAR_LABEL_RADIUS.expanded;

    assert.ok(collapsedMargin >= 30, `labels need room, got ${collapsedMargin}`);
    assert.ok(expandedMargin >= collapsedMargin);
    assert.ok(RADAR_LABEL_RADIUS.collapsed > RADAR_RADIUS.collapsed, "labels sit outside the web");
    assert.ok(RADAR_LABEL_RADIUS.expanded > RADAR_RADIUS.expanded);
});

test("the full 16-nutrient expanded web stays on canvas at every width", () => {
    // "More details" plots every nutrient on one web — no cap — so all 16 have
    // to survive the geometry at the narrowest supported card.
    const expanded = [
        "Protein", "Carbs", "Fats", "Fiber", "Sugar", "Sat Fat", "Trans Fat",
        "Cholesterol", "Sodium", "Potassium", "Calcium", "Iron",
        "Vitamin A", "Vitamin C", "Vitamin D", "B12",
    ].map((label, index) => ({
        label,
        value: [28, 48, 24, 55, 165, 120, 40, 95, 148, 35, 42, 18, 22, 60, 8, 30][index],
        scoring: index < 3 ? "target" : "minimum",
        target: index < 3 ? [30, 45, 25][index] : 100,
    }));

    for (const width of CONTENT_WIDTHS) {
        const web = buildWeb(expanded, width, true);
        assert.equal(web.length, 16, "every nutrient must be plotted");

        for (const node of web) {
            const distance = Math.hypot(node.point.x - node.center, node.point.y - node.center);
            assert.ok(Number.isFinite(node.point.x) && Number.isFinite(node.point.y));
            assert.ok(distance <= node.radius + 1e-6, `${node.metric.label} escaped the ring @${width}`);
            assert.ok(
                node.label.x >= 0 && node.label.x <= node.chartSize
                    && node.label.y >= 0 && node.label.y <= node.chartSize,
                `${node.metric.label} label off-canvas @${width}`
            );
        }
    }
});

test("the full 14-muscle expanded web stays on canvas, even all-silent", () => {
    // "More details" plots every sub-muscle, whether or not it was trained or
    // named by the split — so all 14 have to survive the geometry at the
    // narrowest supported card, including the case where none carries volume.
    const labels = [
        "Chest", "Lats", "Traps", "Lower Back", "Quads", "Hamstrings", "Glutes",
        "Calves", "Front Delts", "Side Delts", "Biceps", "Triceps", "Forearms",
        "Abs",
    ];
    const trained = [24, 11, 0, 0, 0, 8, 0, 0, 6, 0, 9, 5, 0, 0];
    const cases = {
        "mixed volume": labels.map((label, index) => ({ label, value: trained[index], target: 0 })),
        // A split written against top-level groups: nothing to plot anywhere.
        "nothing trained or planned": labels.map((label) => ({ label, value: 0, target: 0 })),
        "planned, none trained": labels.map((label) => ({ label, value: 0, target: 7 })),
    };

    for (const width of CONTENT_WIDTHS) {
        for (const [name, metrics] of Object.entries(cases)) {
            const chartSize = getChartSize(width);
            const scale = chartSize / BASE_CHART_SIZE;
            const center = chartSize / 2;
            const radius = RADAR_RADIUS.expanded * scale;
            const highest = Math.max(...metrics.map((metric) => metric.value), 0);

            metrics.forEach((metric, index) => {
                const ratio = getWorkoutRadarVisualRatio(metric.value, metric.target, highest);
                const point = getChartPoint(index, metrics.length, radius * ratio, center);
                const label = getChartLabelPlacement(
                    index,
                    metrics.length,
                    RADAR_LABEL_RADIUS.expanded * scale,
                    center,
                    chartSize,
                    metric.label,
                    9
                );
                const distance = Math.hypot(point.x - center, point.y - center);

                assert.ok(ratio >= 0 && ratio <= 1, `${name}/${metric.label} ratio out of range @${width}`);
                assert.ok(Number.isFinite(point.x) && Number.isFinite(point.y), `${name}/${metric.label} NaN @${width}`);
                assert.ok(distance <= radius + 1e-6, `${name}/${metric.label} escaped the ring @${width}`);
                assert.ok(
                    label.x >= 0 && label.x <= chartSize && label.y >= 0 && label.y <= chartSize,
                    `${name}/${metric.label} label off-canvas @${width}`
                );
            });
        }
    }
});

test("empty history produces a degenerate web rather than NaN", () => {
    assert.deepEqual(buildWeb([], 326), []);

    // total = 0 divides by zero unless getChartPoint guards it.
    const point = getChartPoint(0, 0, 50, 150);
    assert.ok(Number.isFinite(point.x) && Number.isFinite(point.y), "no-axis web produced NaN");
    assert.ok(Math.abs(Math.hypot(point.x - 150, point.y - 150) - 50) < 1e-9);
});

test("workout target ring points form a complete ring at WORKOUT_TARGET_RING_RATIO", () => {
    const metrics = [
        { label: "Chest", value: 15, target: null },
        { label: "Back", value: 0, target: 0 },
        { label: "Shoulders", value: 20, target: 20 },
        { label: "Arms", value: 5, target: null },
        { label: "Legs", value: 0, target: 15 },
        { label: "Core", value: 10, target: 10 },
    ];
    const center = 100;
    const radius = 80;
    const ringPoints = metrics.map((_, index) =>
        getChartPoint(index, metrics.length, radius * WORKOUT_TARGET_RING_RATIO, center)
    );

    assert.equal(ringPoints.length, 6);
    for (const p of ringPoints) {
        const dist = Math.hypot(p.x - center, p.y - center);
        assert.ok(Math.abs(dist - radius * WORKOUT_TARGET_RING_RATIO) < 1e-6);
    }
});

