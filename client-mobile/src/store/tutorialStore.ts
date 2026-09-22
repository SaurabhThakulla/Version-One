import { create } from "zustand";

import {
    getTutorial,
    type TutorialId,
    type TutorialStep,
    type TutorialTargetId,
} from "../components/tutorial/tutorials";

type TutorialState = {
    activeId: TutorialId | null;
    stepIndex: number;
    /** Facts a later step needs, e.g. which routine the user just created. */
    meta: Record<string, string>;
    /**
     * The tutorial that just ended (finished or skipped), waiting for MainShell
     * to save it as seen. Cleared once saved.
     */
    endedId: TutorialId | null;
    start: (id: TutorialId) => void;
    next: () => void;
    back: () => void;
    skip: () => void;
    /**
     * Called from a real control's onPress. Moves on only when that control is
     * what the current step is waiting for, so wiring it in is always safe.
     */
    completeTarget: (target: TutorialTargetId, meta?: Record<string, string>) => void;
    /**
     * Ends the tutorial as done when the user completes the task itself from
     * this step (e.g. logs the meal) before reaching the last step.
     */
    finishFrom: (target: TutorialTargetId) => void;
    /** Stops without counting it as seen. */
    cancel: () => void;
    clearEnded: () => void;
};

export const useTutorialStore = create<TutorialState>((set, get) => ({
    activeId: null,
    stepIndex: 0,
    meta: {},
    endedId: null,
    start: (id) => set({ activeId: id, stepIndex: 0, meta: {} }),
    next: () => {
        const { activeId, stepIndex } = get();
        const tutorial = getTutorial(activeId);
        if (!tutorial) return;

        if (stepIndex >= tutorial.steps.length - 1) {
            set({ activeId: null, stepIndex: 0, endedId: tutorial.id });
            return;
        }
        set({ stepIndex: stepIndex + 1 });
    },
    back: () => set((state) => ({ stepIndex: Math.max(0, state.stepIndex - 1) })),
    skip: () => {
        const { activeId } = get();
        if (!activeId) return;
        set({ activeId: null, stepIndex: 0, endedId: activeId });
    },
    completeTarget: (target, meta) => {
        const step = getCurrentStep(get());
        if (!step || step.target !== target) return;

        if (meta) {
            set((state) => ({ meta: { ...state.meta, ...meta } }));
        }
        get().next();
    },
    finishFrom: (target) => {
        const { activeId } = get();
        const step = getCurrentStep(get());
        if (!activeId || !step || step.target !== target) return;
        set({ activeId: null, stepIndex: 0, endedId: activeId });
    },
    cancel: () => set({ activeId: null, stepIndex: 0, meta: {} }),
    clearEnded: () => set({ endedId: null }),
}));

export function getCurrentStep(
    state: Pick<TutorialState, "activeId" | "stepIndex">
): TutorialStep | null {
    return getTutorial(state.activeId)?.steps[state.stepIndex] ?? null;
}

/** Shorthand for onPress handlers outside React render. */
export const completeTutorialTarget = (
    target: TutorialTargetId,
    meta?: Record<string, string>
) => useTutorialStore.getState().completeTarget(target, meta);
