import { useCallback, useEffect, useRef, useState } from "react";

type ButtonLock = {
    isPending: boolean;
    // Runs `action` and ignores further calls until it settles. Use to guard
    // like/vote/task buttons against rapid double taps.
    runAction: (action: () => void | Promise<void>) => Promise<void>;
};

export function useButtonLock(): ButtonLock {
    const [isPending, setIsPending] = useState(false);
    // Synchronous guard: blocks a second tap that arrives before the `isPending`
    // state update has flushed.
    const isRunningRef = useRef(false);
    const isMountedRef = useRef(true);

    useEffect(() => {
        return () => {
            isMountedRef.current = false;
        };
    }, []);

    const runAction = useCallback(async (action: () => void | Promise<void>) => {
        if (isRunningRef.current) return;
        isRunningRef.current = true;
        setIsPending(true);
        try {
            await action();
        } finally {
            isRunningRef.current = false;
            // Avoid setting state on an unmounted component.
            if (isMountedRef.current) {
                setIsPending(false);
            }
        }
    }, []);

    return { isPending, runAction };
}
