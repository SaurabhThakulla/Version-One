import type { Ionicons } from "@expo/vector-icons";
import type React from "react";

import type { MainTabKey } from "../../types/types";

/** Kept in step with TUTORIAL_IDS in server/src/controllers/profile.controller.ts. */
export type TutorialId = "create_workout" | "log_meal" | "quick_actions";

/**
 * The bottom tab bar controls that lead into a tutorial. Each tutorial opens
 * on one: the user taps it to get to where the tutorial runs.
 */
export type NavTargetId = "nav.quickActions" | "nav.workout" | "nav.meal";

/**
 * Every place a tutorial can point at. Each id is rendered by exactly one
 * <TutorialTarget> in the app, named after the screen it lives on.
 */
export type TutorialTargetId =
    | NavTargetId
    | "workout.newRoutine"
    | "workout.routineTitle"
    | "workout.exercisePicker"
    | "workout.addExercises"
    | "workout.startRoutine"
    | "meal.describe"
    | "meal.scanOptions"
    | "quick.textToLog"
    | "quick.barcodeScan"
    | "quick.workout"
    | "quick.mealScan"
    | "quick.activity"
    | "quick.dailyRanking"
    | "quick.watchAds";

export type TutorialStep = {
    target: TutorialTargetId;
    title: string;
    body: string;
    /**
     * "tap": the user taps the highlighted control itself to move on, so the
     * tutorial is done by using the app. "next": nothing single to tap
     * (typing, picking several things), so the bubble shows a Next button.
     */
    advance: "tap" | "next";
};

export type Tutorial = {
    id: TutorialId;
    title: string;
    summary: string;
    icon: React.ComponentProps<typeof Ionicons>["name"];
    /** The tab it runs on. Settings sends the user here to replay it. */
    tab: MainTabKey;
    /**
     * Where it runs: on its tab, or in the quick action menu (the + in the
     * tab bar). Its first step points at that tab bar control, and the user
     * taps it to get there.
     */
    trigger: "tab" | "quickActions";
    steps: TutorialStep[];
};

// Also the order they run in for a new user, one after another: the + menu
// from Home, then the Workout tab, then the Meal tab.
export const TUTORIALS: Tutorial[] = [
    {
        id: "quick_actions",
        title: "Quick actions",
        summary: "What each shortcut in the + menu does",
        icon: "flash-outline",
        tab: "Home",
        trigger: "quickActions",
        // A tour, not a task: after opening the menu, every step is read and
        // moved on with Next, and the shortcuts themselves are switched off
        // while it runs. The menu closes when it ends.
        steps: [
            {
                target: "nav.quickActions",
                title: "Quick actions",
                body: "Tap + to open your shortcuts: the fastest way to log food, start a workout or check your activity.",
                advance: "tap",
            },
            {
                target: "quick.textToLog",
                title: "Text to Log",
                body: "Type what you ate in plain words, like \"rice and dal\". We log the calories and macros for you.",
                advance: "next",
            },
            {
                target: "quick.barcodeScan",
                title: "Barcode Scan",
                body: "Point the camera at the barcode on packaged food to log it in seconds.",
                advance: "next",
            },
            {
                target: "quick.workout",
                title: "Workout",
                body: "Jumps to your routines, so you can start one or build a new one.",
                advance: "next",
            },
            {
                target: "quick.mealScan",
                title: "Meal Scan",
                body: "Take a photo of your plate and we estimate what is on it. It shows how many scans you have left today.",
                advance: "next",
            },
            {
                target: "quick.activity",
                title: "Activity",
                body: "Your steps today against your goal. Opens steps, runs and rides in one place.",
                advance: "next",
            },
            {
                target: "quick.dailyRanking",
                title: "Daily Ranking",
                body: "See where you rank against everyone else today.",
                advance: "next",
            },
            {
                target: "quick.watchAds",
                title: "Watch Ads",
                body: "Watch a short ad to earn coins. Spend them on passes and profile items in the Shop.",
                advance: "next",
            },
        ],
    },
    {
        id: "create_workout",
        title: "Create a workout",
        summary: "Build a routine, then start it",
        icon: "barbell-outline",
        tab: "Workout",
        trigger: "tab",
        steps: [
            {
                target: "nav.workout",
                title: "Your workouts",
                body: "Tap Workout to see your routines and build your first one.",
                advance: "tap",
            },
            {
                target: "workout.newRoutine",
                title: "Create a routine",
                body: "A routine is a workout you can repeat. Tap New Routine to build your first one.",
                advance: "tap",
            },
            {
                target: "workout.routineTitle",
                title: "Name it",
                body: "Give it a name you will recognise, like Chest Day or Leg Day.",
                advance: "next",
            },
            {
                target: "workout.exercisePicker",
                title: "Pick your exercises",
                body: "Tap each exercise you want to add. Search if you are looking for one. Tap Next when you have picked a few.",
                advance: "next",
            },
            {
                target: "workout.addExercises",
                title: "Save the routine",
                body: "Tap here to save your routine with the exercises you picked.",
                advance: "tap",
            },
            {
                target: "workout.startRoutine",
                title: "Start it any time",
                body: "Tap Start Routine when you train. Log the weight and reps for each set, then tap Finish to save it.",
                advance: "next",
            },
        ],
    },
    {
        id: "log_meal",
        title: "Log a meal",
        summary: "Describe, scan or search what you ate",
        icon: "restaurant-outline",
        tab: "Meal",
        trigger: "tab",
        steps: [
            {
                target: "nav.meal",
                title: "Your meals",
                body: "Tap Meal to open your food diary, where everything you eat is logged.",
                advance: "tap",
            },
            // The diary opens Breakfast for this tutorial (see DiaryScreen),
            // so it starts at the text box rather than at a meal to tap.
            {
                target: "meal.describe",
                title: "Log breakfast by typing",
                body: "Tap + on any meal to open this box. Type what you ate and how much, like \"2 eggs and a slice of toast\", then tap the arrow. We work out the calories and macros.",
                advance: "next",
            },
            {
                target: "meal.scanOptions",
                title: "Or scan it",
                body: "Scan meal takes a photo of your plate, Scan barcode reads a packet, and Manual lets you search foods.",
                advance: "next",
            },
        ],
    },
];

export const isNavTarget = (target: TutorialTargetId): target is NavTargetId =>
    target.startsWith("nav.");

/** The one after it in the new-user flow, if any. */
export const getNextTutorialId = (id: TutorialId): TutorialId | null => {
    const index = TUTORIALS.findIndex((tutorial) => tutorial.id === id);
    return TUTORIALS[index + 1]?.id ?? null;
};

export const getTutorial = (id: TutorialId | null) =>
    TUTORIALS.find((tutorial) => tutorial.id === id) ?? null;
