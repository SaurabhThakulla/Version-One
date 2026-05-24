import { create } from "zustand";

export type WorkoutSessionState = {
    splitId: string | null;
    splitTitle: string | null;
    sessionId: string | null;
    startedAt: string | null;
};

type WorkoutState = {
    activeWorkout: WorkoutSessionState;
    setActiveWorkout: (state: Partial<WorkoutSessionState>) => void;
    resetActiveWorkout: () => void;
};

const INITIAL_STATE: WorkoutSessionState = {
    splitId: null,
    splitTitle: null,
    sessionId: null,
    startedAt: null,
};

export const useWorkoutStore = create<WorkoutState>((set) => ({
    activeWorkout: INITIAL_STATE,
    setActiveWorkout: (state) =>
        set((current) => ({
            activeWorkout: {
                ...current.activeWorkout,
                ...state,
            },
        })),
    resetActiveWorkout: () =>
        set({
            activeWorkout: INITIAL_STATE,
        }),
}));