import { useEffect, useState } from "react";

// Returns a debounced copy of `value` that only updates after `delay`
// milliseconds have passed without a further change. Handy for search inputs
// and any value you want to react to only once the user stops changing it.
export function useDebounce<T>(value: T, delay: number): T {
    const [debouncedValue, setDebouncedValue] = useState<T>(value);

    useEffect(() => {
        const timeout = setTimeout(() => {
            setDebouncedValue(value);
        }, delay);

        return () => clearTimeout(timeout);
    }, [value, delay]);

    return debouncedValue;
}
