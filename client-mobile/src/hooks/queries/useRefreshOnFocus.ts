import { useCallback, useRef } from "react";
import { useFocusEffect } from "@react-navigation/native";

type RefetchFn = () => Promise<unknown>;

export function useRefreshOnFocus(refetch: RefetchFn, enabled = true) {
    const firstFocusRef = useRef(true);

    useFocusEffect(
        useCallback(function () {
            if (!enabled) {
                return;
            }

            if (firstFocusRef.current) {
                firstFocusRef.current = false;
                return;
            }

            void refetch();
        }, [enabled, refetch])
    );
}
