import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";

export const APP_CONTENT_MAX_WIDTH = 720;

type ResponsiveScreenLayoutProps = {
    children: ReactNode;
};

export default function ResponsiveScreenLayout({
    children,
}: ResponsiveScreenLayoutProps) {
    return (
        <View style={styles.viewport}>
            <View style={styles.content}>{children}</View>
        </View>
    );
}

const styles = StyleSheet.create({
    viewport: {
        flex: 1,
        width: "100%",
        alignItems: "center",
    },
    content: {
        flex: 1,
        width: "100%",
        maxWidth: APP_CONTENT_MAX_WIDTH,
    },
});
