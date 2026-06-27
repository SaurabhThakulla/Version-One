import { useCallback, useEffect, useRef } from "react";

// Returns a stable debounced wrapper around `callback`. The callback only fires
// once `delay` milliseconds have passed without another call, and any pending
// invocation is cancelled on unmount. Arguments are forwarded to the callback.
export function useDebouncedCallback<Args extends unknown[]>(
    callback: (...args: Args) => void,
    delay: number,
): (...args: Args) => void {
    // Keep the latest callback in a ref so the debounced function always calls
    // the current version, avoiding stale-closure bugs across re-renders.
    const callbackRef = useRef(callback);
    const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
        callbackRef.current = callback;
    }, [callback]);

    useEffect(() => {
        return () => {
            if (timeoutRef.current !== null) {
                clearTimeout(timeoutRef.current);
            }
        };
    }, []);

    return useCallback(
        (...args: Args) => {
            if (timeoutRef.current !== null) {
                clearTimeout(timeoutRef.current);
            }
            timeoutRef.current = setTimeout(() => {
                callbackRef.current(...args);
            }, delay);
        },
        [delay],
    );
}
