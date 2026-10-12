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
        description: "Macros front and centre, transparent background",
        layout: "grid",
        kicker: "FUEL CHECK",
        transparent: true,
    },
    {
        id: "daily_grind",
        name: "Daily Grind",
        description: "Quiet daily summary, transparent background",
        layout: "minimal",
        kicker: "TODAY",
        transparent: true,
    },
    {
        id: "web_graph",
        name: "Web Graph",
        description: "Just the web, transparent background",
        layout: "radar",
        kicker: "NUTRITION BALANCE",
        transparent: true,
        graphOnly: true,
    },
];

export const EXERCISE_TEMPLATES: ShareTemplate[] = [
    {
        id: "workout_flex",
        name: "Workout Flex",
        description: "Bold and energetic, transparent background",
        layout: "bold",
        kicker: "WORKOUT FLEX",
        transparent: true,
    },
    {
        id: "web_graph",
        name: "Web Graph",
        description: "Just the web, transparent background",
        layout: "radar",
        kicker: "MUSCLE FOCUS",
        transparent: true,
        graphOnly: true,
    },
];

export const WORKOUT_TEMPLATES: ShareTemplate[] = [
    {
        id: "workout_flex",
        name: "Workout Flex",
        description: "Bold and energetic, transparent background",
        layout: "bold",
        kicker: "WORKOUT FLEX",
        transparent: true,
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
