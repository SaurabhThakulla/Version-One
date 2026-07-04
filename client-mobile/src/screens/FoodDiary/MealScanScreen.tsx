import React, { useCallback, useRef, useState } from "react";
import {
    ActivityIndicator,
    Image,
    Linking,
    Modal,
    Pressable,
    ScrollView,
    StatusBar,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    type DimensionValue,
    View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useIsFocused } from "@react-navigation/native";
import { CameraView, useCameraPermissions } from "expo-camera";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import axios from "axios";
import {
    ArrowLeft,
    Camera,
    Droplet,
    Drumstick,
    Flame,
    HeartPulse,
    ImageIcon,
    MoreHorizontal,
    Pencil,
    RefreshCw,
    Sparkles,
    Wheat,
} from "lucide-react-native";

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
    textRenderingFix,
    type,
} from "../../styling/theme";

type Props = NativeStackScreenProps<RootStackParamList, "MealScanScreen">;
type MealType = FoodDiaryMeal["mealType"];
type PendingScanImage = {
    base64: string;
    mimeType: string;
    uri: string;
};

const MEAL_OPTIONS: Array<{ key: MealType; label: string }> = [
    { key: "breakfast", label: "Breakfast" },
    { key: "lunch", label: "Lunch" },
    { key: "dinner", label: "Dinner" },
    { key: "snack", label: "Snack" },
];

const getTodayKey = getLocalDateKey;

const round = (value: number) => Math.round(value);
const formatCalorieValue = (value: number) => round(value).toLocaleString();
const formatGram = (value: number) => `${round(value)}g`;

const clamp = (value: number, min: number, max: number) =>
    Math.min(max, Math.max(min, value));

const getMealLabel = (meal: MealType | null | undefined) =>
    MEAL_OPTIONS.find((option) => option.key === meal)?.label ?? "Meal";

const getFoodItems = (result: MealScanResult) =>
    result.items.filter(
        (item) =>
            item.calories > 0 || item.protein > 0 || item.carbs > 0 || item.fat > 0
    );

const getMealResultTitle = (result: MealScanResult) => {
    const names = getFoodItems(result)
        .map((item) => item.name.trim())
        .filter(Boolean)
        .slice(0, 3);

    if (names.length === 0) return "No food detected";
    if (names.length === 1) return names[0];
    if (names.length === 2) return `${names[0]} with ${names[1]}`;

    return `${names[0]} with ${names[1]} & ${names[2]}`;
};

const getHealthScore = (totals: MealScanResult["totals"]) => {
    if (totals.calories <= 0) return 0;

    const calories = Math.max(1, totals.calories);
    const proteinRatio = (totals.protein * 4) / calories;
    const carbRatio = (totals.carbs * 4) / calories;
    const fatRatio = (totals.fat * 9) / calories;
    let score = 7;

    if (proteinRatio >= 0.18) score += 1;
    if (carbRatio >= 0.25 && carbRatio <= 0.65 && fatRatio >= 0.15 && fatRatio <= 0.45) score += 1;
    if (calories > 900) score -= 1;
    if (totals.saturatedFat !== undefined && totals.saturatedFat > 18) score -= 1;
    if (totals.transFat !== undefined && totals.transFat > 0) score -= 1;

    return clamp(score, 1, 10);
};

const TAG_POSITIONS = [
    { top: 94, left: 22 },
    { top: 156, right: 18 },
    { bottom: 48, left: -10 },
] as const;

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
    getFoodItems(result).length > 0;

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
            return "Meal scan is not available for this account right now.";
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
    const [resultImageUri, setResultImageUri] = useState<string | null>(null);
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
        setResultImageUri(null);
        setUsage(null);
        setPendingScanImage(null);
        setAiHint("");
        setSelectedMeal(mealType ?? null);
        setIsAdding(false);
        setAddError(null);
    }, [mealType]);

    // Sends a base64 image to the AI scan endpoint and holds the parsed result.
    const runScan = useCallback(
        async (base64: string, mimeType: string, imageUri: string, userHint?: string) => {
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
                setResultImageUri(imageUri);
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

    const holdPreparedImageForHint = useCallback((base64: string, mimeType: string, uri: string) => {
        setAiHint("");
        setPendingScanImage({ base64, mimeType, uri });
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
            await runScan(scanImage.base64, scanImage.mimeType, scanImage.uri, hint);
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
            holdPreparedImageForHint(base64, "image/jpeg", photo.uri);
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
            holdPreparedImageForHint(base64, "image/jpeg", asset.uri);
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

        const foodItems = getFoodItems(result);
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

    if (result) {
        const resultHasFood = hasFood(result);
        const foodItems = getFoodItems(result);
        const healthScore = getHealthScore(result.totals);
        const healthProgress = `${healthScore * 10}%` as DimensionValue;
        const resultMealLabel = getMealLabel(selectedMeal ?? mealType);
        const macroTiles = [
            {
                key: "calories",
                label: "Calories",
                value: formatCalorieValue(result.totals.calories),
                Icon: Flame,
                tint: colors.text,
                soft: colors.surface,
            },
            {
                key: "carbs",
                label: "Carbs",
                value: formatGram(result.totals.carbs),
                Icon: Wheat,
                tint: colors.warning,
                soft: colors.warningSoft,
            },
            {
                key: "protein",
                label: "Protein",
                value: formatGram(result.totals.protein),
                Icon: Drumstick,
                tint: colors.danger,
                soft: colors.dangerSoft,
            },
            {
                key: "fat",
                label: "Fats",
                value: formatGram(result.totals.fat),
                Icon: Droplet,
                tint: colors.accentSecondary,
                soft: colors.accentSoft,
            },
        ];

        return (
            <SafeAreaView style={styles.resultContainer} edges={["top", "bottom"]}>
                <StatusBar barStyle="light-content" backgroundColor="#000000" />
                <ScrollView
                    style={styles.resultScroll}
                    contentContainerStyle={styles.resultScrollContent}
                    showsVerticalScrollIndicator={false}
                >
                    <View style={styles.resultHero}>
                        {resultImageUri ? (
                            <Image
                                source={{ uri: resultImageUri }}
                                style={styles.resultHeroImage}
                                resizeMode="cover"
                            />
                        ) : (
                            <View style={styles.resultHeroFallback}>
                                <Camera color="#FFFFFF" size={38} strokeWidth={1.8} />
                            </View>
                        )}
                        <View style={styles.resultHeroShade} />

                        <View style={styles.resultHeroTopBar}>
                            <TouchableOpacity
                                accessibilityRole="button"
                                accessibilityLabel="Go back"
                                hitSlop={8}
                                style={styles.resultIconButton}
                                activeOpacity={0.82}
                                onPress={() => navigation.goBack()}
                            >
                                <ArrowLeft color="#FFFFFF" size={20} />
                            </TouchableOpacity>
                            <Text style={styles.resultHeroTitle}>Nutrition</Text>
                            <TouchableOpacity
                                accessibilityRole="button"
                                accessibilityLabel="Scan again"
                                hitSlop={8}
                                style={styles.resultIconButton}
                                activeOpacity={0.82}
                                onPress={resetScanner}
                            >
                                <MoreHorizontal color="#FFFFFF" size={22} />
                            </TouchableOpacity>
                        </View>

                        {resultHasFood ? (
                            foodItems.slice(0, 3).map((item, index) => (
                                <View
                                    key={`${item.name}-${index}`}
                                    style={[styles.resultFoodTag, TAG_POSITIONS[index]]}
                                >
                                    <Text style={styles.resultFoodTagName} numberOfLines={1}>
                                        {item.name}
                                    </Text>
                                    <Text style={styles.resultFoodTagValue}>
                                        {formatCalorieValue(item.calories)}
                                    </Text>
                                </View>
                            ))
                        ) : null}
                    </View>

                    <View style={styles.resultPanel}>
                        <View style={styles.resultMealHeader}>
                            <View style={styles.resultTitleBlock}>
                                <Text style={styles.resultMealType}>{resultMealLabel}</Text>
                                <Text style={styles.resultMealTitle} numberOfLines={2}>
                                    {getMealResultTitle(result)}
                                </Text>
                            </View>
                        </View>

                        {usage ? (
                            <Text style={styles.resultEstimateText}>
                                AI estimate{getUsageLabel(usage)}
                            </Text>
                        ) : null}

                        {resultHasFood ? (
                            <>
                                <View style={styles.resultMacroGrid}>
                                    {macroTiles.map((tile) => {
                                        const Icon = tile.Icon;

                                        return (
                                            <View key={tile.key} style={styles.resultMacroCard}>
                                                <View style={[styles.resultMacroIcon, { backgroundColor: tile.soft }]}>
                                                    <Icon color={tile.tint} size={18} strokeWidth={2.2} />
                                                </View>
                                                <View style={styles.resultMacroCopy}>
                                                    <Text style={styles.resultMacroLabel}>{tile.label}</Text>
                                                    <Text style={styles.resultMacroValue}>{tile.value}</Text>
                                                </View>
                                                <Pencil color={colors.textMuted} size={13} strokeWidth={2} />
                                            </View>
                                        );
                                    })}
                                </View>

                                <View style={styles.healthCard}>
                                    <View style={styles.healthTopRow}>
                                        <View style={styles.healthTitleRow}>
                                            <View style={styles.healthIcon}>
                                                <HeartPulse color={colors.danger} size={18} strokeWidth={2.2} />
                                            </View>
                                            <Text style={styles.healthTitle}>Health score</Text>
                                        </View>
                                        <Text style={styles.healthScore}>{healthScore}/10</Text>
                                    </View>
                                    <View style={styles.healthTrack}>
                                        <View style={[styles.healthFill, { width: healthProgress }]} />
                                    </View>
                                </View>

                                {result.notes?.trim() ? (
                                    <Text style={styles.resultNotes}>{result.notes}</Text>
                                ) : null}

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
                            </>
                        ) : (
                            <View style={styles.resultEmptyCard}>
                                <Text style={styles.resultEmptyTitle}>Try another photo</Text>
                                <Text style={styles.resultEmptyText}>
                                    {result.notes?.trim()
                                        ? result.notes
                                        : "We couldn't recognise food in this scan. Use brighter light and keep the full plate in frame."}
                                </Text>
                            </View>
                        )}
                    </View>
                </ScrollView>

                <View style={styles.resultActionBar}>
                    <TouchableOpacity
                        style={styles.resultFixButton}
                        activeOpacity={0.88}
                        onPress={resetScanner}
                    >
                        <Sparkles color={colors.text} size={17} strokeWidth={2.2} />
                        <Text style={styles.resultFixButtonText}>Fix Results</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={[
                            styles.resultDoneButton,
                            (!resultHasFood || !selectedMeal || isAdding) && styles.disabledButton,
                        ]}
                        activeOpacity={0.9}
                        disabled={!resultHasFood || !selectedMeal || isAdding}
                        onPress={() => void handleAddToDiary()}
                    >
                        {isAdding ? (
                            <ActivityIndicator color={colors.background} />
                        ) : (
                            <Text style={styles.resultDoneButtonText}>
                                {selectedMeal ? "Done" : "Choose meal"}
                            </Text>
                        )}
                    </TouchableOpacity>
                </View>
            </SafeAreaView>
        );
    }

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
                        Aurax.Fit needs your camera to photograph meals and estimate their nutrition.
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

            {!isWorking && !errorMessage ? (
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
        </SafeAreaView>
    );
}

const styles = createThemedStyles((colors) => ({
    container: {
        flex: 1,
        backgroundColor: colors.background,
    },
    resultContainer: {
        flex: 1,
        backgroundColor: colors.background,
    },
    resultScroll: {
        flex: 1,
        backgroundColor: colors.background,
    },
    resultScrollContent: {
        paddingBottom: 132,
    },
    resultHero: {
        height: 338,
        position: "relative",
        overflow: "hidden",
        backgroundColor: "#050505",
    },
    resultHeroImage: {
        ...StyleSheet.absoluteFillObject,
        width: "100%",
        height: "100%",
    },
    resultHeroFallback: {
        ...StyleSheet.absoluteFillObject,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.surfaceMuted,
    },
    resultHeroShade: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: "rgba(0, 0, 0, 0.22)",
    },
    resultHeroTopBar: {
        position: "absolute",
        top: spacing.md,
        left: 0,
        right: 0,
        zIndex: 4,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        paddingHorizontal: spacing.lg,
    },
    resultIconButton: {
        width: 38,
        height: 38,
        borderRadius: 19,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "rgba(255, 255, 255, 0.22)",
        borderWidth: 1,
        borderColor: "rgba(255, 255, 255, 0.28)",
    },
    resultHeroTitle: {
        fontFamily: fonts.heading,
        fontSize: 17,
        lineHeight: 23,
        color: "#FFFFFF",
        textAlign: "center",
        ...textRenderingFix,
    },
    resultFoodTag: {
        position: "absolute",
        zIndex: 3,
        width: 132,
        minHeight: 64,
        justifyContent: "center",
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.sm,
        borderRadius: radii.input,
        backgroundColor: colors.card,
        shadowColor: "#000000",
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.18,
        shadowRadius: 16,
        elevation: 6,
    },
    resultFoodTagName: {
        fontFamily: fonts.bodyStrong,
        fontSize: 15,
        lineHeight: 19,
        color: colors.text,
        textAlign: "center",
        ...textRenderingFix,
    },
    resultFoodTagValue: {
        fontFamily: fonts.bodyStrong,
        fontSize: 16,
        lineHeight: 20,
        color: colors.text,
        textAlign: "center",
        ...textRenderingFix,
    },
    resultPanel: {
        marginTop: -28,
        paddingHorizontal: spacing.xl,
        paddingTop: spacing.xl,
        paddingBottom: spacing.xxl,
        borderTopLeftRadius: 28,
        borderTopRightRadius: 28,
        backgroundColor: colors.card,
        borderTopWidth: 1,
        borderColor: colors.border,
        gap: spacing.md,
    },
    resultMealHeader: {
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.md,
    },
    resultTitleBlock: {
        flex: 1,
        minWidth: 0,
    },
    resultMealType: {
        fontFamily: fonts.labelStrong,
        fontSize: 12,
        lineHeight: 16,
        color: colors.textMuted,
        ...textRenderingFix,
    },
    resultMealTitle: {
        fontFamily: fonts.heading,
        fontSize: 20,
        lineHeight: 24,
        color: colors.text,
        ...textRenderingFix,
    },
    resultEstimateText: {
        ...type.caption,
        color: colors.textMuted,
    },
    resultMacroGrid: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: spacing.md,
    },
    resultMacroCard: {
        flexGrow: 1,
        flexBasis: "47%",
        minHeight: 76,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.sm,
        borderRadius: radii.input,
        borderWidth: 1,
        borderColor: colors.borderSoft,
        backgroundColor: colors.surface,
    },
    resultMacroIcon: {
        width: 36,
        height: 36,
        borderRadius: 18,
        alignItems: "center",
        justifyContent: "center",
    },
    resultMacroCopy: {
        flex: 1,
        minWidth: 0,
    },
    resultMacroLabel: {
        fontFamily: fonts.label,
        fontSize: 13,
        lineHeight: 17,
        color: colors.textMuted,
        ...textRenderingFix,
    },
    resultMacroValue: {
        fontFamily: fonts.bodyStrong,
        fontSize: 16,
        lineHeight: 21,
        color: colors.text,
        ...textRenderingFix,
    },
    healthCard: {
        gap: spacing.sm,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.md,
        borderRadius: radii.input,
        borderWidth: 1,
        borderColor: colors.borderSoft,
        backgroundColor: colors.surface,
    },
    healthTopRow: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: spacing.md,
    },
    healthTitleRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm,
        flex: 1,
    },
    healthIcon: {
        width: 38,
        height: 38,
        borderRadius: 19,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.dangerSoft,
    },
    healthTitle: {
        ...type.body,
        color: colors.text,
        fontFamily: fonts.bodyStrong,
    },
    healthScore: {
        ...type.body,
        color: colors.text,
        fontFamily: fonts.bodyStrong,
    },
    healthTrack: {
        height: 5,
        borderRadius: 3,
        overflow: "hidden",
        backgroundColor: colors.border,
    },
    healthFill: {
        height: 5,
        borderRadius: 3,
        backgroundColor: colors.success,
    },
    resultNotes: {
        ...type.caption,
        color: colors.textMuted,
        lineHeight: 17,
    },
    resultEmptyCard: {
        gap: spacing.xs,
        padding: spacing.lg,
        borderRadius: radii.input,
        borderWidth: 1,
        borderColor: colors.borderSoft,
        backgroundColor: colors.surface,
    },
    resultEmptyTitle: {
        ...type.heading,
        color: colors.text,
    },
    resultEmptyText: {
        ...type.body,
        color: colors.textMuted,
    },
    resultActionBar: {
        position: "absolute",
        left: 0,
        right: 0,
        bottom: 0,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.md,
        paddingHorizontal: spacing.lg,
        paddingTop: spacing.md,
        paddingBottom: spacing.lg,
        borderTopWidth: 1,
        borderTopColor: colors.borderSoft,
        backgroundColor: colors.card,
    },
    resultFixButton: {
        flex: 0.95,
        minHeight: 54,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: spacing.sm,
        borderRadius: 27,
        borderWidth: 1,
        borderColor: colors.borderStrong,
        backgroundColor: colors.card,
    },
    resultFixButtonText: {
        ...type.body,
        color: colors.text,
        fontFamily: fonts.button,
    },
    resultDoneButton: {
        flex: 1.1,
        minHeight: 54,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: 27,
        backgroundColor: colors.text,
    },
    resultDoneButtonText: {
        ...type.body,
        color: colors.background,
        fontFamily: fonts.button,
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
    disabledButton: {
        opacity: 0.6,
    },
    addErrorText: {
        ...type.caption,
        color: colors.danger,
        marginTop: spacing.xs,
    },
}));
