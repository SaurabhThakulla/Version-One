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
import CheckerSvg, { Pattern, Rect } from "react-native-svg";

import SequencedBottomSheetModal from "../ui/SequencedBottomSheetModal";
import ShareCard from "./ShareCard";
import type { SharePayload, ShareTemplate } from "./shareTypes";
import {
    exportCardImage,
    getStoryTargets,
    rasteriseCard,
    saveToLibrary,
    shareCard,
    shareFile,
    shareToStory,
    type StoryTargetId,
} from "../../services/share/shareService";
import { GIF_SIZE, buildRouteGif } from "../../services/share/shareGif";
import { useAuthStore } from "../../store/authStore";
import { colors, createThemedStyles, fonts, radii, spacing } from "../../styling/theme";
import { useThemeStore } from "../../store/themeStore";

/**
 * What leaves the app.
 *
 * A GIF is only offered where there is a route to animate. On a card whose
 * layout is a stat block, an animated version would be the same picture
 * twenty-two times over -- a bigger file saying nothing extra.
 */
export type ShareFormat = "image" | "gif";

export type ShareSheetProps = {
    visible: boolean;
    onClose: () => void;
    payload: SharePayload | null;
    /** Reported so the caller can raise its own toast. */
    onShared?: (medium: "image" | "gif" | "text") => void;
    onSaved?: (medium: ShareFormat) => void;
    onError?: (message: string) => void;
    /**
     * Save-only mode: no field picker and no Share button. The card carries
     * the payload's default (non-sensitive) fields.
     */
    downloadOnly?: boolean;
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
    onSaved,
    onError,
    downloadOnly = false,
}: ShareSheetProps) {
    useThemeStore((state) => state.scheme);
    const { width } = useWindowDimensions();
    const username = useAuthStore((state) => state.user?.username ?? null);
    const svgRef = useRef<Svg>(null);

    const [templateId, setTemplateId] = useState<string | null>(null);
    const [selectedFieldIds, setSelectedFieldIds] = useState<string[]>([]);
    const [isSharing, setIsSharing] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [format, setFormat] = useState<ShareFormat>("image");
    /*
     * How much of the route the card is drawing right now.
     *
     * Held in state rather than passed straight down because the GIF export
     * drives it: each frame is the real card re-rendered at a new value and
     * rasterised. Outside an export it sits at 1 and the card is the finished
     * one.
     */
    const [captureProgress, setCaptureProgress] = useState(1);
    const [gifProgress, setGifProgress] = useState(0);
    const [storyTargets, setStoryTargets] = useState<StoryTargetId[]>([]);
    const [storySharing, setStorySharing] = useState<StoryTargetId | null>(null);

    // Checked on every open: the user may have installed Instagram since.
    useEffect(() => {
        if (!visible || downloadOnly) {
            return;
        }

        let cancelled = false;
        void getStoryTargets().then((targets) => {
            if (!cancelled) setStoryTargets(targets);
        });

        return () => {
            cancelled = true;
        };
    }, [downloadOnly, visible]);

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

    /** A GIF needs a route with enough of it to be worth animating. */
    const canAnimate = useMemo(() => {
        // GIF has no partial transparency, so a see-through sticker stays a PNG.
        if (template?.layout !== "route" || template.transparent) {
            return false;
        }

        return (payload?.routeSegments ?? []).some(
            (segment) => segment.length > 1
        );
    }, [payload?.routeSegments, template?.layout]);

    // A template switch can take the route away underneath a chosen format.
    useEffect(() => {
        if (!canAnimate) {
            setFormat("image");
        }
    }, [canAnimate]);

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

    /**
     * One frame of the animation.
     *
     * Setting state and rasterising in the same tick would capture the previous
     * frame: React has not committed the new geometry yet, and the native SVG
     * view has not laid it out. Two animation frames is the cheapest wait that
     * reliably clears both.
     */
    const captureFrame = useCallback(async (progress: number) => {
        await new Promise<void>((resolve) => {
            setCaptureProgress(progress);
            requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
        });

        return rasteriseCard(svgRef.current, GIF_SIZE);
    }, []);

    /** Builds whichever file the chosen format needs, or null if it could not. */
    const exportFile = useCallback(async () => {
        if (format !== "gif") {
            const uri = await exportCardImage(svgRef.current);
            return uri ? { uri, mimeType: "image/png", uti: "public.png" } : null;
        }

        setGifProgress(0);

        try {
            const result = await buildRouteGif({
                captureFrame,
                onProgress: (completed, total) =>
                    setGifProgress(completed / total),
            });

            return result.ok
                ? {
                      uri: result.uri,
                      mimeType: "image/gif",
                      uti: "com.compuserve.gif",
                  }
                : null;
        } finally {
            // Whatever happened, the preview goes back to the finished route.
            setCaptureProgress(1);
            setGifProgress(0);
        }
    }, [captureFrame, format]);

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
            const fallbackText = [
                payload.shareText,
                ...summaryLines,
                "",
                "Tracked with Aurax Fit",
            ].join("\n");

            const exported = await exportFile();

            // Nothing to attach. The text summary is still worth sending, and
            // is what shareCard would have fallen back to anyway.
            const result = exported
                ? await shareFile({
                      uri: exported.uri,
                      mimeType: exported.mimeType,
                      uti: exported.uti,
                      medium: format === "gif" ? "gif" : "image",
                      fallbackText,
                      dialogTitle: template.name,
                  })
                : await shareCard({
                      svg: svgRef.current,
                      fallbackText,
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
    }, [
        exportFile,
        format,
        isSharing,
        onClose,
        onError,
        onShared,
        payload,
        selectedFields,
        template,
    ]);

    /**
     * Saves the card to the photo library.
     *
     * A separate button rather than a share target, because "keep this" and
     * "send this" are different intentions and the share sheet answers the
     * second one badly -- saving is buried behind a grid of chat apps, and some
     * targets flatten a GIF into a still on the way through.
     */
    const handleSave = useCallback(async () => {
        if (!payload || isSharing || isSaving) {
            return;
        }

        setIsSaving(true);
        try {
            const exported = await exportFile();

            if (!exported) {
                onError?.("Could not build the card. Please try again.");
                return;
            }

            const result = await saveToLibrary(exported.uri);

            if (result.ok) {
                onSaved?.(format === "gif" ? "gif" : "image");
                return;
            }

            onError?.(
                result.reason === "denied"
                    ? "Allow photo access to save cards to your gallery."
                    : "Could not save the card. Please try again."
            );
        } finally {
            setIsSaving(false);
        }
    }, [exportFile, format, isSaving, isSharing, onError, onSaved, payload]);

    /**
     * Sends the still card to a Stories composer as a sticker.
     *
     * Always the PNG, even with GIF selected: Stories stickers are images, and
     * this is the only path that keeps the transparent templates see-through.
     */
    const handleStory = useCallback(async (target: StoryTargetId) => {
        if (!payload || isBusy(isSharing, isSaving, storySharing)) {
            return;
        }

        setStorySharing(target);
        try {
            const uri = await exportCardImage(svgRef.current);
            const opened = uri ? await shareToStory(target, uri) : false;

            if (!opened) {
                onError?.(`Could not open ${STORY_LABELS[target]}. Please try again.`);
                return;
            }

            onShared?.("image");
            onClose();
        } finally {
            setStorySharing(null);
        }
    }, [isSaving, isSharing, onClose, onError, onShared, payload, storySharing]);

    const busy = isBusy(isSharing, isSaving, storySharing);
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
                            <Text style={styles.title}>
                                {downloadOnly ? "Download" : "Share"}
                            </Text>
                            <Text style={styles.subtitle}>
                                {!downloadOnly
                                    ? "Pick a look, then choose what goes on it."
                                    : (payload?.templates.length ?? 0) > 1
                                        ? "Pick a look, then save it."
                                        : "Save it to your photos."}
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
                                {template.transparent ? (
                                    // Shows the card is see-through, so the
                                    // exported PNG's empty areas are no surprise.
                                    <CheckerSvg
                                        width={previewSize}
                                        height={previewSize}
                                        style={styles.checker}
                                    >
                                        <Pattern
                                            id="checker"
                                            width={16}
                                            height={16}
                                            patternUnits="userSpaceOnUse"
                                        >
                                            <Rect width={16} height={16} fill={colors.surface} />
                                            <Rect width={8} height={8} fill={colors.surfaceMuted} />
                                            <Rect x={8} y={8} width={8} height={8} fill={colors.surfaceMuted} />
                                        </Pattern>
                                        <Rect
                                            width={previewSize}
                                            height={previewSize}
                                            fill="url(#checker)"
                                        />
                                    </CheckerSvg>
                                ) : null}
                                <ShareCard
                                    ref={svgRef}
                                    template={template}
                                    title={payload.title}
                                    subtitle={payload.subtitle}
                                    fields={selectedFields}
                                    routeSegments={payload.routeSegments ?? []}
                                    routeProgress={captureProgress}
                                    radar={payload.radar ?? null}
                                    recordLine={payload.recordLine ?? null}
                                    streakLine={payload.streakLine ?? null}
                                    handle={username}
                                    size={previewSize}
                                />
                            </View>

                            {payload.templates.length > 1 ? (
                            <>
                            <Text style={styles.sectionLabel}>Style</Text>
                            <ScrollView
                                horizontal
                                scrollEnabled={!downloadOnly}
                                showsHorizontalScrollIndicator={false}
                                contentContainerStyle={[
                                    styles.templateRow,
                                    downloadOnly && styles.templateRowFill,
                                ]}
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
                                                downloadOnly && styles.templateChipEqual,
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
                                            {downloadOnly ? null : (
                                                <Text style={styles.templateDescription}>
                                                    {option.description}
                                                </Text>
                                            )}
                                        </TouchableOpacity>
                                    );
                                })}
                            </ScrollView>
                            </>
                            ) : null}

                            {downloadOnly ? null : (
                            <>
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
                            </>
                            )}
                        </ScrollView>
                    )}

                    {canAnimate ? (
                        <View style={styles.formatRow}>
                            {(["image", "gif"] as const).map((option) => {
                                const isActive = option === format;

                                return (
                                    <TouchableOpacity
                                        key={option}
                                        accessibilityRole="button"
                                        accessibilityState={{ selected: isActive }}
                                        accessibilityLabel={
                                            option === "gif"
                                                ? "Share as an animated GIF"
                                                : "Share as a still image"
                                        }
                                        activeOpacity={0.85}
                                        disabled={busy}
                                        style={[
                                            styles.formatOption,
                                            isActive && styles.formatOptionActive,
                                        ]}
                                        onPress={() => setFormat(option)}
                                    >
                                        <Ionicons
                                            name={
                                                option === "gif"
                                                    ? "play-circle-outline"
                                                    : "image-outline"
                                            }
                                            size={15}
                                            color={
                                                isActive
                                                    ? colors.onAccent
                                                    : colors.textMuted
                                            }
                                        />
                                        <Text
                                            style={[
                                                styles.formatLabel,
                                                isActive && styles.formatLabelActive,
                                            ]}
                                        >
                                            {option === "gif" ? "GIF" : "Image"}
                                        </Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>
                    ) : null}

                    {gifProgress > 0 ? (
                        // Drawing the frames takes seconds, not milliseconds. A
                        // bare spinner for that long reads as a hang.
                        <View style={styles.gifProgressTrack}>
                            <View
                                style={[
                                    styles.gifProgressFill,
                                    { width: `${Math.round(gifProgress * 100)}%` },
                                ]}
                            />
                        </View>
                    ) : null}

                    {!downloadOnly && storyTargets.length > 0 ? (
                        <View style={styles.storyRow}>
                            {storyTargets.map((target) => (
                                <TouchableOpacity
                                    key={target}
                                    accessibilityRole="button"
                                    accessibilityLabel={`Share to ${STORY_LABELS[target]}`}
                                    activeOpacity={0.88}
                                    disabled={!payload || selectedFields.length === 0 || busy}
                                    style={[
                                        styles.storyButton,
                                        (!payload || selectedFields.length === 0 || busy) &&
                                            styles.shareButtonDisabled,
                                    ]}
                                    onPress={() => void handleStory(target)}
                                >
                                    {storySharing === target ? (
                                        <ActivityIndicator size="small" color={colors.text} />
                                    ) : (
                                        <>
                                            <Ionicons
                                                name={
                                                    target === "instagram"
                                                        ? "logo-instagram"
                                                        : "logo-facebook"
                                                }
                                                size={18}
                                                color={colors.text}
                                            />
                                            <Text style={styles.saveButtonText}>
                                                {STORY_LABELS[target]}
                                            </Text>
                                        </>
                                    )}
                                </TouchableOpacity>
                            ))}
                        </View>
                    ) : null}

                    <View style={styles.actionRow}>
                        <TouchableOpacity
                            accessibilityRole="button"
                            accessibilityLabel={
                                format === "gif"
                                    ? "Save the GIF to your photos"
                                    : "Save the image to your photos"
                            }
                            activeOpacity={0.88}
                            disabled={
                                !payload ||
                                selectedFields.length === 0 ||
                                busy
                            }
                            style={[
                                styles.saveButton,
                                downloadOnly && styles.shareButtonGrow,
                                (!payload ||
                                    selectedFields.length === 0 ||
                                    busy) &&
                                    styles.shareButtonDisabled,
                            ]}
                            onPress={() => void handleSave()}
                        >
                            {isSaving ? (
                                <ActivityIndicator size="small" color={colors.text} />
                            ) : (
                                <>
                                    <Ionicons
                                        name="download-outline"
                                        size={18}
                                        color={colors.text}
                                    />
                                    <Text style={styles.saveButtonText}>
                                        {downloadOnly ? "Download" : "Save"}
                                    </Text>
                                </>
                            )}
                        </TouchableOpacity>

                    {downloadOnly ? null : (
                    <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel="Share to another app"
                        activeOpacity={0.88}
                        disabled={
                            !payload ||
                            selectedFields.length === 0 ||
                            busy
                        }
                        style={[
                            styles.shareButton,
                            styles.shareButtonGrow,
                            (!payload ||
                                selectedFields.length === 0 ||
                                busy) &&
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
                    )}
                    </View>
                </>
            )}
        </SequencedBottomSheetModal>
    );
}

const STORY_LABELS: Record<StoryTargetId, string> = {
    instagram: "Instagram Story",
    facebook: "Facebook Story",
};

function isBusy(
    isSharing: boolean,
    isSaving: boolean,
    storySharing: StoryTargetId | null
): boolean {
    return isSharing || isSaving || storySharing !== null;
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
        justifyContent: "center",
        paddingVertical: spacing.sm,
    },
    checker: {
        position: "absolute",
        borderRadius: radii.card,
        overflow: "hidden",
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
    // Download-only sheet: chips split the row evenly instead of scrolling.
    templateRowFill: {
        flexGrow: 1,
        paddingRight: 0,
    },
    templateChipEqual: {
        flex: 1,
        minWidth: 0,
        alignItems: "center",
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
    formatRow: {
        marginTop: spacing.lg,
        flexDirection: "row",
        alignSelf: "center",
        gap: spacing.xs,
        padding: spacing.xs,
        borderRadius: radii.pill,
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
    },
    formatOption: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 5,
        minHeight: 34,
        paddingHorizontal: spacing.md,
        borderRadius: radii.pill,
    },
    formatOptionActive: {
        backgroundColor: colors.accent,
    },
    formatLabel: {
        color: colors.textMuted,
        fontFamily: fonts.labelStrong,
        fontSize: 12,
        letterSpacing: 0.8,
    },
    formatLabelActive: {
        color: colors.onAccent,
    },
    gifProgressTrack: {
        marginTop: spacing.md,
        height: 4,
        borderRadius: radii.pill,
        overflow: "hidden",
        backgroundColor: colors.surfaceMuted,
    },
    gifProgressFill: {
        height: "100%",
        borderRadius: radii.pill,
        backgroundColor: colors.accent,
    },
    storyRow: {
        marginTop: spacing.lg,
        flexDirection: "row",
        gap: spacing.sm,
    },
    storyButton: {
        flex: 1,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: spacing.sm,
        minHeight: 48,
        paddingHorizontal: spacing.md,
        borderRadius: radii.button,
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
    },
    actionRow: {
        flexDirection: "row",
        alignItems: "stretch",
        gap: spacing.sm,
    },
    saveButton: {
        marginTop: spacing.lg,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: spacing.sm,
        minHeight: 52,
        paddingHorizontal: spacing.lg,
        borderRadius: radii.button,
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
    },
    saveButtonText: {
        color: colors.text,
        fontFamily: fonts.button,
        fontSize: 15,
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
    shareButtonGrow: {
        flex: 1,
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
