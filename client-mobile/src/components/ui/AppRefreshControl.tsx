import React from "react";
import {
    RefreshControl,
    type RefreshControlProps,
} from "react-native";

import { colors } from "../../styling/theme";

type AppRefreshControlProps = Pick<
    RefreshControlProps,
    "refreshing" | "onRefresh"
>;

export default function AppRefreshControl({
    refreshing,
    onRefresh,
}: AppRefreshControlProps) {
    return (
        <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.accent}
            colors={[colors.accent]}
            progressBackgroundColor={colors.card}
        />
    );
}
