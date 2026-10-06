import { create } from "zustand";

// "Text to Log" lives outside the diary, so it leaves a request here. The
// diary may already be mounted (tab kept alive) or mount fresh, and consumes
// the request either way.
type DiaryComposerState = {
    isFocusRequested: boolean;
    requestComposerFocus: () => void;
    consumeComposerFocus: () => void;
};

export const useDiaryComposerStore = create<DiaryComposerState>((set) => ({
    isFocusRequested: false,
    requestComposerFocus: () => set({ isFocusRequested: true }),
    consumeComposerFocus: () => set({ isFocusRequested: false }),
}));
