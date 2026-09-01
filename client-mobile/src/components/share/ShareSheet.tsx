import { Ionicons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
    ActivityIndicator,
    ScrollView,
    Text,
    TouchableOpacity,
    View,
    useWindowDimensions,
} from "react-native";
import type Svg from "react-native-svg";

import SequencedBottomSheetModal from "../ui/SequencedBottomSheetModal";
import ShareCard from "./ShareCard";
import type { SharePayload, ShareTemplate } from "./shareTypes";
import { shareCard } from "../../services/share/shareService";
import { useAuthStore } from "../../store/authStore";
import { colors, createThemedStyles, fonts, radii, spacing } from "../../styling/theme";
import { useThemeStore } from "../../store/themeStore";

export type ShareSheetProps = {
    visible: boolean;
    onClose: () => void;
    payload: SharePayload | null;
    /** Reported so the caller can raise its own toast. */
    onShared?: (medium: "image" | "text") => void;
    onError?: (message: string) => void;
};

/**
 * The share flow: pick a template, choose what goes on the card, then share.
 *
 * Tapping Share never shares immediately. The user sees the exact card that
 * will leave the app, and nothing appears on it that they did not select --
 * which matters most for the fields marked sensitive, which start off.
 */
export default function ShareSheet({
    visible,
    onClose,
    payload,
    onShared,
    onError,
}: ShareSheetProps) {
    useThemeStore((state) => state.scheme);
    const { width } = useWindowDimensions();
    const username = useAuthStore((state) => state.user?.username ?? null);
    const svgRef = useRef<Svg>(null);

    const [templateId, setTemplateId] = useState<string | null>(null);
    const [selectedFieldIds, setSelectedFieldIds] = useState<string[]>([]);
    const [isSharing, setIsSharing] = useState(false);

    // Reset whenever a different thing is being shared, so yesterday's
    // selection cannot leak onto today's card.
    useEffect(() => {
        if (!visible || !payload) {
            return;
        }

        const preferred = payload.defaultTemplateId
            && payload.templates.some((option) => option.id === payload.defaultTemplateId)
            ? payload.defaultTemplateId
            : null;
        setTemplateId(preferred ?? payload.templates[0]?.id ?? null);
        setSelectedFieldIds(
            payload.fields
                .filter(
                    (field) =>
                        !field.sensitive &&
                        payload.defaultFieldIds.includes(field.id)
                )
                .map((field) => field.id)
        );
    }, [payload, visible]);

    const template: ShareTemplate | null = useMemo(() => {
        if (!payload) return null;
        return (
            payload.templates.find((option) => option.id === templateId) ??
            payload.templates[0] ??
            null
        );
    }, [payload, templateId]);

    const selectedFields = useMemo(() => {
        if (!payload) return [];
        // Ordered by the payload, not by tap order: the card layout assumes a
        // stable priority, and a grid that reshuffles as you toggle is
        // disorienting.
        return payload.fields.filter((field) =>
            selectedFieldIds.includes(field.id)
        );
    }, [payload, selectedFieldIds]);

    const toggleField = useCallback((fieldId: string) => {
        setSelectedFieldIds((current) =>
            current.includes(fieldId)
                ? current.filter((id) => id !== fieldId)
                : [...current, fieldId]
        );
    }, []);

    const handleShare = useCallback(async () => {
        if (!payload || !template || isSharing) {
            return;
        }

        setIsSharing(true);
        try {
            const summaryLines = selectedFields.map(
                (field) =>
                    `${field.label}: ${field.value}${field.unit ? ` ${field.unit}` : ""}`
            );
            const result = await shareCard({
                svg: svgRef.current,
                fallbackText: [
                    payload.shareText,
                    ...summaryLines,
                    "",
                    "Tracked with Aurax Fit",
                ].join("\n"),
                dialogTitle: template.name,
            });

            if (result.ok) {
                onShared?.(result.medium);
                onClose();
                return;
            }

            if (result.reason === "failed") {
                onError?.("Could not open the share sheet. Please try again.");
            }
        } finally {
            setIsSharing(false);
        }
    }, [isSharing, onClose, onError, onShared, payload, selectedFields, template]);

    const previewSize = Math.min(width - spacing.xl * 4, 260);

    return (
        <SequencedBottomSheetModal
            visible={visible}
            onClose={onClose}
            sheetStyle={styles.sheet}
        >
            {(close) => (
                <>
                    <View style={styles.handle} />

                    <View style={styles.header}>
                        <View style={styles.headerCopy}>
                            <Text style={styles.title}>Share</Text>
                            <Text style={styles.subtitle}>
                                Pick a look, then choose what goes on it.
                            </Text>
                        </View>
                        <TouchableOpacity
                            accessibilityRole="button"
                            accessibilityLabel="Close share options"
                            style={styles.closeButton}
                            onPress={close}
                        >
                            <Ionicons name="close" size={20} color={colors.text} />
                        </TouchableOpacity>
                    </View>

                    {!payload || !template ? (
                        <View style={styles.emptyState}>
                            <Text style={styles.emptyText}>
                                There is nothing to share yet.
                            </Text>
                        </View>
                    ) : (
                        <ScrollView
                            style={styles.body}
                            contentContainerStyle={styles.bodyContent}
                            showsVerticalScrollIndicator={false}
                        >
                            <View style={styles.previewWrap}>
                                <ShareCard
                                    ref={svgRef}
                                    template={template}
                                    title={payload.title}
                                    subtitle={payload.subtitle}
                                    fields={selectedFields}
                                    routeSegments={payload.routeSegments ?? []}
                                    radar={payload.radar ?? null}
                                    recordLine={payload.recordLine ?? null}
                                    streakLine={payload.streakLine ?? null}
                                    handle={username}
                                    size={previewSize}
                                />
                            </View>

                            <Text style={styles.sectionLabel}>Style</Text>
                            <ScrollView
                                horizontal
                                showsHorizontalScrollIndicator={false}
                                contentContainerStyle={styles.templateRow}
                            >
                                {payload.templates.map((option) => {
                                    const isSelected = option.id === template.id;

                                    return (
                                        <TouchableOpacity
                                            key={option.id}
                                            accessibilityRole="button"
                                            accessibilityState={{ selected: isSelected }}
                                            activeOpacity={0.85}
                                            style={[
                                                styles.templateChip,
                                                isSelected && styles.templateChipSelected,
                                            ]}
                                            onPress={() => setTemplateId(option.id)}
                                        >
                                            <Text
                                                style={[
                                                    styles.templateName,
                                                    isSelected && styles.templateNameSelected,
                                                ]}
                                            >
                                                {option.name}
                                            </Text>
                                            <Text style={styles.templateDescription}>
                                                {option.description}
                                            </Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </ScrollView>

                            <Text style={styles.sectionLabel}>What to include</Text>
                            <View style={styles.fieldList}>
                                {payload.fields.map((field) => {
                                    const isSelected = selectedFieldIds.includes(field.id);

                                    return (
                                        <TouchableOpacity
                                            key={field.id}
                                            accessibilityRole="checkbox"
                                            accessibilityState={{ checked: isSelected }}
                                            accessibilityLabel={`${field.label}, ${field.value}${field.unit ? ` ${field.unit}` : ""}`}
                                            activeOpacity={0.85}
                                            style={[
                                                styles.fieldRow,
                                                isSelected && styles.fieldRowSelected,
                                            ]}
                                            onPress={() => toggleField(field.id)}
                                        >
                                            <View
                                                style={[
                                                    styles.checkbox,
                                                    isSelected && styles.checkboxSelected,
                                                ]}
                                            >
                                                {isSelected ? (
                                                    <Ionicons
                                                        name="checkmark"
                                                        size={14}
                                                        color={colors.onAccent}
                                                    />
                                                ) : null}
                                            </View>

                                            <View style={styles.fieldCopy}>
                                                <View style={styles.fieldLabelRow}>
                                                    <Text style={styles.fieldLabel}>
                                                        {field.label}
                                                    </Text>
                                                    {field.sensitive ? (
                                                        <View style={styles.privateTag}>
                                                            <Ionicons
                                                                name="lock-closed"
                                                                size={9}
                                                                color={colors.warning}
                                                            />
                                                            <Text style={styles.privateTagText}>
                                                                Private
                                                            </Text>
                                                        </View>
                                                    ) : null}
                                                </View>
                                                <Text style={styles.fieldValue}>
                                                    {field.unit
                                                        ? `${field.value} ${field.unit}`
                                                        : field.value}
                                                </Text>
                                            </View>
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>

                            {selectedFields.length === 0 ? (
                                <Text style={styles.hint}>
                                    Select at least one stat to put on the card.
                                </Text>
                            ) : null}
                        </ScrollView>
                    )}

                    <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel="Share to another app"
                        activeOpacity={0.88}
                        disabled={!payload || selectedFields.length === 0 || isSharing}
                        style={[
                            styles.shareButton,
                            (!payload || selectedFields.length === 0 || isSharing) &&
                                styles.shareButtonDisabled,
                        ]}
                        onPress={() => void handleShare()}
                    >
                        {isSharing ? (
                            <ActivityIndicator size="small" color={colors.onAccent} />
                        ) : (
                            <>
                                <Ionicons
                                    name="share-social-outline"
                                    size={18}
                                    color={colors.onAccent}
                                />
                                <Text style={styles.shareButtonText}>Share</Text>
                            </>
                        )}
                    </TouchableOpacity>
                </>
            )}
        </SequencedBottomSheetModal>
    );
}

const styles = createThemedStyles((colors) => ({
    sheet: {
        backgroundColor: colors.card,
        borderTopLeftRadius: radii.large,
        borderTopRightRadius: radii.large,
        borderWidth: 1,
        borderColor: colors.border,
        paddingHorizontal: spacing.lg,
        paddingTop: spacing.sm,
        paddingBottom: spacing.lg,
        maxHeight: "92%",
    },
    handle: {
        alignSelf: "center",
        width: 44,
        height: 4,
        borderRadius: radii.pill,
        backgroundColor: colors.borderStrong,
        marginBottom: spacing.md,
    },
    header: {
        flexDirection: "row",
        alignItems: "flex-start",
        justifyContent: "space-between",
        gap: spacing.md,
        marginBottom: spacing.md,
    },
    headerCopy: {
        flex: 1,
    },
    title: {
        color: colors.text,
        fontFamily: fonts.display,
        fontSize: 22,
        lineHeight: 28,
    },
    subtitle: {
        marginTop: 2,
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 13,
        lineHeight: 18,
    },
    closeButton: {
        width: 36,
        height: 36,
        borderRadius: radii.pill,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
    },
    body: {
        flexGrow: 0,
    },
    bodyContent: {
        paddingBottom: spacing.md,
    },
    previewWrap: {
        alignItems: "center",
        paddingVertical: spacing.sm,
    },
    sectionLabel: {
        marginTop: spacing.lg,
        marginBottom: spacing.sm,
        color: colors.textMuted,
        fontFamily: fonts.labelStrong,
        fontSize: 11,
        letterSpacing: 0.8,
        textTransform: "uppercase",
    },
    templateRow: {
        gap: spacing.sm,
        paddingRight: spacing.sm,
    },
    templateChip: {
        minWidth: 132,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.md,
        borderRadius: radii.card,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surface,
    },
    templateChipSelected: {
        borderColor: colors.accent,
        backgroundColor: colors.accentSoft,
    },
    templateName: {
        color: colors.text,
        fontFamily: fonts.labelStrong,
        fontSize: 14,
    },
    templateNameSelected: {
        color: colors.accentSecondary,
    },
    templateDescription: {
        marginTop: 2,
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 11,
        lineHeight: 15,
    },
    fieldList: {
        gap: spacing.sm,
    },
    fieldRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.md,
        // Comfortably above the 44pt minimum: this list is tapped repeatedly.
        minHeight: 56,
        paddingHorizontal: spacing.md,
        borderRadius: radii.card,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surface,
    },
    fieldRowSelected: {
        borderColor: colors.accentBorder,
        backgroundColor: colors.accentSoft,
    },
    checkbox: {
        width: 22,
        height: 22,
        borderRadius: 7,
        borderWidth: 1.5,
        borderColor: colors.borderStrong,
        alignItems: "center",
        justifyContent: "center",
    },
    checkboxSelected: {
        borderColor: colors.accent,
        backgroundColor: colors.accent,
    },
    fieldCopy: {
        flex: 1,
    },
    fieldLabelRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm,
    },
    fieldLabel: {
        color: colors.text,
        fontFamily: fonts.labelStrong,
        fontSize: 14,
    },
    privateTag: {
        flexDirection: "row",
        alignItems: "center",
        gap: 3,
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: radii.pill,
        backgroundColor: colors.warningSoft,
        borderWidth: 1,
        borderColor: colors.warningBorder,
    },
    privateTagText: {
        color: colors.warning,
        fontFamily: fonts.labelStrong,
        fontSize: 9,
        letterSpacing: 0.4,
    },
    fieldValue: {
        marginTop: 1,
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 12,
    },
    hint: {
        marginTop: spacing.md,
        color: colors.warning,
        fontFamily: fonts.body,
        fontSize: 12,
        textAlign: "center",
    },
    emptyState: {
        paddingVertical: spacing.xxxl,
        alignItems: "center",
    },
    emptyText: {
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 14,
    },
    shareButton: {
        marginTop: spacing.lg,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: spacing.sm,
        minHeight: 52,
        borderRadius: radii.button,
        backgroundColor: colors.accent,
    },
    shareButtonDisabled: {
        opacity: 0.5,
    },
    shareButtonText: {
        color: colors.onAccent,
        fontFamily: fonts.button,
        fontSize: 16,
    },
}));
