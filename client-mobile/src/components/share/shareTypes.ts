import type { GeoPoint } from "../../services/activity/activityMath";

/**
 * A single shareable fact.
 *
 * Nothing reaches a share card unless it is in `selectedFieldIds`, and the
 * sheet decides what starts selected. `sensitive` marks anything the user might
 * not want on a public post -- body weight, precise start location -- and those
 * always start off, so including them is a deliberate act rather than an
 * oversight.
 */
export type ShareField = {
    id: string;
    label: string;
    value: string;
    unit?: string;
    sensitive?: boolean;
    /** Rendered as the card's headline when chosen by the template. */
    emphasis?: boolean;
};

export type ShareLayout =
    /** One huge number, loud. */
    | "bold"
    /** Quiet, one line of stats. */
    | "minimal"
    /** Even grid of metric tiles. */
    | "grid"
    /** Personal-record spotlight. */
    | "record"
    /** Streak/consistency spotlight. */
    | "streak"
    /** Route drawing above the stats. */
    | "route";

export type ShareTemplate = {
    id: string;
    /** Shown on the template chip, e.g. "Workout Flex". */
    name: string;
    /** One line describing the feel, shown under the name. */
    description: string;
    layout: ShareLayout;
    /** Big all-caps line across the top of the card. */
    kicker: string;
    /** Inverts the card to a light surface. */
    light?: boolean;
};

export type ShareKind = "diet" | "exercise" | "workout" | "activity";

export type SharePayload = {
    kind: ShareKind;
    /** e.g. "Push Day", "Morning Run", "Today's Nutrition". */
    title: string;
    /** e.g. a formatted date, or "Chest · Shoulders · Triceps". */
    subtitle: string;
    fields: ShareField[];
    /** Field ids that start selected. Sensitive ids are ignored here. */
    defaultFieldIds: string[];
    templates: ShareTemplate[];
    /** Drawn by the `route` layout. Omitted for non-GPS shares. */
    routeSegments?: GeoPoint[][];
    /** Highlighted by the `record` layout, e.g. "Bench Press · 60 kg × 8". */
    recordLine?: string | null;
    /** Highlighted by the `streak` layout. */
    streakLine?: string | null;
    /** Plain-text fallback headline for share targets that take no image. */
    shareText: string;
};
