import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useRef } from "react";
import {
    AccessibilityInfo,
    Animated,
    Easing,
    Text,
    TouchableOpacity,
    View,
    type StyleProp,
    type ViewStyle,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import AuraxMark from "./AuraxMark";
import CountUpValue from "../ui/CountUpValue";
import SmoothScrollView from "../ui/SmoothScrollView";
import { colors, createThemedStyles, fonts, radii, spacing } from "../../styling/theme";
import { useThemeStore } from "../../store/themeStore";
import { useBottomSafeInset } from "../../utils/safeArea";

export type CompletionStat = {
    id: string;
    /** Counted up when numeric; shown as-is when a string. */
    value: number | string;
    format?: (value: number) => string;
    unit?: string;
    label: string;
};

export type CompletionHighlight = {
    id: string;
    kicker: string;
    title: string;
    subtitle?: string;
    icon: React.ComponentProps<typeof Ionicons>["name"];
    tone?: "accent" | "success" | "warning";
};

export type CompletionAction = {
    id: string;
    label: string;
    icon?: React.ComponentProps<typeof Ionicons>["name"];
    variant: "primary" | "secondary" | "ghost";
    onPress: () => void;
    disabled?: boolean;
};

export type CompletionLayoutProps = {
    /** The big line, e.g. "SESSION SEALED". */
    kicker: string;
    message: string;
    title: string;
    subtitle?: string;
    stats: CompletionStat[];
    highlights?: CompletionHighlight[];
    actions: CompletionAction[];
    /** Rendered above the stats, e.g. a route map. */
    hero?: React.ReactNode;
    style?: StyleProp<ViewStyle>;
};

const STAT_STAGGER_MS = 90;

/**
 * The Aurax completion celebration, shared by workouts and by runs and rides.
 *
 * Deliberately a screen and not an alert: it is the payoff for the work, so it
 * gets the whole viewport, the brand mark, and stats that arrive rather than
 * appear. Equally deliberately, every route out of it is visible without
 * scrolling -- the user is never held here.
 *
 * The whole sequence is under 1.2s and collapses to nothing when the OS reports
 * that the user prefers reduced motion.
 */
export default function CompletionLayout({
    kicker,
    message,
    title,
    subtitle,
    stats,
    highlights = [],
    actions,
    hero,
    style,
}: CompletionLayoutProps) {
    useThemeStore((state) => state.scheme);
    const bottomInset = useBottomSafeInset();
    const [reduceMotion, setReduceMotion] = React.useState(false);

    const headerOpacity = useRef(new Animated.Value(0)).current;
    const headerTranslate = useRef(new Animated.Value(16)).current;
    const highlightOpacity = useRef(new Animated.Value(0)).current;
    const highlightScale = useRef(new Animated.Value(0.94)).current;
    const actionsOpacity = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        let cancelled = false;

        void AccessibilityInfo.isReduceMotionEnabled()
            .then((enabled) => {
                if (!cancelled) setReduceMotion(enabled);
            })
            .catch(() => undefined);

        const subscription = AccessibilityInfo.addEventListener(
            "reduceMotionChanged",
            (enabled) => setReduceMotion(enabled)
        );

        return () => {
            cancelled = true;
            subscription.remove();
        };
    }, []);

    useEffect(() => {
        if (reduceMotion) {
            headerOpacity.setValue(1);
            headerTranslate.setValue(0);
            highlightOpacity.setValue(1);
            highlightScale.setValue(1);
            actionsOpacity.setValue(1);
            return;
        }

        const animation = Animated.parallel([
            Animated.sequence([
                Animated.delay(220),
                Animated.parallel([
                    Animated.timing(headerOpacity, {
                        toValue: 1,
                        duration: 320,
                        easing: Easing.out(Easing.cubic),
                        useNativeDriver: true,
                    }),
                    Animated.timing(headerTranslate, {
                        toValue: 0,
                        duration: 320,
                        easing: Easing.out(Easing.cubic),
                        useNativeDriver: true,
                    }),
                ]),
            ]),
            Animated.sequence([
                Animated.delay(620),
                Animated.parallel([
                    Animated.timing(highlightOpacity, {
                        toValue: 1,
                        duration: 280,
                        useNativeDriver: true,
                    }),
                    Animated.spring(highlightScale, {
                        toValue: 1,
                        damping: 12,
                        stiffness: 150,
                        mass: 0.6,
                        useNativeDriver: true,
                    }),
                ]),
            ]),
            Animated.sequence([
                Animated.delay(820),
                Animated.timing(actionsOpacity, {
                    toValue: 1,
                    duration: 260,
                    useNativeDriver: true,
                }),
            ]),
        ]);

        animation.start();
        return () => animation.stop();
    }, [
        actionsOpacity,
        headerOpacity,
        headerTranslate,
        highlightOpacity,
        highlightScale,
        reduceMotion,
    ]);

    return (
        <SafeAreaView style={[styles.root, style]} edges={["top", "left", "right"]}>
            <SmoothScrollView contentContainerStyle={styles.content}>
                <View style={styles.markWrap}>
                    <AuraxMark disabled={reduceMotion} />
                </View>

                <Animated.View
                    style={[
                        styles.header,
                        {
                            opacity: headerOpacity,
                            transform: [{ translateY: headerTranslate }],
                        },
                    ]}
                >
                    <Text
                        accessibilityRole="header"
                        style={styles.kicker}
                    >
                        {kicker}
                    </Text>
                    <Text style={styles.message}>{message}</Text>
                    <Text style={styles.title}>{title}</Text>
                    {subtitle ? (
                        <Text style={styles.subtitle}>{subtitle}</Text>
                    ) : null}
                </Animated.View>

                {hero ? <View style={styles.hero}>{hero}</View> : null}

                <View style={styles.statGrid}>
                    {stats.map((stat, index) => (
                        <View key={stat.id} style={styles.statCard}>
                            <View style={styles.statValueRow}>
                                {typeof stat.value === "number" ? (
                                    <CountUpValue
                                        value={stat.value}
                                        format={stat.format}
                                        delayMs={320 + index * STAT_STAGGER_MS}
                                        durationMs={760}
                                        disabled={reduceMotion}
                                        style={styles.statValue}
                                    />
                                ) : (
                                    <Text style={styles.statValue}>{stat.value}</Text>
                                )}
                                {stat.unit ? (
                                    <Text style={styles.statUnit}>{stat.unit}</Text>
                                ) : null}
                            </View>
                            <Text style={styles.statLabel}>{stat.label}</Text>
                        </View>
                    ))}
                </View>

                {highlights.length > 0 ? (
                    <Animated.View
                        style={[
                            styles.highlightList,
                            {
                                opacity: highlightOpacity,
                                transform: [{ scale: highlightScale }],
                            },
                        ]}
                    >
                        {highlights.map((highlight) => (
                            <View
                                key={highlight.id}
                                style={[
                                    styles.highlightCard,
                                    highlight.tone === "success" && styles.highlightSuccess,
                                    highlight.tone === "warning" && styles.highlightWarning,
                                ]}
                            >
                                <View
                                    style={[
                                        styles.highlightIcon,
                                        highlight.tone === "success" && styles.highlightIconSuccess,
                                        highlight.tone === "warning" && styles.highlightIconWarning,
                                    ]}
                                >
                                    <Ionicons
                                        name={highlight.icon}
                                        size={20}
                                        color={
                                            highlight.tone === "success"
                                                ? colors.success
                                                : highlight.tone === "warning"
                                                    ? colors.warning
                                                    : colors.accentSecondary
                                        }
                                    />
                                </View>
                                <View style={styles.highlightCopy}>
                                    <Text style={styles.highlightKicker}>
                                        {highlight.kicker}
                                    </Text>
                                    <Text style={styles.highlightTitle}>
                                        {highlight.title}
                                    </Text>
                                    {highlight.subtitle ? (
                                        <Text style={styles.highlightSubtitle}>
                                            {highlight.subtitle}
                                        </Text>
                                    ) : null}
                                </View>
                            </View>
                        ))}
                    </Animated.View>
                ) : null}
            </SmoothScrollView>

            {/* Docked outside the scroll view, so it has to carry the
                navigation bar inset itself: the app draws edge to edge and
                Android renders its own controls straight over these. */}
            <Animated.View
                style={[
                    styles.actions,
                    { opacity: actionsOpacity, paddingBottom: bottomInset },
                ]}
            >
                {actions.map((action) => (
                    <TouchableOpacity
                        key={action.id}
                        accessibilityRole="button"
                        accessibilityLabel={action.label}
                        activeOpacity={0.86}
                        disabled={action.disabled}
                        style={[
                            styles.actionButton,
                            action.variant === "primary" && styles.actionPrimary,
                            action.variant === "secondary" && styles.actionSecondary,
                            action.variant === "ghost" && styles.actionGhost,
                            action.disabled && styles.actionDisabled,
                        ]}
                        onPress={action.onPress}
                    >
                        {action.icon ? (
                            <Ionicons
                                name={action.icon}
                                size={18}
                                color={
                                    action.variant === "primary"
                                        ? colors.onAccent
                                        : colors.text
                                }
                            />
                        ) : null}
                        <Text
                            style={[
                                styles.actionLabel,
                                action.variant === "primary" && styles.actionLabelPrimary,
                            ]}
                        >
                            {action.label}
                        </Text>
                    </TouchableOpacity>
                ))}
            </Animated.View>
        </SafeAreaView>
    );
}

const styles = createThemedStyles((colors) => ({
    root: {
        flex: 1,
        backgroundColor: colors.background,
    },
    content: {
        paddingHorizontal: spacing.lg,
        paddingTop: spacing.xxl,
        paddingBottom: spacing.xl,
        alignItems: "center",
    },
    markWrap: {
        marginBottom: spacing.xl,
    },
    header: {
        alignItems: "center",
        marginBottom: spacing.xl,
    },
    kicker: {
        color: colors.accentSecondary,
        fontFamily: fonts.display,
        fontSize: 30,
        lineHeight: 36,
        letterSpacing: 3,
        textAlign: "center",
    },
    message: {
        marginTop: spacing.sm,
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 14,
        lineHeight: 20,
        textAlign: "center",
        maxWidth: 300,
    },
    title: {
        marginTop: spacing.lg,
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 22,
        lineHeight: 28,
        textAlign: "center",
    },
    subtitle: {
        marginTop: 2,
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 13,
        textAlign: "center",
    },
    hero: {
        width: "100%",
        marginBottom: spacing.lg,
    },
    statGrid: {
        width: "100%",
        flexDirection: "row",
        flexWrap: "wrap",
        gap: spacing.sm,
    },
    statCard: {
        flexGrow: 1,
        flexBasis: "30%",
        minWidth: 96,
        paddingVertical: spacing.md,
        paddingHorizontal: spacing.md,
        borderRadius: radii.card,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.card,
    },
    statValueRow: {
        flexDirection: "row",
        alignItems: "baseline",
        gap: 4,
    },
    statValue: {
        color: colors.text,
        fontFamily: fonts.display,
        fontSize: 26,
        lineHeight: 32,
    },
    statUnit: {
        color: colors.textMuted,
        fontFamily: fonts.labelStrong,
        fontSize: 12,
    },
    statLabel: {
        marginTop: 2,
        color: colors.textMuted,
        fontFamily: fonts.labelStrong,
        fontSize: 10,
        letterSpacing: 0.7,
        textTransform: "uppercase",
    },
    highlightList: {
        width: "100%",
        marginTop: spacing.lg,
        gap: spacing.sm,
    },
    highlightCard: {
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.md,
        padding: spacing.md,
        borderRadius: radii.card,
        borderWidth: 1,
        borderColor: colors.accentBorder,
        backgroundColor: colors.accentSoft,
    },
    highlightSuccess: {
        borderColor: colors.successBorder,
        backgroundColor: colors.successSoft,
    },
    highlightWarning: {
        borderColor: colors.warningBorder,
        backgroundColor: colors.warningSoft,
    },
    highlightIcon: {
        width: 40,
        height: 40,
        borderRadius: radii.pill,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.accentStrong,
    },
    highlightIconSuccess: {
        backgroundColor: colors.successSoft,
    },
    highlightIconWarning: {
        backgroundColor: colors.warningSoft,
    },
    highlightCopy: {
        flex: 1,
    },
    highlightKicker: {
        color: colors.accentSecondary,
        fontFamily: fonts.labelStrong,
        fontSize: 10,
        letterSpacing: 1.2,
        textTransform: "uppercase",
    },
    highlightTitle: {
        marginTop: 2,
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 16,
        lineHeight: 22,
    },
    highlightSubtitle: {
        marginTop: 1,
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 12,
        lineHeight: 17,
    },
    actions: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: spacing.sm,
        paddingHorizontal: spacing.lg,
        paddingTop: spacing.md,
        // paddingBottom comes from useBottomSafeInset at the call site.
        borderTopWidth: 1,
        borderTopColor: colors.border,
        backgroundColor: colors.background,
    },
    actionButton: {
        flexGrow: 1,
        flexBasis: "45%",
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: spacing.sm,
        // Large targets: this screen is often used with sweaty hands, outdoors.
        minHeight: 52,
        borderRadius: radii.button,
        borderWidth: 1,
        borderColor: colors.border,
    },
    actionPrimary: {
        backgroundColor: colors.accent,
        borderColor: colors.accent,
    },
    actionSecondary: {
        backgroundColor: colors.surface,
    },
    actionGhost: {
        backgroundColor: "transparent",
    },
    actionDisabled: {
        opacity: 0.5,
    },
    actionLabel: {
        color: colors.text,
        fontFamily: fonts.button,
        fontSize: 15,
    },
    actionLabelPrimary: {
        color: colors.onAccent,
    },
}));
