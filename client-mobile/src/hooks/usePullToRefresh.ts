import { useCallback, useRef, useState } from "react";

type RefreshTask = () => Promise<unknown> | unknown;

export function usePullToRefresh(
    tasks: readonly RefreshTask[],
    enabled = true
) {
    const tasksRef = useRef(tasks);
    const refreshingRef = useRef(false);
    const [refreshing, setRefreshing] = useState(false);

    tasksRef.current = tasks;

    const onRefresh = useCallback(async () => {
        if (!enabled || refreshingRef.current) {
            return;
        }

        refreshingRef.current = true;
        setRefreshing(true);

        try {
            await Promise.allSettled(
                tasksRef.current.map((task) => Promise.resolve().then(task))
            );
        } finally {
            refreshingRef.current = false;
            setRefreshing(false);
        }
    }, [enabled]);

    return { refreshing, onRefresh };
}
