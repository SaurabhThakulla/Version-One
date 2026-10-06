import React, { useMemo, useRef } from "react";
import { Modal, PanResponder, Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import Animated, { FadeIn, SlideInLeft, SlideInRight } from "react-native-reanimated";

import { createThemedStyles, colors, fonts } from "../../styling/theme";
import { useThemeStore } from "../../store/themeStore";
import { getLocalDateKey } from "../../utils/date";

type AppCalendarModalProps = {
    visible: boolean;
    eyebrow: string;
    visibleMonth: Date;
    selectedDateKey?: string;
    highlightedDateKeys?: Iterable<string>;
    onClose: () => void;
    onPreviousMonth: () => void;
    onNextMonth: () => void;
    onToday: () => void;
    onSelectDate?: (dateKey: string) => void;
    selectLabel?: string;
    /** Summary noun for highlighted days, e.g. "days logged" or "workouts". */
    summaryLabel?: string;
};

const WEEKDAY_LABELS = ["S", "M", "T", "W", "T", "F", "S"] as const;
const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const SWIPE_DISTANCE = 40;

const shiftToMonthStart = (date: Date) => new Date(date.getFullYear(), date.getMonth(), 1);

const formatMonthLabel = (date: Date) =>
    date.toLocaleDateString(undefined, { month: "long", year: "numeric" });

const tapFeedback = () => {
    void Haptics.selectionAsync().catch(() => undefined);
};

const getCalendarDays = (
    visibleMonth: Date,
    selectedDateKey: string | undefined,
    highlightedDates: Set<string>
) => {
    const monthStart = shiftToMonthStart(visibleMonth);
    const gridStart = new Date(monthStart);
    gridStart.setDate(monthStart.getDate() - monthStart.getDay());
    const todayKey = getLocalDateKey();

    // Only as many weeks as the month needs (4-6), so short months do not
    // carry a row of next-month days.
    const monthEnd = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + 1, 0);
    const cells = Math.ceil((monthStart.getDay() + monthEnd.getDate()) / 7) * 7;

    return Array.from({ length: cells }, (_item, index) => {
        const date = new Date(gridStart);
        date.setDate(gridStart.getDate() + index);
        const dateKey = getLocalDateKey(date);
        const isCurrentMonth = date.getMonth() === visibleMonth.getMonth()
            && date.getFullYear() === visibleMonth.getFullYear();

        return {
            dateKey,
            dayNumber: date.getDate(),
            isCurrentMonth,
            isSelected: dateKey === selectedDateKey,
            isToday: dateKey === todayKey,
            isFuture: dateKey > todayKey,
            isHighlighted: isCurrentMonth && highlightedDates.has(dateKey),
        };
    });
};

// Consecutive highlighted days ending today -- or yesterday, so a streak is not
// shown as broken just because today has not been logged yet.
const getCurrentStreak = (highlightedDates: Set<string>) => {
    const cursor = new Date();
    if (!highlightedDates.has(getLocalDateKey(cursor))) {
        cursor.setDate(cursor.getDate() - 1);
    }
    let streak = 0;
    while (highlightedDates.has(getLocalDateKey(cursor))) {
        streak += 1;
        cursor.setDate(cursor.getDate() - 1);
    }
    return streak;
};

export default function AppCalendarModal({
    visible,
    eyebrow,
    visibleMonth,
    selectedDateKey,
    highlightedDateKeys,
    onClose,
    onPreviousMonth,
    onNextMonth,
    onToday,
    onSelectDate,
    selectLabel = "Open date",
    summaryLabel = "days logged",
}: AppCalendarModalProps) {
    // Re-renders on theme change so the themed styles below are re-read.
    useThemeStore((state) => state.scheme);

    const highlightedDates = useMemo(
        () => new Set(highlightedDateKeys ?? []),
        [highlightedDateKeys]
    );
    const calendarDays = useMemo(
        () => getCalendarDays(visibleMonth, selectedDateKey, highlightedDates),
        [highlightedDates, selectedDateKey, visibleMonth]
    );

    const todayKey = getLocalDateKey();
    const monthKey = `${visibleMonth.getFullYear()}-${visibleMonth.getMonth()}`;
    const now = new Date();
    const isViewingCurrentMonth = visibleMonth.getFullYear() === now.getFullYear()
        && visibleMonth.getMonth() === now.getMonth();
    const isAwayFromToday = !isViewingCurrentMonth
        || (selectedDateKey !== undefined && selectedDateKey !== todayKey);

    const highlightedThisMonth = calendarDays.filter((day) => day.isHighlighted).length;
    const streak = isViewingCurrentMonth ? getCurrentStreak(highlightedDates) : 0;

    // Direction of the last month change, so the new month slides in from the
    // side the user swiped or tapped toward.
    const directionRef = useRef<1 | -1>(1);
    const goToMonth = (direction: 1 | -1) => {
        directionRef.current = direction;
        tapFeedback();
        if (direction === 1) onNextMonth();
        else onPreviousMonth();
    };
    const goToMonthRef = useRef(goToMonth);
    goToMonthRef.current = goToMonth;

    const swipe = useMemo(
        () =>
            PanResponder.create({
                // Horizontal drags only, so vertical scrolls and taps still work.
                onMoveShouldSetPanResponder: (_event, g) =>
                    Math.abs(g.dx) > 14 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
                onPanResponderRelease: (_event, g) => {
                    if (g.dx <= -SWIPE_DISTANCE) goToMonthRef.current(1);
                    else if (g.dx >= SWIPE_DISTANCE) goToMonthRef.current(-1);
                },
            }),
        []
    );

    const entering = (directionRef.current === 1 ? SlideInRight : SlideInLeft).duration(220);

    return (
        <Modal
            visible={visible}
            transparent
            animationType="fade"
            statusBarTranslucent
            navigationBarTranslucent
            onRequestClose={onClose}
        >
            {/* Tapping outside the card closes it. */}
            <Pressable style={styles.calendarBackdrop} onPress={onClose} accessibilityLabel="Close calendar">
                <Pressable style={styles.calendarCard} onPress={() => undefined}>
                    <View style={styles.calendarHeader}>
                        <Text style={styles.calendarEyebrow}>{eyebrow}</Text>
                        <Pressable
                            accessibilityRole="button"
                            accessibilityLabel="Close calendar"
                            style={({ pressed }) => [styles.calendarCloseBtn, pressed && styles.pressed]}
                            onPress={onClose}
                            hitSlop={8}
                        >
                            <Ionicons name="close" size={18} color={colors.text} />
                        </Pressable>
                    </View>

                    <View style={styles.monthRow}>
                        <Pressable
                            accessibilityRole="button"
                            accessibilityLabel="Previous month"
                            style={({ pressed }) => [styles.calendarNavBtn, pressed && styles.pressed]}
                            onPress={() => goToMonth(-1)}
                            hitSlop={6}
                        >
                            <Ionicons name="chevron-back" size={18} color={colors.text} />
                        </Pressable>

                        <Animated.Text key={monthKey} entering={FadeIn.duration(180)} style={styles.calendarTitle}>
                            {formatMonthLabel(visibleMonth)}
                        </Animated.Text>

                        <Pressable
                            accessibilityRole="button"
                            accessibilityLabel="Next month"
                            style={({ pressed }) => [styles.calendarNavBtn, pressed && styles.pressed]}
                            onPress={() => goToMonth(1)}
                            hitSlop={6}
                        >
                            <Ionicons name="chevron-forward" size={18} color={colors.text} />
                        </Pressable>
                    </View>

                    {/* What the month adds up to -- the streak is what brings
                        people back tomorrow. */}
                    <View style={styles.summaryRow}>
                        <View style={styles.summaryChip}>
                            <Ionicons name="checkmark-circle" size={14} color={colors.accent} />
                            <Text style={styles.summaryText}>
                                {highlightedThisMonth} {summaryLabel}
                            </Text>
                        </View>
                        {streak >= 2 ? (
                            <View style={styles.summaryChip}>
                                <Text style={styles.summaryText}>{streak}-day streak</Text>
                            </View>
                        ) : null}
                        <View style={styles.summarySpacer} />
                        {isAwayFromToday ? (
                            <Pressable
                                accessibilityRole="button"
                                accessibilityLabel="Go to today"
                                style={({ pressed }) => [styles.calendarTodayBtn, pressed && styles.pressed]}
                                onPress={() => {
                                    directionRef.current = visibleMonth > now ? -1 : 1;
                                    tapFeedback();
                                    onToday();
                                }}
                            >
                                <Ionicons name="today-outline" size={13} color={colors.accent} />
                                <Text style={styles.calendarTodayText}>Today</Text>
                            </Pressable>
                        ) : null}
                    </View>

                    <View style={styles.weekdayRow}>
                        {WEEKDAY_LABELS.map((weekday, index) => (
                            <Text
                                key={WEEKDAY_NAMES[index]}
                                accessibilityLabel={WEEKDAY_NAMES[index]}
                                style={[styles.weekdayText, (index === 0 || index === 6) && styles.weekendText]}
                            >
                                {weekday}
                            </Text>
                        ))}
                    </View>

                    <View {...swipe.panHandlers}>
                        <Animated.View key={monthKey} entering={entering} style={styles.calendarGrid}>
                            {calendarDays.map((day) => (
                                <Pressable
                                    key={day.dateKey}
                                    accessibilityRole="button"
                                    accessibilityLabel={`${selectLabel} ${day.dateKey}${day.isHighlighted ? ", logged" : ""}${day.isToday ? ", today" : ""}`}
                                    accessibilityState={{ selected: day.isSelected, disabled: !onSelectDate }}
                                    disabled={!onSelectDate}
                                    style={({ pressed }) => [
                                        styles.calendarDay,
                                        pressed && styles.calendarDayPressed,
                                    ]}
                                    onPress={() => {
                                        tapFeedback();
                                        onSelectDate?.(day.dateKey);
                                    }}
                                >
                                    <View
                                        style={[
                                            styles.calendarDayMarker,
                                            day.isToday && styles.calendarDayToday,
                                            day.isSelected && styles.calendarDaySelected,
                                        ]}
                                    >
                                        {/* Logged dot sits just above the number;
                                            white on the filled (selected) circle. */}
                                        <View
                                            style={[
                                                styles.calendarDayDot,
                                                day.isHighlighted && styles.calendarDayDotLogged,
                                                day.isHighlighted && day.isSelected && styles.calendarDayDotOnSelected,
                                            ]}
                                        />
                                        <Text
                                            style={[
                                                styles.calendarDayText,
                                                day.isFuture && styles.calendarDayFutureText,
                                                !day.isCurrentMonth && styles.calendarDayMutedText,
                                                day.isToday && styles.calendarDayTodayText,
                                                day.isSelected && styles.calendarDaySelectedText,
                                            ]}
                                            numberOfLines={1}
                                            adjustsFontSizeToFit
                                            minimumFontScale={0.75}
                                        >
                                            {day.dayNumber}
                                        </Text>
                                    </View>
                                </Pressable>
                            ))}
                        </Animated.View>
                    </View>

                    <View style={styles.legendRow}>
                        <View style={styles.legendItem}>
                            <View style={[styles.calendarDayDot, styles.calendarDayDotLogged]} />
                            <Text style={styles.legendText}>Logged</Text>
                        </View>
                        <View style={styles.legendItem}>
                            <View style={styles.legendTodayRing} />
                            <Text style={styles.legendText}>Today</Text>
                        </View>
                        {onSelectDate ? (
                            <View style={styles.legendItem}>
                                <View style={styles.legendSelected} />
                                <Text style={styles.legendText}>Selected</Text>
                            </View>
                        ) : null}
                        <Text style={styles.legendHint}>Swipe to change month</Text>
                    </View>
                </Pressable>
            </Pressable>
        </Modal>
    );
}

const styles = createThemedStyles((themeColors) => ({
    pressed: {
        opacity: 0.7,
        transform: [{ scale: 0.94 }],
    },
    calendarBackdrop: {
        flex: 1,
        justifyContent: "center",
        padding: 18,
        backgroundColor: themeColors.overlay,
    },
    calendarCard: {
        width: "100%",
        maxWidth: 480,
        alignSelf: "center",
        borderRadius: 24,
        padding: 16,
        paddingTop: 14,
        backgroundColor: themeColors.card,
        borderWidth: 1,
        borderColor: themeColors.border,
    },
    calendarHeader: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
    },
    calendarEyebrow: {
        color: themeColors.textTertiary,
        fontFamily: fonts.labelStrong,
        fontSize: 11,
        lineHeight: 14,
        letterSpacing: 0.8,
        textTransform: "uppercase",
    },
    calendarCloseBtn: {
        width: 32,
        height: 32,
        borderRadius: 16,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: themeColors.surfaceMuted,
    },
    monthRow: {
        marginTop: 10,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
    },
    calendarTitle: {
        flex: 1,
        textAlign: "center",
        color: themeColors.text,
        fontFamily: fonts.heading,
        fontSize: 20,
        lineHeight: 26,
    },
    calendarNavBtn: {
        width: 38,
        height: 38,
        borderRadius: 19,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: themeColors.elevated,
        borderWidth: 1,
        borderColor: themeColors.border,
    },
    summaryRow: {
        marginTop: 14,
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        minHeight: 30,
    },
    summaryChip: {
        flexDirection: "row",
        alignItems: "center",
        gap: 5,
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 999,
        backgroundColor: themeColors.accentSoft,
    },
    summaryText: {
        color: themeColors.accent,
        fontFamily: fonts.labelStrong,
        fontSize: 12,
        lineHeight: 15,
    },
    summarySpacer: {
        flex: 1,
    },
    calendarTodayBtn: {
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        minHeight: 30,
        borderRadius: 999,
        paddingHorizontal: 12,
        borderWidth: 1,
        borderColor: themeColors.accentBorder,
    },
    calendarTodayText: {
        color: themeColors.accent,
        fontFamily: fonts.labelStrong,
        fontSize: 12,
        lineHeight: 15,
    },
    weekdayRow: {
        marginTop: 14,
        flexDirection: "row",
    },
    weekdayText: {
        width: "14.285%",
        color: themeColors.textTertiary,
        fontFamily: fonts.labelStrong,
        fontSize: 11,
        lineHeight: 15,
        textAlign: "center",
    },
    weekendText: {
        color: themeColors.textMuted,
    },
    calendarGrid: {
        marginTop: 8,
        flexDirection: "row",
        flexWrap: "wrap",
        // Grid lines: the container draws the top/left edges, each day its
        // right/bottom, so every line is a single hairline.
        borderTopWidth: 1,
        borderLeftWidth: 1,
        borderColor: themeColors.border,
        borderRadius: 14,
        overflow: "hidden",
    },
    calendarDay: {
        width: "14.285%",
        aspectRatio: 1,
        maxHeight: 60,
        alignItems: "center",
        justifyContent: "center",
        borderRightWidth: 1,
        borderBottomWidth: 1,
        borderColor: themeColors.border,
    },
    calendarDayPressed: {
        backgroundColor: themeColors.surfaceMuted,
    },
    calendarDayMarker: {
        width: 36,
        height: 36,
        borderRadius: 18,
        alignItems: "center",
        justifyContent: "center",
        // Offsets the dot (4px + 1px gap) so the number stays centred.
        paddingBottom: 5,
        borderWidth: 1.5,
        borderColor: "transparent",
    },
    calendarDayToday: {
        borderColor: themeColors.accent,
    },
    calendarDaySelected: {
        backgroundColor: themeColors.accent,
        borderColor: themeColors.accent,
    },
    calendarDayText: {
        color: themeColors.text,
        fontFamily: fonts.labelStrong,
        fontSize: 14,
        lineHeight: 16,
    },
    calendarDayFutureText: {
        color: themeColors.textTertiary,
    },
    calendarDayMutedText: {
        color: themeColors.textMuted,
        opacity: 0.55,
    },
    calendarDayTodayText: {
        color: themeColors.accent,
    },
    calendarDaySelectedText: {
        color: themeColors.onAccent,
    },
    // Always rendered (transparent when not logged) so every number sits at
    // the same height; 1px gap to the number.
    calendarDayDot: {
        width: 4,
        height: 4,
        marginBottom: 1,
        borderRadius: 2,
        backgroundColor: "transparent",
    },
    calendarDayDotLogged: {
        backgroundColor: themeColors.accent,
    },
    calendarDayDotOnSelected: {
        backgroundColor: themeColors.onAccent,
    },
    legendRow: {
        marginTop: 12,
        flexDirection: "row",
        alignItems: "center",
        flexWrap: "wrap",
        gap: 14,
    },
    legendItem: {
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
    },
    legendTodayRing: {
        width: 10,
        height: 10,
        borderRadius: 5,
        borderWidth: 1.5,
        borderColor: themeColors.accent,
    },
    legendSelected: {
        width: 10,
        height: 10,
        borderRadius: 5,
        backgroundColor: themeColors.accent,
    },
    legendText: {
        color: themeColors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 11,
        lineHeight: 14,
    },
    legendHint: {
        marginLeft: "auto",
        color: themeColors.textMuted,
        fontFamily: fonts.body,
        fontSize: 11,
        lineHeight: 14,
    },
}));
