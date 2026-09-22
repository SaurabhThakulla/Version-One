import type { Ionicons } from "@expo/vector-icons";
import type React from "react";

import type { MainTabKey } from "../../types/types";

/** Kept in step with TUTORIAL_IDS in server/src/controllers/profile.controller.ts. */
export type TutorialId = "create_workout" | "log_meal";

/**
 * Every place a tutorial can point at. Each id is rendered by exactly one
 * <TutorialTarget> in the app, named after the screen it lives on.
 */
export type TutorialTargetId =
    | "workout.newRoutine"
    | "workout.routineTitle"
    | "workout.exercisePicker"
    | "workout.addExercises"
    | "workout.startRoutine"
    | "meal.addFood"
    | "meal.describe"
    | "meal.scanOptions";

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
    /** The tab it runs on, and where it starts the first time that tab opens. */
    tab: MainTabKey;
    steps: TutorialStep[];
};

export const TUTORIALS: Tutorial[] = [
    {
        id: "create_workout",
        title: "Create a workout",
        summary: "Build a routine, then start it",
        icon: "barbell-outline",
        tab: "Workout",
        steps: [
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
        steps: [
            {
                target: "meal.addFood",
                title: "Add food to a meal",
                body: "Tap this meal to log what you ate.",
                advance: "tap",
            },
            {
                target: "meal.describe",
                title: "Just describe it",
                body: "Type what you ate and how much, like \"2 eggs and a slice of toast\", then tap the arrow. We work out the calories and macros.",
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

export const getTutorial = (id: TutorialId | null) =>
    TUTORIALS.find((tutorial) => tutorial.id === id) ?? null;
