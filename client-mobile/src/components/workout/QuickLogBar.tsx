import React, { useDeferredValue, useEffect, useMemo, useState } from "react";
import {
    ActivityIndicator,
    Keyboard,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { colors, createThemedStyles, fonts, radii, spacing } from "../../styling/theme";
import { parseQuickLog, type QuickLogEntry } from "../../services/workout/quickLog/parseQuickLog";
import {
    matchExercise,
    searchExercisesForQuickLog,
    type ExerciseMatch,
    type PersonalAliases,
    type QuickLogCatalogItem,
    type QuickLogRoutineItem,
} from "../../services/workout/quickLog/matchExercise";
import {
    loadPersonalAliases,
    savePersonalAlias,
} from "../../services/workout/quickLog/personalAliases";

export type QuickLogOutcome =
    | { ok: true; summary: string; undo: () => Promise<void> }
    | { ok: false; error: string };

type Props = {
    routine: QuickLogRoutineItem[];
    catalog: QuickLogCatalogItem[];
    userId: string | undefined;
    disabled?: boolean;
    /**
     * Starts the box filled in -- a first workout's example line -- with the
     * keyboard up and the text selected, so sending logs it and typing replaces it.
     */
    initialText?: string;
    /** Applies one line to the workout, and hands back how to take it back. */
    onLog: (entry: QuickLogEntry, match: ExerciseMatch) => Promise<QuickLogOutcome>;
};

type Receipt = {
    id: string;
    entry: QuickLogEntry;
    match: ExerciseMatch;
    summary: string;
    undo: () => Promise<void>;
    /** Logged on a best guess between close names -- worth a second look. */
    guessed: boolean;
    changeOpen: boolean;
    search: string;
};

type PreviewLine = {
    key: string;
    title: string;
    detail: string;
    /** False when sending would leave this line in the box. */
    ready: boolean;
    guessed: boolean;
};

const PLACEHOLDER = "incline db press 3x10 20kg";

// Tapped into the box as a starting point; each shows one way of writing it.
const FORMAT_EXAMPLES = [
    { label: "Sets × reps", text: "bench 3x10 60kg" },
    { label: "Each set", text: "incline db press 12 10 8 with 20" },
    { label: "Weight per set", text: "squat 100kg 5, 110kg 3, 120kg 1" },
    { label: "Bodyweight", text: "pull ups 10 8 6" },
    { label: "Cardio", text: "treadmill 2 km 15 min" },
];

const formatNumber = (value: number) =>
    Number.isInteger(value) ? String(value) : value.toFixed(1).replace(/\.0$/, "");

/** "12 · 10 · 9 · 20 kg" -- what a line will log, in the order it will log it. */
function describeEntry(entry: QuickLogEntry, match: ExerciseMatch | null) {
    if (match?.trackingType === "cardio") {
        const parts = [
            entry.distanceKm !== null ? `${formatNumber(entry.distanceKm)} km` : null,
            entry.durationMinutes !== null ? `${formatNumber(entry.durationMinutes)} min` : null,
        ].filter(Boolean);
        return { detail: parts.join(" · ") || "Add a distance or time", ready: parts.length > 0 };
    }

    if (entry.sets.length === 0) {
        return { detail: "Add reps, like 3x10 or 12 10 8", ready: false };
    }

    const missingReps = entry.sets.some((set) => set.reps === null);
    // Reps left out are taken from the plan, which only an exercise already
    // in the workout has.
    if (missingReps && !match?.workoutExerciseId) {
        return { detail: "Add reps, like 3x10 or 12 10 8", ready: false };
    }

    const weights = entry.sets.map((set) => set.weightKg);
    const sameWeight = weights.every((weight) => weight === weights[0]);
    const reps = entry.sets.map((set) => (set.reps === null ? "plan" : String(set.reps)));

    if (!sameWeight) {
        return {
            detail: entry.sets
                .map((set) => `${set.weightKg === null ? "–" : formatNumber(set.weightKg)} kg × ${set.reps ?? "plan"}`)
                .join(" · "),
            ready: true,
        };
    }

    const weight = weights[0] === null
        ? match?.workoutExerciseId ? "planned weight" : "no weight"
        : weights[0] === 0
            ? "bodyweight"
            : `${formatNumber(weights[0]!)} kg`;
    const count = `${entry.sets.length} ${entry.sets.length === 1 ? "set" : "sets"}`;

    return { detail: `${count}: ${reps.join(" · ")} · ${weight}`, ready: true };
}

/**
 * "Quick log" on the running workout. Type what you did and send: every line
 * it can read is logged straight away, because the line already said what
 * happened -- there is nothing left to confirm.
 *
 * While typing, each line is previewed underneath exactly as it will be
 * logged, so a misread weight or exercise shows before sending rather than
 * after. Mistakes that still get through are fixed with Undo or Change on the
 * logged row; only a line that cannot be logged at all stays in the box.
 */
export default function QuickLogBar({ routine, catalog, userId, disabled, initialText, onLog }: Props) {
    const [text, setText] = useState(initialText ?? "");
    const [receipts, setReceipts] = useState<Receipt[]>([]);
    const [problems, setProblems] = useState<string[]>([]);
    const [busy, setBusy] = useState(false);
    const [focused, setFocused] = useState(false);
    const [showExamples, setShowExamples] = useState(false);
    const [aliases, setAliases] = useState<PersonalAliases>({});

    useEffect(() => {
        if (!userId) return;
        let cancelled = false;
        void loadPersonalAliases(userId).then((loaded) => {
            if (!cancelled) setAliases(loaded);
        });
        return () => {
            cancelled = true;
        };
    }, [userId]);

    const sources = useMemo(() => ({ routine, catalog, aliases }), [aliases, catalog, routine]);

    // Deferred so a long paste never makes the keyboard lag behind the preview.
    const deferredText = useDeferredValue(text);
    const preview = useMemo<PreviewLine[]>(() => (
        parseQuickLog(deferredText).slice(0, 6).map((entry, index) => {
            const result = entry.exerciseText ? matchExercise(entry.exerciseText, sources) : null;
            if (!result?.best) {
                return {
                    key: `${index}-${entry.raw}`,
                    title: entry.exerciseText ? `“${entry.exerciseText}”` : "Which exercise?",
                    detail: entry.exerciseText ? "No exercise found by that name" : "Start the line with the exercise",
                    ready: false,
                    guessed: false,
                };
            }
            const { detail, ready } = describeEntry(entry, result.best);
            return {
                key: `${index}-${entry.raw}`,
                title: result.best.name,
                detail,
                ready,
                guessed: !result.confident,
            };
        })
    ), [deferredText, sources]);

    const handleSend = async () => {
        const entries = parseQuickLog(text);
        if (entries.length === 0 || busy) {
            return;
        }

        Keyboard.dismiss();
        setBusy(true);
        setShowExamples(false);

        const logged: Receipt[] = [];
        const nextProblems: string[] = [];
        const keptLines: string[] = [];

        // One at a time: a line that adds an exercise has to land before a
        // later line naming it can find it in the workout.
        for (const [index, entry] of entries.entries()) {
            const result = entry.exerciseText
                ? matchExercise(entry.exerciseText, sources)
                : null;

            if (!result?.best) {
                keptLines.push(entry.raw);
                nextProblems.push(
                    entry.exerciseText
                        ? `Couldn't find an exercise called “${entry.exerciseText}”.`
                        : `Which exercise was “${entry.raw}”?`
                );
                continue;
            }

            const outcome = await onLog(entry, result.best);
            if (!outcome.ok) {
                keptLines.push(entry.raw);
                nextProblems.push(outcome.error);
                continue;
            }

            logged.push({
                id: `${Date.now()}-${index}`,
                entry,
                match: result.best,
                summary: outcome.summary,
                undo: outcome.undo,
                guessed: !result.confident,
                changeOpen: false,
                search: entry.exerciseText,
            });
        }

        setReceipts(logged);
        setProblems(nextProblems);
        // Only what could not be logged stays, so it can be fixed and resent.
        setText(keptLines.join("\n"));
        setBusy(false);
    };

    const updateReceipt = (id: string, patch: Partial<Receipt>) => {
        setReceipts((current) => current.map((item) => (item.id === id ? { ...item, ...patch } : item)));
    };

    const handleUndo = async (receipt: Receipt) => {
        setBusy(true);
        await receipt.undo();
        setReceipts((current) => current.filter((item) => item.id !== receipt.id));
        setBusy(false);
    };

    // Re-logs the same line as another exercise, and remembers the choice so
    // these words mean that exercise from now on.
    const handleChange = async (receipt: Receipt, match: ExerciseMatch) => {
        if (match.key === receipt.match.key) {
            updateReceipt(receipt.id, { changeOpen: false });
            return;
        }

        setBusy(true);
        await receipt.undo();
        const outcome = await onLog(receipt.entry, match);

        if (outcome.ok) {
            updateReceipt(receipt.id, {
                match,
                summary: outcome.summary,
                undo: outcome.undo,
                guessed: false,
                changeOpen: false,
            });
            if (userId && receipt.entry.exerciseText) {
                const next = await savePersonalAlias(userId, aliases, receipt.entry.exerciseText, {
                    catalogId: match.catalogId,
                    title: match.name,
                });
                setAliases(next);
            }
        } else {
            setReceipts((current) => current.filter((item) => item.id !== receipt.id));
            setProblems([outcome.error]);
            setText((current) => (current ? `${current}\n${receipt.entry.raw}` : receipt.entry.raw));
        }
        setBusy(false);
    };

    const insertExample = (example: string) => {
        setText((current) => (current.trim() ? `${current.replace(/\s+$/, "")}\n${example}` : example));
        setProblems([]);
    };

    const canSend = Boolean(text.trim()) && !disabled && !busy;
    const readyCount = preview.filter((line) => line.ready).length;

    return (
        <View style={styles.card}>
            <View style={styles.headerRow}>
                <View style={styles.headerIcon}>
                    <Ionicons name="flash" size={14} color={colors.accent} />
                </View>
                <View style={styles.headerCopy}>
                    <Text style={styles.title}>Quick log</Text>
                    <Text style={styles.subtitle} numberOfLines={1}>
                        Type sets, reps and weight · one exercise per line
                    </Text>
                </View>
                <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel={showExamples ? "Hide examples" : "Show examples"}
                    hitSlop={8}
                    style={[styles.helpBtn, showExamples && styles.helpBtnActive]}
                    onPress={() => setShowExamples((current) => !current)}
                >
                    <Ionicons
                        name={showExamples ? "close" : "help"}
                        size={15}
                        color={showExamples ? colors.onAccent : colors.textMuted}
                    />
                </TouchableOpacity>
            </View>

            {showExamples ? (
                <View style={styles.examples}>
                    {FORMAT_EXAMPLES.map((example) => (
                        <TouchableOpacity
                            key={example.label}
                            style={styles.exampleChip}
                            activeOpacity={0.85}
                            onPress={() => insertExample(example.text)}
                            accessibilityLabel={`Use example: ${example.text}`}
                        >
                            <Text style={styles.exampleLabel}>{example.label}</Text>
                            <Text style={styles.exampleText} numberOfLines={1}>
                                {example.text}
                            </Text>
                        </TouchableOpacity>
                    ))}
                </View>
            ) : null}

            <View style={[styles.composer, focused && styles.composerFocused]}>
                <TextInput
                    value={text}
                    onChangeText={(value) => {
                        setText(value);
                        if (problems.length > 0) setProblems([]);
                    }}
                    onFocus={() => setFocused(true)}
                    onBlur={() => setFocused(false)}
                    placeholder={PLACEHOLDER}
                    placeholderTextColor={colors.textMuted}
                    style={styles.input}
                    multiline
                    autoCapitalize="none"
                    autoCorrect={false}
                    editable={!disabled && !busy}
                    autoFocus={Boolean(initialText)}
                    selectTextOnFocus={Boolean(initialText)}
                    accessibilityLabel="Quick log what you did"
                />
                {text ? (
                    <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel="Clear"
                        hitSlop={8}
                        style={styles.clearBtn}
                        onPress={() => {
                            setText("");
                            setProblems([]);
                        }}
                        disabled={busy}
                    >
                        <Ionicons name="close-circle" size={18} color={colors.textMuted} />
                    </TouchableOpacity>
                ) : null}
                <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel="Log it"
                    activeOpacity={0.85}
                    style={[styles.sendBtn, !canSend && styles.sendBtnDisabled]}
                    onPress={() => void handleSend()}
                    disabled={!canSend}
                >
                    {busy ? (
                        <ActivityIndicator color={colors.onAccent} size="small" />
                    ) : (
                        <Ionicons name="arrow-up" size={18} color={colors.onAccent} />
                    )}
                </TouchableOpacity>
            </View>

            {preview.length > 0 && !busy ? (
                <View style={styles.preview}>
                    {preview.map((line) => (
                        <View key={line.key} style={styles.previewRow}>
                            <Ionicons
                                name={line.ready ? "checkmark-circle-outline" : "alert-circle-outline"}
                                size={16}
                                color={line.ready ? colors.accent : colors.warning}
                                style={styles.previewIcon}
                            />
                            <View style={styles.previewCopy}>
                                <Text style={styles.previewTitle} numberOfLines={1}>
                                    {line.title}
                                    {line.guessed ? <Text style={styles.previewGuess}>  best match</Text> : null}
                                </Text>
                                <Text
                                    style={[styles.previewDetail, !line.ready && styles.previewDetailWarn]}
                                    numberOfLines={2}
                                >
                                    {line.detail}
                                </Text>
                            </View>
                        </View>
                    ))}
                    {preview.length > 1 ? (
                        <Text style={styles.previewFooter}>
                            {readyCount === preview.length
                                ? `All ${preview.length} ready to log`
                                : `${readyCount} of ${preview.length} ready · the rest stay here to fix`}
                        </Text>
                    ) : null}
                </View>
            ) : null}

            {problems.map((problem, index) => (
                <View key={`${index}-${problem}`} style={styles.problemRow}>
                    <Ionicons name="alert-circle" size={15} color={colors.danger} />
                    <Text style={styles.problemText}>{problem}</Text>
                </View>
            ))}

            {receipts.map((receipt) => {
                const searchResults = receipt.changeOpen && receipt.search.trim()
                    ? searchExercisesForQuickLog(receipt.search, sources)
                    : [];

                return (
                    <View key={receipt.id} style={styles.receipt}>
                        <View style={styles.receiptRow}>
                            <View style={styles.receiptIcon}>
                                <Ionicons name="checkmark" size={14} color={colors.success} />
                            </View>
                            <View style={styles.receiptCopy}>
                                <Text style={styles.receiptText} numberOfLines={2}>
                                    {receipt.summary}
                                </Text>
                                {receipt.guessed ? (
                                    <Text style={styles.receiptHint} numberOfLines={1}>
                                        Best match for “{receipt.entry.exerciseText}”
                                    </Text>
                                ) : null}
                            </View>
                        </View>
                        <View style={styles.receiptActions}>
                            <TouchableOpacity
                                accessibilityRole="button"
                                accessibilityLabel={`Change exercise for ${receipt.match.name}`}
                                style={[styles.pillBtn, receipt.changeOpen && styles.pillBtnActive]}
                                disabled={busy}
                                onPress={() => updateReceipt(receipt.id, { changeOpen: !receipt.changeOpen })}
                            >
                                <Ionicons
                                    name="swap-horizontal"
                                    size={13}
                                    color={receipt.changeOpen ? colors.onAccent : colors.accent}
                                />
                                <Text style={[styles.pillText, receipt.changeOpen && styles.pillTextActive]}>
                                    Change
                                </Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                accessibilityRole="button"
                                accessibilityLabel={`Undo ${receipt.summary}`}
                                style={styles.pillBtn}
                                disabled={busy}
                                onPress={() => void handleUndo(receipt)}
                            >
                                <Ionicons name="arrow-undo" size={13} color={colors.accent} />
                                <Text style={styles.pillText}>Undo</Text>
                            </TouchableOpacity>
                        </View>

                        {receipt.changeOpen ? (
                            <View style={styles.searchBlock}>
                                <View style={styles.searchField}>
                                    <Ionicons name="search" size={15} color={colors.textMuted} />
                                    <TextInput
                                        value={receipt.search}
                                        onChangeText={(value) => updateReceipt(receipt.id, { search: value })}
                                        placeholder="Search exercises"
                                        placeholderTextColor={colors.textMuted}
                                        style={styles.searchInput}
                                        autoCapitalize="none"
                                        autoCorrect={false}
                                        autoFocus
                                    />
                                </View>
                                {receipt.search.trim() && searchResults.length === 0 ? (
                                    <Text style={styles.problemText}>No exercise matches that.</Text>
                                ) : null}
                                {searchResults.map((result) => (
                                    <TouchableOpacity
                                        key={result.key}
                                        style={styles.searchRow}
                                        activeOpacity={0.8}
                                        disabled={busy}
                                        onPress={() => void handleChange(receipt, result)}
                                    >
                                        <Text style={styles.searchRowText} numberOfLines={1}>
                                            {result.name}
                                        </Text>
                                        {result.key === receipt.match.key ? (
                                            <Ionicons name="checkmark" size={16} color={colors.accent} />
                                        ) : result.workoutExerciseId ? (
                                            <Text style={styles.searchRowTag}>In workout</Text>
                                        ) : null}
                                    </TouchableOpacity>
                                ))}
                            </View>
                        ) : null}
                    </View>
                );
            })}
        </View>
    );
}

const styles = createThemedStyles((colors) => ({
    card: {
        // No side margin: the workout list already pads its content, so the
        // card runs the same width as the exercises under it.
        marginTop: spacing.md,
        marginBottom: spacing.sm,
        padding: spacing.md,
        borderRadius: radii.large,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.card,
        gap: spacing.md,
    },
    headerRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm,
    },
    headerIcon: {
        width: 30,
        height: 30,
        borderRadius: 15,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.accentSoft,
    },
    headerCopy: {
        flex: 1,
        gap: 1,
    },
    title: {
        fontFamily: fonts.heading,
        fontSize: 15,
        color: colors.text,
    },
    subtitle: {
        fontFamily: fonts.body,
        fontSize: 12,
        color: colors.textMuted,
    },
    helpBtn: {
        width: 28,
        height: 28,
        borderRadius: 14,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.surfaceMuted,
    },
    helpBtnActive: {
        backgroundColor: colors.accent,
    },
    examples: {
        gap: 6,
    },
    exampleChip: {
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm,
        paddingHorizontal: spacing.md,
        paddingVertical: 8,
        borderRadius: radii.input,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.elevated,
    },
    exampleLabel: {
        width: 98,
        fontFamily: fonts.label,
        fontSize: 12,
        color: colors.textMuted,
    },
    exampleText: {
        flex: 1,
        fontFamily: fonts.labelStrong,
        fontSize: 13,
        color: colors.text,
    },
    composer: {
        flexDirection: "row",
        alignItems: "flex-end",
        gap: spacing.sm,
        paddingLeft: spacing.md,
        paddingRight: 5,
        paddingVertical: 5,
        borderRadius: radii.large,
        borderWidth: 1.5,
        borderColor: colors.border,
        backgroundColor: colors.surface,
    },
    composerFocused: {
        borderColor: colors.accent,
    },
    input: {
        flex: 1,
        minHeight: 38,
        maxHeight: 132,
        paddingTop: 9,
        paddingBottom: 9,
        color: colors.text,
        fontFamily: fonts.body,
        fontSize: 15,
    },
    clearBtn: {
        height: 38,
        justifyContent: "center",
    },
    sendBtn: {
        width: 38,
        height: 38,
        borderRadius: 19,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.accent,
    },
    sendBtnDisabled: {
        backgroundColor: colors.surfaceMuted,
    },
    preview: {
        gap: spacing.sm,
        paddingHorizontal: 2,
    },
    previewRow: {
        flexDirection: "row",
        alignItems: "flex-start",
        gap: spacing.sm,
    },
    previewIcon: {
        marginTop: 1,
    },
    previewCopy: {
        flex: 1,
        gap: 1,
    },
    previewTitle: {
        fontFamily: fonts.labelStrong,
        fontSize: 13,
        color: colors.text,
    },
    previewGuess: {
        fontFamily: fonts.body,
        fontSize: 11,
        color: colors.textMuted,
    },
    previewDetail: {
        fontFamily: fonts.body,
        fontSize: 12,
        color: colors.textSecondary,
    },
    previewDetailWarn: {
        color: colors.warning,
    },
    previewFooter: {
        fontFamily: fonts.body,
        fontSize: 11,
        color: colors.textMuted,
    },
    problemRow: {
        flexDirection: "row",
        alignItems: "flex-start",
        gap: 6,
    },
    problemText: {
        flex: 1,
        fontFamily: fonts.body,
        fontSize: 12,
        color: colors.danger,
    },
    receipt: {
        padding: spacing.md,
        borderRadius: radii.input,
        backgroundColor: colors.elevated,
        gap: spacing.sm,
    },
    receiptRow: {
        flexDirection: "row",
        alignItems: "flex-start",
        gap: spacing.sm,
    },
    receiptIcon: {
        width: 22,
        height: 22,
        borderRadius: 11,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.surfaceMuted,
    },
    receiptCopy: {
        flex: 1,
        gap: 2,
    },
    receiptText: {
        fontFamily: fonts.label,
        fontSize: 13,
        lineHeight: 18,
        color: colors.text,
    },
    receiptHint: {
        fontFamily: fonts.body,
        fontSize: 11,
        color: colors.textMuted,
    },
    receiptActions: {
        flexDirection: "row",
        gap: spacing.sm,
        paddingLeft: 30,
    },
    pillBtn: {
        flexDirection: "row",
        alignItems: "center",
        gap: 5,
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: radii.pill,
        borderWidth: 1,
        borderColor: colors.accent,
    },
    pillBtnActive: {
        backgroundColor: colors.accent,
    },
    pillText: {
        fontFamily: fonts.label,
        fontSize: 12,
        color: colors.accent,
    },
    pillTextActive: {
        color: colors.onAccent,
    },
    searchBlock: {
        gap: 4,
        paddingLeft: 30,
    },
    searchField: {
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm,
        height: 38,
        paddingHorizontal: spacing.md,
        borderRadius: radii.small,
        backgroundColor: colors.surfaceMuted,
    },
    searchInput: {
        flex: 1,
        color: colors.text,
        fontFamily: fonts.body,
        fontSize: 14,
    },
    searchRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm,
        paddingVertical: 9,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
    },
    searchRowText: {
        flex: 1,
        fontFamily: fonts.body,
        fontSize: 14,
        color: colors.text,
    },
    searchRowTag: {
        fontFamily: fonts.label,
        fontSize: 11,
        color: colors.accent,
    },
}));
