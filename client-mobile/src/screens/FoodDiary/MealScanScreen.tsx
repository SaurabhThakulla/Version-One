import React, { useCallback, useRef, useState } from "react";
import {
    ActivityIndicator,
    Linking,
    Modal,
    Pressable,
    ScrollView,
    StatusBar,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useIsFocused } from "@react-navigation/native";
import { CameraView, useCameraPermissions } from "expo-camera";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import axios from "axios";
import { ArrowLeft, Camera, ImageIcon, RefreshCw, Sparkles } from "lucide-react-native";

import { FoodDiaryMeal } from "../../api/foodDiary";
import {
    MealScanResult,
    MealScanUsage,
    scanMeal,
} from "../../api/mealScan";
import { useAddFoodDiaryMealMutation } from "../../hooks/mutations/useFoodDiaryMutation";
import { useAuthStore } from "../../store/authStore";
import { RootStackParamList } from "../../types/types";
import { getLocalDateKey } from "../../utils/date";
import {
    colors,
    createThemedStyles,
    fonts,
    radii,
    spacing,
    type,
} from "../../styling/theme";

type Props = NativeStackScreenProps<RootStackParamList, "MealScanScreen">;
type MealType = FoodDiaryMeal["mealType"];
type PendingScanImage = {
    base64: string;
    mimeType: string;
};

const MEAL_OPTIONS: Array<{ key: MealType; label: string }> = [
    { key: "breakfast", label: "Breakfast" },
    { key: "lunch", label: "Lunch" },
    { key: "dinner", label: "Dinner" },
    { key: "snack", label: "Snack" },
];

const getTodayKey = getLocalDateKey;

const round = (value: number) => Math.round(value);
const formatKcal = (value: number) => `${round(value).toLocaleString()} kcal`;
const formatGram = (value: number) => `${round(value)}g`;
const formatMg = (value: number) => `${round(value)}mg`;

const getNextLocalMidnight = () => {
    const resetDate = new Date();
    resetDate.setHours(24, 0, 0, 0);
    return resetDate;
};

const getResetDate = (resetAt?: string) => {
    if (resetAt) {
        const resetDate = new Date(resetAt);
        if (Number.isFinite(resetDate.getTime()) && resetDate.getTime() > Date.now()) {
            return resetDate;
        }
    }

    return getNextLocalMidnight();
};

const formatResetCountdown = (resetDate: Date) => {
    const diffMs = Math.max(0, resetDate.getTime() - Date.now());
    const totalMinutes = Math.max(1, Math.ceil(diffMs / 60000));
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;

    if (hours >= 24) {
        const days = Math.floor(hours / 24);
        const remainingHours = hours % 24;
        return remainingHours > 0 ? `${days}d ${remainingHours}h left` : `${days}d left`;
    }

    if (hours > 0) {
        return minutes > 0 ? `${hours}h ${minutes}m left` : `${hours}h left`;
    }

    return `${totalMinutes}m left`;
};

const formatResetTime = (resetDate: Date) =>
    resetDate.toLocaleTimeString(undefined, {
        hour: "numeric",
        minute: "2-digit",
    });

const getUsageLabel = (usage: MealScanUsage | null) => {
    if (!usage) return "";

    const resetDate = getResetDate(usage.resetAt);
    const resetLabel = `Resets at ${formatResetTime(resetDate)} - ${formatResetCountdown(resetDate)}`;

    return ` - ${usage.remaining} scans left today - ${resetLabel}`;
};

// A scan only counts as usable food when at least one item carries macros; the
// backend returns a single zeroed "unknown" item when no food is recognised.
const hasFood = (result: MealScanResult) =>
    result.items.some(
        (item) =>
            item.calories > 0 || item.protein > 0 || item.carbs > 0 || item.fat > 0
    );

// Meal photos are downscaled + recompressed before upload. A full-resolution
// base64 image is several MB, which slows the upload and can blow past the
// server's 20s AI timeout (surfacing as "failed to scan meal"). ~1024px wide at
// 0.6 JPEG keeps it to a few hundred KB while staying readable for the model.
const MAX_SCAN_IMAGE_WIDTH = 1024;
const SCAN_IMAGE_COMPRESSION = 0.6;

async function compressForScan(uri: string, sourceWidth?: number): Promise<string> {
    const context = ImageManipulator.manipulate(uri);
    if (!sourceWidth || sourceWidth > MAX_SCAN_IMAGE_WIDTH) {
        context.resize({ width: MAX_SCAN_IMAGE_WIDTH });
    }
    const rendered = await context.renderAsync();
    const output = await rendered.saveAsync({
        compress: SCAN_IMAGE_COMPRESSION,
        format: SaveFormat.JPEG,
        base64: true,
    });

    if (!output.base64) {
        throw new Error("Image processing returned no data");
    }

    return output.base64;
}

const getErrorMessage = (error: unknown) => {
    if (axios.isAxiosError<{ message?: string }>(error)) {
        if (!error.response) {
            return "Network error. Check your connection and try again.";
        }

        if (error.response.status === 403) {
            return "Meal scan is a premium feature. Upgrade to analyse meal photos.";
        }

        return error.response.data?.message ?? "Could not analyse this meal. Please try again.";
    }

    return "Something went wrong. Please try again.";
};

export default function MealScanScreen({ navigation, route }: Props) {
    const { mealType, diaryDate } = route.params ?? {};
    const resolvedDate = diaryDate ?? getTodayKey();
    const isFocused = useIsFocused();
    const token = useAuthStore((state) => state.accessToken);
    const [permission, requestPermission] = useCameraPermissions();
    const addMealMutation = useAddFoodDiaryMealMutation(resolvedDate);

    const cameraRef = useRef<CameraView>(null);
    // Synchronous lock so a double tap can't fire two captures before re-render.
    const lockRef = useRef(false);
    const [isWorking, setIsWorking] = useState(false);
    const [workingLabel, setWorkingLabel] = useState("Analysing your meal…");
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [result, setResult] = useState<MealScanResult | null>(null);
    const [usage, setUsage] = useState<MealScanUsage | null>(null);
    const [pendingScanImage, setPendingScanImage] = useState<PendingScanImage | null>(null);
    const [aiHint, setAiHint] = useState("");
    // Meal is known up-front when launched from a meal context; otherwise the user
    // picks it on the result sheet before logging.
    const [selectedMeal, setSelectedMeal] = useState<MealType | null>(mealType ?? null);
    const [isAdding, setIsAdding] = useState(false);
    const [addError, setAddError] = useState<string | null>(null);

    const resetScanner = useCallback(() => {
        lockRef.current = false;
        setIsWorking(false);
        setErrorMessage(null);
        setResult(null);
        setUsage(null);
        setPendingScanImage(null);
        setAiHint("");
        setSelectedMeal(mealType ?? null);
        setIsAdding(false);
        setAddError(null);
    }, [mealType]);

    // Sends a base64 image to the AI scan endpoint and holds the parsed result.
    const runScan = useCallback(
        async (base64: string, mimeType: string, userHint?: string) => {
            if (!token) {
                lockRef.current = false;
                setIsWorking(false);
                setErrorMessage("Your session expired. Please sign in again.");
                return;
            }

            setWorkingLabel("Analysing your meal…");
            setIsWorking(true);
            setErrorMessage(null);

            try {
                const trimmedHint = userHint?.trim() ?? "";
                const response = await scanMeal(token, {
                    image: base64,
                    mimeType,
                    ...(trimmedHint ? { userHint: trimmedHint } : {}),
                });
                setResult(response.data.result);
                setUsage(response.data.usage);
            } catch (error) {
                setErrorMessage(getErrorMessage(error));
            } finally {
                lockRef.current = false;
                setIsWorking(false);
            }
        },
        [token]
    );

    const holdPreparedImageForHint = useCallback((base64: string, mimeType: string) => {
        setAiHint("");
        setPendingScanImage({ base64, mimeType });
        setIsWorking(false);
    }, []);

    const handleCloseHintPrompt = useCallback(() => {
        setPendingScanImage(null);
        setAiHint("");
        lockRef.current = false;
    }, []);

    const handleRunPendingScan = useCallback(
        async (shouldUseHint: boolean) => {
            if (!pendingScanImage) {
                return;
            }

            const scanImage = pendingScanImage;
            const hint = shouldUseHint ? aiHint : "";
            setPendingScanImage(null);
            await runScan(scanImage.base64, scanImage.mimeType, hint);
        },
        [aiHint, pendingScanImage, runScan]
    );

    const handleCapture = useCallback(async () => {
        if (lockRef.current || !cameraRef.current) {
            return;
        }

        lockRef.current = true;
        setWorkingLabel("Capturing photo…");
        setIsWorking(true);

        try {
            const photo = await cameraRef.current.takePictureAsync({ quality: 0.7 });

            if (!photo?.uri) {
                throw new Error("Capture returned no image data");
            }

            setWorkingLabel("Preparing photo…");
            const base64 = await compressForScan(photo.uri, photo.width);
            holdPreparedImageForHint(base64, "image/jpeg");
        } catch (error) {
            lockRef.current = false;
            setIsWorking(false);
            setErrorMessage("Could not capture the photo. Please try again.");
        }
    }, [holdPreparedImageForHint]);

    const handlePickFromLibrary = useCallback(async () => {
        if (lockRef.current) {
            return;
        }

        lockRef.current = true;

        try {
            const ImagePicker = await import("expo-image-picker");

            const libraryPermission = await ImagePicker.requestMediaLibraryPermissionsAsync();
            if (!libraryPermission.granted) {
                lockRef.current = false;
                setErrorMessage("Allow photo library access to analyse a saved meal photo.");
                return;
            }

            const picked = await ImagePicker.launchImageLibraryAsync({
                mediaTypes: ImagePicker.MediaTypeOptions.Images,
                quality: 1,
            });

            const asset = picked.canceled ? undefined : picked.assets?.[0];
            if (!asset?.uri) {
                lockRef.current = false;
                return;
            }

            setWorkingLabel("Preparing photo…");
            setIsWorking(true);
            const base64 = await compressForScan(asset.uri, asset.width);
            holdPreparedImageForHint(base64, "image/jpeg");
        } catch (error) {
            lockRef.current = false;
            setIsWorking(false);
            setErrorMessage("Could not open your photo library. Please try again.");
        }
    }, [holdPreparedImageForHint]);

    // Logs each detected item as its own diary entry under the chosen meal, then
    // returns to wherever the user came from (the diary query refreshes on its own).
    const handleAddToDiary = useCallback(async () => {
        if (!result || !selectedMeal) {
            return;
        }

        const foodItems = result.items.filter(
            (item) =>
                item.calories > 0 || item.protein > 0 || item.carbs > 0 || item.fat > 0
        );
        if (foodItems.length === 0) {
            return;
        }

        setIsAdding(true);
        setAddError(null);

        try {
            for (const item of foodItems) {
                await addMealMutation.mutateAsync({
                    name: item.quantity ? `${item.name} (${item.quantity})` : item.name,
                    calories: round(item.calories),
                    proteinGrams: round(item.protein),
                    carbsGrams: round(item.carbs),
                    fatGrams: round(item.fat),
                    saturatedFatGrams: item.saturatedFat === undefined ? undefined : round(item.saturatedFat),
                    transFatGrams: item.transFat === undefined ? undefined : round(item.transFat),
                    cholesterolMg: item.cholesterol === undefined ? undefined : round(item.cholesterol),
                    date: resolvedDate,
                    mealType: selectedMeal,
                });
            }

            navigation.goBack();
        } catch (error) {
            setIsAdding(false);
            setAddError("Could not add the meal to your diary. Please try again.");
        }
    }, [addMealMutation, navigation, resolvedDate, result, selectedMeal]);

    const renderHeader = (title: string) => (
        <View style={styles.header}>
            <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Go back"
                hitSlop={8}
                style={styles.headerIconButton}
                onPress={() => navigation.goBack()}
            >
                <ArrowLeft color={colors.text} size={19} />
            </TouchableOpacity>
            <View style={styles.headerCopy}>
                <Text style={styles.headerEyebrow}>Nutrition log</Text>
                <Text style={styles.headerTitle}>{title}</Text>
            </View>
        </View>
    );

    // Permission still resolving on first mount.
    if (!permission) {
        return (
            <SafeAreaView style={styles.container}>
                <StatusBar barStyle="light-content" backgroundColor={colors.background} />
                {renderHeader("Scan meal")}
                <View style={styles.centerContent}>
                    <ActivityIndicator color={colors.accent} />
                </View>
            </SafeAreaView>
        );
    }

    // Permission not yet granted: ask, or guide to settings if blocked.
    if (!permission.granted) {
        return (
            <SafeAreaView style={styles.container}>
                <StatusBar barStyle="light-content" backgroundColor={colors.background} />
                {renderHeader("Scan meal")}
                <View style={styles.centerContent}>
                    <View style={styles.iconBadge}>
                        <Camera color={colors.accent} size={30} />
                    </View>
                    <Text style={styles.stateTitle}>Camera access needed</Text>
                    <Text style={styles.stateText}>
                        AURA needs your camera to photograph meals and estimate their nutrition.
                    </Text>
                    <TouchableOpacity
                        style={styles.primaryButton}
                        activeOpacity={0.88}
                        onPress={() => {
                            if (permission.canAskAgain) {
                                void requestPermission();
                            } else {
                                void Linking.openSettings();
                            }
                        }}
                    >
                        <Text style={styles.primaryButtonText}>
                            {permission.canAskAgain ? "Allow camera" : "Open settings"}
                        </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={styles.secondaryButton}
                        activeOpacity={0.88}
                        onPress={() => void handlePickFromLibrary()}
                    >
                        <ImageIcon color={colors.accent} size={16} />
                        <Text style={styles.secondaryButtonText}>Choose from library</Text>
                    </TouchableOpacity>
                </View>
            </SafeAreaView>
        );
    }

    const showResult = result !== null;

    return (
        <SafeAreaView style={styles.container} edges={["top"]}>
            <StatusBar barStyle="light-content" backgroundColor="#000000" />
            {renderHeader("Scan meal")}

            <View style={styles.cameraWrap}>
                {isFocused ? (
                    <CameraView ref={cameraRef} style={StyleSheet.absoluteFill} facing="back" />
                ) : null}

                <View style={styles.overlay} pointerEvents="none">
                    <View style={styles.reticle}>
                        <Sparkles color={colors.accentSecondary} size={44} strokeWidth={1.5} />
                    </View>
                </View>

                {isWorking ? (
                    <View style={styles.statusOverlay}>
                        <ActivityIndicator color={colors.accent} size="large" />
                        <Text style={styles.statusOverlayText}>{workingLabel}</Text>
                    </View>
                ) : null}

                {errorMessage ? (
                    <View style={styles.statusOverlay}>
                        <Text style={styles.errorTitle}>Scan failed</Text>
                        <Text style={styles.errorText}>{errorMessage}</Text>
                        <TouchableOpacity
                            style={styles.primaryButton}
                            activeOpacity={0.88}
                            onPress={resetScanner}
                        >
                            <RefreshCw color={colors.onAccent} size={16} />
                            <Text style={styles.primaryButtonText}>Try again</Text>
                        </TouchableOpacity>
                    </View>
                ) : null}
            </View>

            {!isWorking && !errorMessage && !showResult ? (
                <View style={styles.capturePanel}>
                    <View style={styles.controls}>
                        <TouchableOpacity
                            style={styles.libraryButton}
                            activeOpacity={0.88}
                            onPress={() => void handlePickFromLibrary()}
                        >
                            <ImageIcon color={colors.text} size={20} />
                        </TouchableOpacity>

                        <TouchableOpacity
                            accessibilityRole="button"
                            accessibilityLabel="Capture meal photo"
                            style={styles.shutterButton}
                            activeOpacity={0.85}
                            onPress={() => void handleCapture()}
                        >
                            <View style={styles.shutterInner} />
                        </TouchableOpacity>

                        {/* Spacer to keep the shutter centred opposite the library button. */}
                        <View style={styles.controlSpacer} />
                    </View>
                </View>
            ) : (
                <View style={styles.footer}>
                    <Text style={styles.footerText}>
                        {isWorking
                            ? "Hold steady…"
                            : "Fill the frame with your meal, then capture for an AI estimate."}
                    </Text>
                </View>
            )}

            <Modal
                visible={pendingScanImage !== null}
                transparent
                animationType="slide"
                onRequestClose={handleCloseHintPrompt}
            >
                <View style={styles.sheetBackdrop}>
                    <Pressable style={StyleSheet.absoluteFill} onPress={handleCloseHintPrompt} />
                    <View style={styles.sheet}>
                        <View style={styles.sheetHandle} />
                        <Text style={styles.sheetEyebrow}>Optional context</Text>
                        <Text style={styles.sheetTitle}>Add a note for AI?</Text>
                        <TextInput
                            value={aiHint}
                            onChangeText={setAiHint}
                            placeholder="2 rotis, dal, paneer, homemade..."
                            placeholderTextColor={colors.textMuted}
                            style={styles.aiHintInput}
                            multiline
                            maxLength={500}
                            textAlignVertical="top"
                        />
                        <View style={styles.hintActionRow}>
                            <TouchableOpacity
                                style={styles.hintSkipButton}
                                activeOpacity={0.88}
                                onPress={() => void handleRunPendingScan(false)}
                            >
                                <Text style={styles.hintSkipButtonText}>Skip</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[styles.primaryButton, styles.hintPrimaryButton]}
                                activeOpacity={0.88}
                                onPress={() => void handleRunPendingScan(true)}
                            >
                                <Text style={styles.primaryButtonText}>Analyse</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>

            <Modal
                visible={showResult}
                transparent
                animationType="slide"
                onRequestClose={resetScanner}
            >
                <View style={styles.sheetBackdrop}>
                    <Pressable style={StyleSheet.absoluteFill} onPress={resetScanner} />
                    <View style={styles.sheet}>
                        <View style={styles.sheetHandle} />
                        <Text style={styles.sheetEyebrow}>
                            AI estimate{getUsageLabel(usage)}
                        </Text>
                        <Text style={styles.sheetTitle}>
                            {result && hasFood(result) ? "Detected in your meal" : "No food detected"}
                        </Text>

                        {result && !hasFood(result) ? (
                            <Text style={styles.notesText}>
                                {result.notes?.trim()
                                    ? result.notes
                                    : "We couldn't recognise any food. Try a clearer, well-lit photo."}
                            </Text>
                        ) : null}

                        {result && hasFood(result) ? (
                            <>
                                <ScrollView
                                    style={styles.itemsScroll}
                                    contentContainerStyle={styles.itemsContent}
                                    showsVerticalScrollIndicator={false}
                                >
                                    {result.items.map((item, index) => (
                                        <View key={`${item.name}-${index}`} style={styles.itemRow}>
                                            <View style={styles.itemInfo}>
                                                <Text style={styles.itemName} numberOfLines={1}>
                                                    {item.name}
                                                </Text>
                                                {item.quantity ? (
                                                    <Text style={styles.itemQuantity}>{item.quantity}</Text>
                                                ) : null}
                                                <View style={styles.itemMacroGrid}>
                                                    <View style={styles.itemMacroPill}>
                                                        <Text style={styles.itemMacroLabel}>P</Text>
                                                        <Text style={styles.itemMacroValue}>{formatGram(item.protein)}</Text>
                                                    </View>
                                                    <View style={styles.itemMacroPill}>
                                                        <Text style={styles.itemMacroLabel}>C</Text>
                                                        <Text style={styles.itemMacroValue}>{formatGram(item.carbs)}</Text>
                                                    </View>
                                                    <View style={styles.itemMacroPill}>
                                                        <Text style={styles.itemMacroLabel}>F</Text>
                                                        <Text style={styles.itemMacroValue}>{formatGram(item.fat)}</Text>
                                                    </View>
                                                    {item.saturatedFat !== undefined ? (
                                                        <View style={styles.itemMacroPill}>
                                                            <Text style={styles.itemMacroLabel}>Sat</Text>
                                                            <Text style={styles.itemMacroValue}>{formatGram(item.saturatedFat)}</Text>
                                                        </View>
                                                    ) : null}
                                                    {item.transFat !== undefined ? (
                                                        <View style={styles.itemMacroPill}>
                                                            <Text style={styles.itemMacroLabel}>Trans</Text>
                                                            <Text style={styles.itemMacroValue}>{formatGram(item.transFat)}</Text>
                                                        </View>
                                                    ) : null}
                                                    {item.cholesterol !== undefined ? (
                                                        <View style={styles.itemMacroPill}>
                                                            <Text style={styles.itemMacroLabel}>Chol</Text>
                                                            <Text style={styles.itemMacroValue}>{formatMg(item.cholesterol)}</Text>
                                                        </View>
                                                    ) : null}
                                                </View>
                                            </View>
                                            <Text style={styles.itemCalories}>
                                                {formatKcal(item.calories)}
                                            </Text>
                                        </View>
                                    ))}
                                </ScrollView>

                                {result.notes?.trim() ? (
                                    <Text style={styles.notesText}>{result.notes}</Text>
                                ) : null}

                                <View style={styles.totalCard}>
                                    <View>
                                        <Text style={styles.totalsLabel}>Estimated total</Text>
                                        <Text style={styles.totalCalories}>{formatKcal(result.totals.calories)}</Text>
                                    </View>
                                    <View style={styles.totalMacroGrid}>
                                        <View style={styles.totalMacroPill}>
                                            <Text style={styles.macroLabel}>Protein</Text>
                                            <Text style={styles.macroValue}>{formatGram(result.totals.protein)}</Text>
                                        </View>
                                        <View style={styles.totalMacroPill}>
                                            <Text style={styles.macroLabel}>Carbs</Text>
                                            <Text style={styles.macroValue}>{formatGram(result.totals.carbs)}</Text>
                                        </View>
                                        <View style={styles.totalMacroPill}>
                                            <Text style={styles.macroLabel}>Fat</Text>
                                            <Text style={styles.macroValue}>{formatGram(result.totals.fat)}</Text>
                                        </View>
                                        {result.totals.saturatedFat !== undefined ? (
                                            <View style={styles.totalMacroPill}>
                                                <Text style={styles.macroLabel}>Sat fat</Text>
                                                <Text style={styles.macroValue}>{formatGram(result.totals.saturatedFat)}</Text>
                                            </View>
                                        ) : null}
                                        {result.totals.transFat !== undefined ? (
                                            <View style={styles.totalMacroPill}>
                                                <Text style={styles.macroLabel}>Trans</Text>
                                                <Text style={styles.macroValue}>{formatGram(result.totals.transFat)}</Text>
                                            </View>
                                        ) : null}
                                        {result.totals.cholesterol !== undefined ? (
                                            <View style={styles.totalMacroPill}>
                                                <Text style={styles.macroLabel}>Chol.</Text>
                                                <Text style={styles.macroValue}>{formatMg(result.totals.cholesterol)}</Text>
                                            </View>
                                        ) : null}
                                    </View>
                                </View>

                                {!mealType ? (
                                    <>
                                        <Text style={styles.mealPrompt}>Add to which meal?</Text>
                                        <View style={styles.mealGrid}>
                                            {MEAL_OPTIONS.map((meal) => {
                                                const isSelected = selectedMeal === meal.key;
                                                return (
                                                    <TouchableOpacity
                                                        key={meal.key}
                                                        style={[
                                                            styles.mealButton,
                                                            isSelected && styles.mealButtonSelected,
                                                        ]}
                                                        activeOpacity={0.88}
                                                        onPress={() => setSelectedMeal(meal.key)}
                                                    >
                                                        <Text
                                                            style={[
                                                                styles.mealButtonText,
                                                                isSelected && styles.mealButtonTextSelected,
                                                            ]}
                                                        >
                                                            {meal.label}
                                                        </Text>
                                                    </TouchableOpacity>
                                                );
                                            })}
                                        </View>
                                    </>
                                ) : null}

                                {addError ? <Text style={styles.addErrorText}>{addError}</Text> : null}

                                <TouchableOpacity
                                    style={[
                                        styles.primaryButton,
                                        styles.sheetPrimaryButton,
                                        (!selectedMeal || isAdding) && styles.disabledButton,
                                    ]}
                                    activeOpacity={0.88}
                                    disabled={!selectedMeal || isAdding}
                                    onPress={() => void handleAddToDiary()}
                                >
                                    {isAdding ? (
                                        <ActivityIndicator color={colors.onAccent} />
                                    ) : (
                                        <Text style={styles.primaryButtonText}>
                                            {selectedMeal
                                                ? `Add to ${MEAL_OPTIONS.find((m) => m.key === selectedMeal)?.label}`
                                                : "Choose a meal"}
                                        </Text>
                                    )}
                                </TouchableOpacity>
                            </>
                        ) : null}

                        <TouchableOpacity
                            style={styles.sheetCancel}
                            activeOpacity={0.88}
                            onPress={resetScanner}
                        >
                            <RefreshCw color={colors.textMuted} size={15} />
                            <Text style={styles.sheetCancelText}>Scan again</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </Modal>
        </SafeAreaView>
    );
}

const styles = createThemedStyles((colors) => ({
    container: {
        flex: 1,
        backgroundColor: colors.background,
    },
    header: {
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.md,
        paddingHorizontal: spacing.xl,
        paddingTop: spacing.md,
        paddingBottom: spacing.lg,
    },
    headerIconButton: {
        width: 40,
        height: 40,
        borderRadius: radii.button,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.border,
    },
    headerCopy: {
        flex: 1,
    },
    headerEyebrow: {
        ...type.label,
        color: colors.textMuted,
    },
    headerTitle: {
        ...type.heading,
        color: colors.text,
    },
    centerContent: {
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: spacing.xxl,
        gap: spacing.md,
    },
    iconBadge: {
        width: 64,
        height: 64,
        borderRadius: radii.pill,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.accentSoft,
        borderWidth: 1,
        borderColor: colors.accentBorder,
        marginBottom: spacing.sm,
    },
    stateTitle: {
        ...type.heading,
        color: colors.text,
        textAlign: "center",
    },
    stateText: {
        ...type.body,
        color: colors.textMuted,
        textAlign: "center",
    },
    cameraWrap: {
        flex: 1,
        marginHorizontal: spacing.xl,
        borderRadius: radii.large,
        overflow: "hidden",
        backgroundColor: "#000000",
        position: "relative",
    },
    overlay: {
        ...StyleSheet.absoluteFillObject,
        alignItems: "center",
        justifyContent: "center",
    },
    reticle: {
        width: "78%",
        aspectRatio: 1,
        borderRadius: radii.large,
        borderWidth: 2,
        borderColor: colors.accentSecondary,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "rgba(0,0,0,0.06)",
    },
    statusOverlay: {
        ...StyleSheet.absoluteFillObject,
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: spacing.xxl,
        gap: spacing.md,
        backgroundColor: "rgba(5, 11, 23, 0.86)",
    },
    statusOverlayText: {
        ...type.body,
        color: colors.text,
    },
    errorTitle: {
        ...type.heading,
        color: colors.text,
        textAlign: "center",
    },
    errorText: {
        ...type.body,
        color: colors.textMuted,
        textAlign: "center",
    },
    primaryButton: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: spacing.sm,
        minHeight: 48,
        paddingHorizontal: spacing.xxl,
        borderRadius: radii.button,
        backgroundColor: colors.accent,
        marginTop: spacing.sm,
    },
    primaryButtonText: {
        ...type.body,
        color: colors.onAccent,
        fontFamily: fonts.button,
    },
    secondaryButton: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: spacing.sm,
        minHeight: 44,
        marginTop: spacing.xs,
    },
    secondaryButtonText: {
        ...type.body,
        color: colors.accent,
        fontFamily: fonts.button,
    },
    controls: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        paddingTop: spacing.md,
    },
    capturePanel: {
        paddingHorizontal: spacing.xxl,
        paddingTop: spacing.md,
        paddingBottom: spacing.lg,
    },
    aiHintInput: {
        minHeight: 54,
        maxHeight: 96,
        borderRadius: radii.card,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.card,
        color: colors.text,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.sm,
        ...type.body,
    },
    hintActionRow: {
        flexDirection: "row",
        gap: spacing.md,
        marginTop: spacing.sm,
    },
    hintSkipButton: {
        flex: 1,
        minHeight: 48,
        borderRadius: radii.button,
        borderWidth: 1,
        borderColor: colors.border,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.surface,
    },
    hintSkipButtonText: {
        ...type.body,
        color: colors.text,
        fontFamily: fonts.button,
    },
    hintPrimaryButton: {
        flex: 1,
        marginTop: 0,
        paddingHorizontal: spacing.lg,
    },
    libraryButton: {
        width: 52,
        height: 52,
        borderRadius: radii.button,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.border,
    },
    controlSpacer: {
        width: 52,
        height: 52,
    },
    shutterButton: {
        width: 72,
        height: 72,
        borderRadius: 36,
        alignItems: "center",
        justifyContent: "center",
        borderWidth: 3,
        borderColor: colors.accent,
        backgroundColor: "rgba(0,0,0,0.04)",
    },
    shutterInner: {
        width: 54,
        height: 54,
        borderRadius: 27,
        backgroundColor: colors.accent,
    },
    footer: {
        paddingHorizontal: spacing.xxl,
        paddingVertical: spacing.lg,
    },
    footerText: {
        ...type.caption,
        color: colors.textMuted,
        textAlign: "center",
    },
    sheetBackdrop: {
        flex: 1,
        justifyContent: "flex-end",
        padding: spacing.lg,
        backgroundColor: colors.overlay,
    },
    sheet: {
        borderRadius: radii.large,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.card,
        padding: spacing.xl,
        gap: spacing.sm,
    },
    sheetHandle: {
        alignSelf: "center",
        width: 40,
        height: 4,
        borderRadius: 2,
        backgroundColor: colors.border,
        marginBottom: spacing.sm,
    },
    sheetEyebrow: {
        ...type.label,
        color: colors.textMuted,
    },
    sheetTitle: {
        ...type.heading,
        color: colors.text,
        marginBottom: spacing.xs,
    },
    itemsScroll: {
        maxHeight: 220,
    },
    itemsContent: {
        gap: spacing.sm,
    },
    itemRow: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: spacing.md,
        paddingVertical: spacing.sm,
        paddingHorizontal: spacing.md,
        borderRadius: radii.card,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surface,
    },
    itemInfo: {
        flex: 1,
        gap: 2,
    },
    itemName: {
        ...type.body,
        color: colors.text,
        fontFamily: fonts.bodyStrong,
    },
    itemQuantity: {
        ...type.caption,
        color: colors.textTertiary,
    },
    itemCalories: {
        ...type.body,
        color: colors.accent,
        fontFamily: fonts.bodyStrong,
        minWidth: 76,
        textAlign: "right",
    },
    itemMacroGrid: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: spacing.xs,
        marginTop: spacing.xs,
    },
    itemMacroPill: {
        flexDirection: "row",
        alignItems: "center",
        gap: 3,
        paddingHorizontal: spacing.sm,
        paddingVertical: 4,
        borderRadius: radii.pill,
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.border,
    },
    itemMacroLabel: {
        ...type.caption,
        color: colors.textMuted,
        fontFamily: fonts.labelStrong,
    },
    itemMacroValue: {
        ...type.caption,
        color: colors.text,
        fontFamily: fonts.bodyStrong,
    },
    totalCard: {
        gap: spacing.md,
        padding: spacing.md,
        borderRadius: radii.card,
        backgroundColor: colors.accentSoft,
        borderWidth: 1,
        borderColor: colors.accentBorder,
        marginTop: spacing.xs,
    },
    totalCalories: {
        ...type.heading,
        color: colors.text,
    },
    totalMacroGrid: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: spacing.sm,
    },
    totalMacroPill: {
        flexGrow: 1,
        flexBasis: "30%",
        minHeight: 58,
        justifyContent: "center",
        padding: spacing.sm,
        borderRadius: radii.card,
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.border,
    },
    macroLabel: {
        ...type.caption,
        color: colors.textMuted,
    },
    macroValue: {
        ...type.body,
        color: colors.text,
        fontFamily: fonts.bodyStrong,
    },
    notesText: {
        ...type.caption,
        color: colors.textMuted,
        lineHeight: 17,
    },
    totalsRow: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: spacing.md,
        paddingVertical: spacing.sm,
        paddingHorizontal: spacing.md,
        borderRadius: radii.card,
        backgroundColor: colors.accentSoft,
        borderWidth: 1,
        borderColor: colors.accentBorder,
        marginTop: spacing.xs,
    },
    totalsLabel: {
        ...type.label,
        color: colors.text,
    },
    totalsValue: {
        ...type.caption,
        color: colors.text,
        flexShrink: 1,
        textAlign: "right",
    },
    mealPrompt: {
        ...type.label,
        color: colors.textMuted,
        marginTop: spacing.sm,
    },
    mealGrid: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: spacing.sm,
    },
    mealButton: {
        flexGrow: 1,
        flexBasis: "47%",
        minHeight: 48,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: radii.button,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surface,
    },
    mealButtonSelected: {
        borderColor: colors.accent,
        backgroundColor: colors.accentSoft,
    },
    mealButtonText: {
        ...type.body,
        color: colors.textTertiary,
        fontFamily: fonts.button,
    },
    mealButtonTextSelected: {
        color: colors.accent,
    },
    sheetPrimaryButton: {
        minHeight: 52,
    },
    disabledButton: {
        opacity: 0.6,
    },
    addErrorText: {
        ...type.caption,
        color: colors.danger,
        marginTop: spacing.xs,
    },
    sheetCancel: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: spacing.sm,
        minHeight: 44,
        marginTop: spacing.xs,
    },
    sheetCancelText: {
        ...type.body,
        color: colors.textMuted,
    },
}));
