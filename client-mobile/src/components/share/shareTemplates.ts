import type { ShareTemplate } from "./shareTypes";

/**
 * The share templates, grouped by what they are for.
 *
 * Each one is a genuinely different card, not a colour swap: a layout, a
 * headline treatment and a tone. Someone sharing a first 5k and someone
 * sharing a 200 kg deadlift want opposite things from the same screen.
 */

export const DIET_TEMPLATES: ShareTemplate[] = [
    {
        id: "fuel_check",
        name: "Fuel Check",
        description: "Macros front and centre",
        layout: "grid",
        kicker: "FUEL CHECK",
        noGlow: true,
    },
    {
        id: "daily_grind",
        name: "Daily Grind",
        description: "Quiet daily summary",
        layout: "minimal",
        kicker: "TODAY",
        noGlow: true,
    },
    {
        id: "web_graph",
        name: "Web Graph",
        description: "Just the web, transparent background",
        layout: "radar",
        kicker: "NUTRITION BALANCE",
        transparent: true,
    },
];

export const EXERCISE_TEMPLATES: ShareTemplate[] = [
    {
        id: "workout_flex",
        name: "Workout Flex",
        description: "Bold and energetic",
        layout: "bold",
        kicker: "WORKOUT FLEX",
        noGlow: true,
    },
    {
        id: "web_graph",
        name: "Web Graph",
        description: "Just the web, transparent background",
        layout: "radar",
        kicker: "MUSCLE FOCUS",
        transparent: true,
    },
];

export const WORKOUT_TEMPLATES: ShareTemplate[] = [
    {
        id: "workout_flex",
        name: "Workout Flex",
        description: "Bold and energetic",
        layout: "bold",
        kicker: "WORKOUT FLEX",
        noGlow: true,
    },
    {
        id: "todays_grind",
        name: "Today's Grind",
        description: "Minimal daily summary",
        layout: "minimal",
        kicker: "TODAY'S GRIND",
    },
    {
        id: "pr_unlocked",
        name: "PR Unlocked",
        description: "Your personal record, spotlit",
        layout: "record",
        kicker: "PR UNLOCKED",
    },
    {
        id: "no_days_off",
        name: "No Days Off",
        description: "Streak and consistency",
        layout: "streak",
        kicker: "NO DAYS OFF",
    },
    {
        id: "training_log",
        name: "Training Log",
        description: "Professional, stats-focused",
        layout: "grid",
        kicker: "TRAINING LOG",
        light: true,
    },
];

/** Route and stats on a transparent background, Strava-sticker style. */
export const ROUTE_STICKER_TEMPLATE: ShareTemplate = {
    id: "route_sticker",
    name: "Route Sticker",
    description: "Route and stats, transparent background",
    layout: "route",
    kicker: "ROUTE",
    transparent: true,
};

export const ACTIVITY_TEMPLATES: ShareTemplate[] = [
    {
        id: "route_flex",
        name: "Route Flex",
        description: "Your route, large",
        layout: "route",
        kicker: "ROUTE FLEX",
    },
    ROUTE_STICKER_TEMPLATE,
    {
        id: "distance_done",
        name: "Distance Done",
        description: "Distance as the headline",
        layout: "bold",
        kicker: "DISTANCE DONE",
    },
    {
        id: "road_warrior",
        name: "Road Warrior",
        description: "Energetic, full stat grid",
        layout: "grid",
        kicker: "ROAD WARRIOR",
    },
    {
        id: "just_getting_started",
        name: "Just Getting Started",
        description: "Minimal and beginner-friendly",
        layout: "minimal",
        kicker: "JUST GETTING STARTED",
    },
    {
        id: "aura_miles",
        name: "AURA MILES",
        description: "Aurax-branded stat card",
        layout: "grid",
        kicker: "AURA MILES",
        light: true,
    },
];
