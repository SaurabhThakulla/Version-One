import type { GeoPoint } from "../../services/activity/activityMath";
import type {
    DetailVisualization,
    ProfileMetric,
} from "../../screens/HomeScreen/profileRadarGeometry";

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
    | "route"
    /** The detail web graph on its own, with nothing behind it. */
    | "radar";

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
    /**
     * Exports with no background at all, alpha included.
     *
     * For the graph templates, whose whole point is dropping the web onto
     * whatever the user is posting over. Nothing but the drawing is painted --
     * no card, no glow, no wordmark -- so a light-on-dark story and a
     * dark-on-light feed post both work from the same PNG.
     */
    transparent?: boolean;
    /** Paints the plain card colour without the accent glow gradient. */
    noGlow?: boolean;
};

export type ShareKind = "diet" | "exercise" | "workout" | "activity";

/**
 * The detail web graph, packaged for the `radar` layout.
 *
 * Carries the metrics rather than pre-computed geometry so the card can lay the
 * web out at export resolution using the same scoring the profile screen draws
 * with -- a shared web that disagreed with the one on screen would be worse
 * than no shared web at all.
 */
export type ShareRadar = {
    visualization: DetailVisualization;
    metrics: ProfileMetric[];
};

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
    /**
     * Template to open on, when the entry point implies one.
     *
     * A "Share Graph" button that opened on the stats card would make the user
     * hunt for the thing they just asked for. Falls back to the first template
     * when unset or unmatched.
     */
    defaultTemplateId?: string;
    /** Drawn by the `route` layout. Omitted for non-GPS shares. */
    routeSegments?: GeoPoint[][];
    /** Highlighted by the `record` layout, e.g. "Bench Press · 60 kg × 8". */
    recordLine?: string | null;
    /** Highlighted by the `streak` layout. */
    streakLine?: string | null;
    /** Drawn by the `radar` layout. Omitted where there is no web graph. */
    radar?: ShareRadar | null;
    /** Plain-text fallback headline for share targets that take no image. */
    shareText: string;
};
