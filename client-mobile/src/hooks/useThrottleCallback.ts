import { useCallback, useEffect, useRef } from "react";

// Returns a stable throttled wrapper around `callback` that runs at most once
// per `interval` milliseconds. It fires immediately on the leading edge, then
// schedules a trailing call so the final event in a burst (e.g. the last scroll
// position, or a final sync) is never dropped. Safe for scroll handlers and
// backend sync calls.
export function useThrottleCallback<Args extends unknown[]>(
    callback: (...args: Args) => void,
    interval: number,
): (...args: Args) => void {
    // Latest callback in a ref to avoid stale-closure bugs across re-renders.
    const callbackRef = useRef(callback);
    const lastCallRef = useRef(0);
    const lastArgsRef = useRef<Args | null>(null);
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
            const now = Date.now();
            const remaining = interval - (now - lastCallRef.current);
            lastArgsRef.current = args;

            if (remaining <= 0) {
                // Interval has elapsed: run now (leading edge).
                if (timeoutRef.current !== null) {
                    clearTimeout(timeoutRef.current);
                    timeoutRef.current = null;
                }
                lastCallRef.current = now;
                callbackRef.current(...args);
            } else if (timeoutRef.current === null) {
                // Inside the interval: schedule a single trailing call with the
                // most recent arguments so the last event still lands.
                timeoutRef.current = setTimeout(() => {
                    lastCallRef.current = Date.now();
                    timeoutRef.current = null;
                    if (lastArgsRef.current) {
                        callbackRef.current(...lastArgsRef.current);
                    }
                }, remaining);
            }
        },
        [interval],
    );
}
