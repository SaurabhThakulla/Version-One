import { AppState, Platform } from "react-native";
import {
    focusManager,
    onlineManager,
    QueryClient,
} from "@tanstack/react-query";

export const queryClient = new QueryClient({
    defaultOptions: {
        queries: {
            staleTime: 30 * 1000,
            gcTime: 5 * 60 * 1000,
            retry: 1,
            refetchOnReconnect: true,
            refetchOnWindowFocus: false,
        },
        mutations: {
            retry: 0,
        },
    },
});

export function setupQueryFocusListener() {
    if (Platform.OS === "web") {
        return;
    }

    focusManager.setEventListener(function (handleFocus) {
        const subscription = AppState.addEventListener("change", function (status) {
            handleFocus(status === "active");
        });

        return function unsubscribe() {
            subscription.remove();
        };
    });
}

export function setQueryOnline(isOnline: boolean) {
    onlineManager.setOnline(isOnline);
}
