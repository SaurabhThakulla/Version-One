import { useCallback, useRef } from "react";
import { useFocusEffect } from "@react-navigation/native";

type RefetchFn = () => Promise<unknown>;

/** A query result, or just its refetch. Passing the query lets the hook skip
 *  focus refreshes for data that is still fresh. */
type RefreshSource = RefetchFn | { refetch: RefetchFn; isStale: boolean };

/**
 * Refetch when a screen is focused again.
 *
 * `refetch()` is an imperative fetch: it ignores `staleTime` entirely. With one
 * of these per query, returning to a screen fired a request for every query on
 * it, however recently they had loaded — the workout tab alone re-fetched
 * splits, history and the whole exercise catalog on every visit.
 *
 * Passing the query result instead of its `refetch` lets the hook honour the
 * query's own `staleTime`, so a screen revisited seconds later renders from
 * cache. Passing a bare function keeps the old always-refetch behaviour, for
 * callers that are refreshing something the app cannot invalidate itself.
 */
export function useRefreshOnFocus(source: RefreshSource, enabled = true) {
    const firstFocusRef = useRef(true);
    // Read through a ref so a query object — whose identity changes on every
    // render — cannot re-run the focus effect and refetch in a loop.
    const sourceRef = useRef(source);
    sourceRef.current = source;

    useFocusEffect(
        useCallback(function () {
            if (!enabled) {
                return;
            }

            if (firstFocusRef.current) {
                firstFocusRef.current = false;
                return;
            }

            const current = sourceRef.current;
            if (typeof current === "function") {
                void current();
                return;
            }

            if (!current.isStale) {
                return;
            }

            void current.refetch();
        }, [enabled])
    );
}
