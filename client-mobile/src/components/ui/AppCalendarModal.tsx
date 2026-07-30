import React, { useMemo } from "react";
import { Modal, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { createThemedStyles, colors, fonts } from "../../styling/theme";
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
};

const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

const shiftToMonthStart = (date: Date) => new Date(date.getFullYear(), date.getMonth(), 1);

const formatMonthLabel = (date: Date) =>
    date.toLocaleDateString(undefined, {
        month: "long",
        year: "numeric",
    });

const getCalendarDays = (
    visibleMonth: Date,
    selectedDateKey?: string,
    highlightedDateKeys?: Iterable<string>
) => {
    const monthStart = shiftToMonthStart(visibleMonth);
    const gridStart = new Date(monthStart);
    gridStart.setDate(monthStart.getDate() - monthStart.getDay());
    const todayKey = getLocalDateKey();
    const highlightedDates = new Set(highlightedDateKeys ?? []);

    return Array.from({ length: 42 }, (_item, index) => {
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
            isHighlighted: isCurrentMonth && highlightedDates.has(dateKey),
        };
    });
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
}: AppCalendarModalProps) {
    const calendarDays = useMemo(
        () => getCalendarDays(visibleMonth, selectedDateKey, highlightedDateKeys),
        [highlightedDateKeys, selectedDateKey, visibleMonth]
    );

    return (
        <Modal
            visible={visible}
            transparent
            animationType="fade"
            statusBarTranslucent
            navigationBarTranslucent
            onRequestClose={onClose}
        >
            <View style={styles.calendarBackdrop}>
                <View style={styles.calendarCard}>
                    <View style={styles.calendarHeader}>
                        <View>
                            <Text style={styles.calendarEyebrow}>{eyebrow}</Text>
                            <Text style={styles.calendarTitle}>
                                {formatMonthLabel(visibleMonth)}
                            </Text>
                        </View>

                        <TouchableOpacity
                            accessibilityRole="button"
                            accessibilityLabel="Close calendar"
                            style={styles.calendarCloseBtn}
                            onPress={onClose}
                            activeOpacity={0.78}
                            hitSlop={{ top: 8, right: 8, bottom: 8, left: 8 }}
                        >
                            <Ionicons name="close" size={20} color={colors.accent} />
                        </TouchableOpacity>
                    </View>

                    <View style={styles.calendarControls}>
                        <TouchableOpacity
                            accessibilityRole="button"
                            accessibilityLabel="Previous month"
                            style={styles.calendarNavBtn}
                            onPress={onPreviousMonth}
                            activeOpacity={0.78}
                        >
                            <Ionicons name="chevron-back" size={18} color={colors.text} />
                        </TouchableOpacity>

                        <TouchableOpacity
                            accessibilityRole="button"
                            accessibilityLabel="Go to today"
                            style={styles.calendarTodayBtn}
                            onPress={onToday}
                            activeOpacity={0.82}
                        >
                            <Text style={styles.calendarTodayText}>Today</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            accessibilityRole="button"
                            accessibilityLabel="Next month"
                            style={styles.calendarNavBtn}
                            onPress={onNextMonth}
                            activeOpacity={0.78}
                        >
                            <Ionicons name="chevron-forward" size={18} color={colors.text} />
                        </TouchableOpacity>
                    </View>

                    <View style={styles.weekdayRow}>
                        {WEEKDAY_LABELS.map((weekday) => (
                            <Text key={weekday} style={styles.weekdayText}>
                                {weekday}
                            </Text>
                        ))}
                    </View>

                    <View style={styles.calendarGrid}>
                        {calendarDays.map((day) => (
                            <TouchableOpacity
                                key={day.dateKey}
                                accessibilityRole="button"
                                accessibilityLabel={`${selectLabel} ${day.dateKey}${day.isHighlighted ? ", logged" : ""}`}
                                activeOpacity={0.82}
                                disabled={!onSelectDate}
                                style={[
                                    styles.calendarDay,
                                    !day.isCurrentMonth && styles.calendarDayMuted,
                                ]}
                                onPress={() => onSelectDate?.(day.dateKey)}
                            >
                                <View
                                    style={[
                                        styles.calendarDayMarker,
                                        day.isToday && styles.calendarDayToday,
                                        day.isHighlighted && styles.calendarDayLogged,
                                        day.isSelected && styles.calendarDaySelected,
                                    ]}
                                >
                                    <Text
                                        style={[
                                            styles.calendarDayText,
                                            !day.isCurrentMonth && styles.calendarDayMutedText,
                                            day.isHighlighted && styles.calendarDayLoggedText,
                                            day.isSelected && styles.calendarDaySelectedText,
                                        ]}
                                        numberOfLines={1}
                                        adjustsFontSizeToFit
                                        minimumFontScale={0.75}
                                    >
                                        {day.dayNumber}
                                    </Text>
                                </View>
                            </TouchableOpacity>
                        ))}
                    </View>
                </View>
            </View>
        </Modal>
    );
}

const styles = createThemedStyles((themeColors) => ({
    calendarBackdrop: {
        flex: 1,
        justifyContent: "center",
        padding: 18,
        backgroundColor: themeColors.overlay,
    },
    calendarCard: {
        width: "100%",
        maxWidth: 560,
        alignSelf: "center",
        borderRadius: 20,
        padding: 16,
        backgroundColor: themeColors.card,
        borderWidth: 1,
        borderColor: themeColors.border,
    },
    calendarHeader: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
    },
    calendarEyebrow: {
        color: themeColors.textTertiary,
        fontFamily: fonts.labelStrong,
        fontSize: 10,
        lineHeight: 13,
        letterSpacing: 0.8,
        textTransform: "uppercase",
    },
    calendarTitle: {
        marginTop: 3,
        color: themeColors.text,
        fontFamily: fonts.heading,
        fontSize: 19,
        lineHeight: 25,
    },
    calendarCloseBtn: {
        width: 40,
        height: 40,
        borderRadius: 14,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: themeColors.accentSoft,
        borderWidth: 1,
        borderColor: themeColors.accentBorder,
        shadowColor: themeColors.accent,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.12,
        shadowRadius: 8,
        elevation: 2,
    },
    calendarControls: {
        marginTop: 16,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 10,
    },
    calendarNavBtn: {
        width: 38,
        height: 34,
        borderRadius: 12,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: themeColors.elevated,
        borderWidth: 1,
        borderColor: themeColors.border,
    },
    calendarTodayBtn: {
        minHeight: 34,
        borderRadius: 12,
        paddingHorizontal: 18,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: themeColors.accentSoft,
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
        marginTop: 16,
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
    calendarGrid: {
        marginTop: 8,
        flexDirection: "row",
        flexWrap: "wrap",
    },
    calendarDay: {
        width: "14.285%",
        minHeight: 40,
        alignItems: "center",
        justifyContent: "center",
    },
    calendarDayMarker: {
        width: 30,
        height: 30,
        borderRadius: 999,
        alignItems: "center",
        justifyContent: "center",
        borderWidth: 1,
        borderColor: "transparent",
    },
    calendarDayMuted: {
        opacity: 0.42,
    },
    calendarDayToday: {
        borderColor: themeColors.accentBorder,
        backgroundColor: themeColors.accentSoft,
    },
    calendarDayLogged: {
        backgroundColor: themeColors.accent,
        borderColor: themeColors.accent,
    },
    calendarDaySelected: {
        backgroundColor: themeColors.accent,
        borderColor: themeColors.accent,
    },
    calendarDayText: {
        color: themeColors.text,
        fontFamily: fonts.labelStrong,
        fontSize: 13,
        lineHeight: 17,
    },
    calendarDayMutedText: {
        color: themeColors.textMuted,
    },
    calendarDayLoggedText: {
        color: themeColors.onAccent,
    },
    calendarDaySelectedText: {
        color: themeColors.onAccent,
    },
}));
