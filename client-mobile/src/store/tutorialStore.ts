import { create } from "zustand";

import {
    getTutorial,
    isNavTarget,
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
    start: (id) =>
        set({
            activeId: id,
            stepIndex: 0,
            meta: {},
        }),
    next: () => {
        const { activeId, stepIndex } = get();
        const tutorial = getTutorial(activeId);
        if (!tutorial) return;

        if (stepIndex >= tutorial.steps.length - 1) {
            set(endState(get()));
            return;
        }
        set({ stepIndex: stepIndex + 1 });
    },
    back: () => {
        if (!canGoBack(get())) return;
        set((state) => ({ stepIndex: state.stepIndex - 1 }));
    },
    skip: () => {
        if (!get().activeId) return;
        set(endState(get()));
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
        set(endState(get()));
    },
    cancel: () => set({ activeId: null, stepIndex: 0, meta: {} }),
    clearEnded: () => set({ endedId: null }),
}));

/** Finished or skipped: saved as seen either way. */
function endState(state: Pick<TutorialState, "activeId">): Partial<TutorialState> {
    return { activeId: null, stepIndex: 0, endedId: state.activeId };
}

export function getCurrentStep(
    state: Pick<TutorialState, "activeId" | "stepIndex">
): TutorialStep | null {
    return getTutorial(state.activeId)?.steps[state.stepIndex] ?? null;
}

/**
 * Back never returns to a tab bar step: that control is already used (the
 * menu is open, the tab is showing), so there would be nothing left to tap.
 */
export function canGoBack(state: Pick<TutorialState, "activeId" | "stepIndex">): boolean {
    const previous = getTutorial(state.activeId)?.steps[state.stepIndex - 1];
    return Boolean(previous && !isNavTarget(previous.target));
}

/** Shorthand for onPress handlers outside React render. */
export const completeTutorialTarget = (
    target: TutorialTargetId,
    meta?: Record<string, string>
) => useTutorialStore.getState().completeTarget(target, meta);
