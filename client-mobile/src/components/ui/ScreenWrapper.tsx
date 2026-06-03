import { ReactNode } from "react";

import { SafeAreaView } from "react-native-safe-area-context";
import { colors, spacing } from "../../styling/theme";

type Props = {
    children: ReactNode;
};

export default function ScreenWrapper({
    children,
}: Props) {
    return (
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
            <SafeAreaView
                style={{
                    flex: 1,
                    paddingHorizontal: spacing.xl,
                }}
            >
                {children}
            </SafeAreaView>
        </SafeAreaView>
    );
}
