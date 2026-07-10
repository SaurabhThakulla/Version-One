import { createThemedStyles } from "../../styling/theme";
import React, { ReactNode } from "react";
import {
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import SmoothScrollView from "./SmoothScrollView";
import { colors } from "../../styling/theme";

type InsightCard = {
    icon: ReactNode;
    label: string;
    value: string;
    note: string;
    accentBackground: string;
    accentText: string;
};

type AppSectionScreenProps = {
    eyebrow: string;
    title: string;
    description: string;
    heroTitle: string;
    heroDescription: string;
    heroAction: string;
    heroIcon: ReactNode;
    heroColors: readonly [string, string, ...string[]];
    insights: [InsightCard, InsightCard];
    summaryTitle: string;
    summaryDescription: string;
    summaryAction: string;
    summaryIcon: ReactNode;
};

export default function AppSectionScreen({
    eyebrow,
    title,
    description,
    heroTitle,
    heroDescription,
    heroAction,
    heroIcon,
    heroColors,
    insights,
    summaryTitle,
    summaryDescription,
    summaryAction,
    summaryIcon,
}: AppSectionScreenProps) {
    return (
        <SafeAreaView style={styles.container}>
            <View style={styles.glowTop} />
            <View style={styles.glowLeft} />
            <View style={styles.glowRight} />

            <SmoothScrollView
                contentContainerStyle={styles.scrollContent}
            >
                <Text style={styles.eyebrow} numberOfLines={1} ellipsizeMode="tail">
                    {eyebrow}
                </Text>

                <Text style={styles.title} numberOfLines={2} ellipsizeMode="tail">
                    {title}
                </Text>

                <Text style={styles.description}>
                    {description}
                </Text>

                <View style={styles.heroCard}>
                    <View style={styles.heroTopRow}>
                        <View style={styles.heroCopy}>
                            <Text style={styles.heroTitle} numberOfLines={2} ellipsizeMode="tail">
                                {heroTitle}
                            </Text>

                            <Text style={styles.heroDescription} numberOfLines={3} ellipsizeMode="tail">
                                {heroDescription}
                            </Text>
                        </View>

                        <View style={styles.heroIconWrap}>
                            {heroIcon}
                        </View>
                    </View>

                    <TouchableOpacity
                        activeOpacity={0.86}
                        style={styles.heroButton}
                    >
                        <Text style={styles.heroButtonText} numberOfLines={1} ellipsizeMode="tail">
                            {heroAction}
                        </Text>
                    </TouchableOpacity>
                </View>

                <View style={styles.insightsRow}>
                    {insights.map((item) => (
                        <View
                            key={item.label}
                            style={styles.insightCard}
                        >
                            <View
                                style={[
                                    styles.insightIconWrap,
                                    { backgroundColor: item.accentBackground },
                                ]}
                            >
                                {item.icon}
                            </View>

                            <Text style={styles.insightLabel} numberOfLines={1} ellipsizeMode="tail">
                                {item.label}
                            </Text>

                            <Text style={styles.insightValue} numberOfLines={1} ellipsizeMode="tail">
                                {item.value}
                            </Text>

                            <Text
                                style={[
                                    styles.insightNote,
                                    { color: item.accentText },
                                ]}
                                numberOfLines={2}
                                ellipsizeMode="tail"
                            >
                                {item.note}
                            </Text>
                        </View>
                    ))}
                </View>

                <View style={styles.summaryCard}>
                    <View style={styles.summaryHeader}>
                        <View style={styles.summaryCopy}>
                            <Text style={styles.summaryTitle} numberOfLines={2} ellipsizeMode="tail">
                                {summaryTitle}
                            </Text>

                            <Text style={styles.summaryDescription} numberOfLines={3} ellipsizeMode="tail">
                                {summaryDescription}
                            </Text>
                        </View>

                        <View style={styles.summaryIconWrap}>
                            {summaryIcon}
                        </View>
                    </View>

                    <TouchableOpacity
                        activeOpacity={0.86}
                        style={styles.summaryButton}
                    >
                        <Text style={styles.summaryButtonText} numberOfLines={1} ellipsizeMode="tail">
                            {summaryAction}
                        </Text>
                    </TouchableOpacity>
                </View>
            </SmoothScrollView>
        </SafeAreaView>
    );
}

const styles = createThemedStyles((colors) => ({
    container: {
        flex: 1,
        backgroundColor: colors.card,
    },

    glowTop: {
        position: "absolute",
        top: -120,
        left: -40,
        width: 220,
        height: 220,
        borderRadius: 999,
        backgroundColor: colors.accentSoft,
    },

    glowLeft: {
        position: "absolute",
        left: -120,
        top: 320,
        width: 260,
        height: 260,
        borderRadius: 999,
        backgroundColor: colors.accentSoft,
    },

    glowRight: {
        position: "absolute",
        right: -120,
        top: 520,
        width: 220,
        height: 220,
        borderRadius: 999,
        backgroundColor: colors.accentSoft,
    },

    scrollContent: {
        paddingHorizontal: 18,
        paddingTop: 6,
        paddingBottom: 164,
    },

    eyebrow: {
        color: colors.textSecondary,
        fontSize: 12,
        fontWeight: "600",
        letterSpacing: 1.3,
        textTransform: "uppercase",
    },

    title: {
        marginTop: 8,
        color: colors.text,
        fontSize: 30,
        fontWeight: "800",
    },

    description: {
        marginTop: 8,
        color: colors.textSecondary,
        fontSize: 14,
        lineHeight: 21,
    },

    heroCard: {
        marginTop: 20,
        padding: 18,
        borderRadius: 28,
        minHeight: 188,
    },

    heroTopRow: {
        flexDirection: "row",
        justifyContent: "space-between",
        gap: 16,
    },

    heroCopy: {
        flex: 1,
    },

    heroTitle: {
        color: colors.onAccent,
        fontSize: 22,
        fontWeight: "800",
    },

    heroDescription: {
        marginTop: 8,
        color: colors.onAccentMuted,
        fontSize: 13,
        lineHeight: 19,
    },

    heroIconWrap: {
        width: 62,
        height: 62,
        borderRadius: 18,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.onAccentSoft,
    },

    heroButton: {
        marginTop: "auto",
        alignSelf: "flex-start",
        minHeight: 40,
        paddingHorizontal: 18,
        borderRadius: 14,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.inverseSurface,
    },

    heroButtonText: {
        color: colors.inverseText,
        fontSize: 12,
        fontWeight: "600",
    },

    insightsRow: {
        marginTop: 16,
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 12,
    },

    insightCard: {
        flexGrow: 1,
        flexShrink: 1,
        flexBasis: 142,
        minWidth: 0,
        padding: 16,
        minHeight: 148,
        borderRadius: 24,
        borderWidth: 1,
        borderColor: colors.accentBorder,
        backgroundColor: colors.card,
    },

    insightIconWrap: {
        width: 42,
        height: 42,
        borderRadius: 14,
        alignItems: "center",
        justifyContent: "center",
    },

    insightLabel: {
        marginTop: 14,
        color: colors.textSecondary,
        fontSize: 12,
        fontWeight: "600",
    },

    insightValue: {
        marginTop: 10,
        color: colors.text,
        fontSize: 22,
        fontWeight: "800",
    },

    insightNote: {
        marginTop: 6,
        fontSize: 12,
        fontWeight: "600",
    },

    summaryCard: {
        marginTop: 16,
        padding: 18,
        borderRadius: 26,
        borderWidth: 1,
        borderColor: colors.accentBorder,
        backgroundColor: colors.card,
    },

    summaryHeader: {
        flexDirection: "row",
        alignItems: "flex-start",
        justifyContent: "space-between",
        gap: 14,
    },

    summaryCopy: {
        flex: 1,
        minWidth: 0,
    },

    summaryTitle: {
        color: colors.text,
        fontSize: 18,
        fontWeight: "700",
    },

    summaryDescription: {
        marginTop: 8,
        color: colors.textSecondary,
        fontSize: 13,
        lineHeight: 20,
    },

    summaryIconWrap: {
        width: 54,
        height: 54,
        borderRadius: 16,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.accentSoft,
    },

    summaryButton: {
        marginTop: 16,
        alignSelf: "flex-start",
        minHeight: 38,
        paddingHorizontal: 16,
        borderRadius: 14,
        alignItems: "center",
        justifyContent: "center",
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surfaceMuted,
    },

    summaryButtonText: {
        color: colors.text,
        fontSize: 12,
        fontWeight: "600",
    },
}));
