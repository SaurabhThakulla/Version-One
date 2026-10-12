import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import {
    ActivityIndicator,
    AppState,
    Image,
    Linking,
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
    ChevronDown,
    ChevronUp,
    Droplet,
    Drumstick,
    Flame,
    HeartPulse,
    ImageIcon,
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
import { parseAiServing } from "../../api/textFoodScan";
import { useAddFoodDiaryMealMutation } from "../../hooks/mutations/useFoodDiaryMutation";
import { useUsageUnlock } from "../../hooks/useUsageUnlock";
import { useAdEligibility } from "../../hooks/useAdEligibility";
import { InterstitialAdManager } from "../../components/ads/InterstitialAdManager";
import UnlockWithCoinsSheet from "../../components/ui/UnlockWithCoinsSheet";
import { useAuthStore } from "../../store/authStore";
import { RootStackParamList } from "../../types/types";
import { getLocalDateKey } from "../../utils/date";
import {
    promptDevPermission,
    useDevPermissionGranted,
} from "../../store/devPermissionStore";
import {
    EXPO_GO_PERMISSION_MESSAGE,
    isExpoGo,
} from "../../utils/runtimeEnvironment";
import { useBottomSafeInset } from "../../utils/safeArea";
import { getUsageResetLabel } from "../../utils/usageReset";
import { CAMERA_IDLE_MS, shouldRunCamera } from "../../utils/mealScanCamera";
import {
    formatScanNutrient,
    SCAN_NUTRIENT_DISPLAY,
    toDiaryNutrients,
} from "../../utils/scanNutrients";
import SequencedBottomSheetModal from "../../components/ui/SequencedBottomSheetModal";
import ScanProgress from "../../components/ui/ScanProgress";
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
    const fiberPer1000Calories = totals.fiber !== undefined
        ? (totals.fiber / calories) * 1000
        : undefined;
    let score = 1;

    if (calories >= 250 && calories <= 900) score += 2;
    else if (calories < 250 || calories <= 1200) score += 1;

    if (proteinRatio >= 0.25) score += 3;
    else if (proteinRatio >= 0.18) score += 2;
    else if (proteinRatio >= 0.1) score += 1;

    if (carbRatio >= 0.35 && carbRatio <= 0.55) score += 2;
    else if (carbRatio >= 0.25 && carbRatio <= 0.65) score += 1;

    if (fatRatio >= 0.18 && fatRatio <= 0.35) score += 2;
    else if (fatRatio >= 0.12 && fatRatio <= 0.5) score += 1;

    if (
        totals.fiber !== undefined &&
        (totals.fiber >= 5 || (fiberPer1000Calories !== undefined && fiberPer1000Calories >= 10))
    ) score += 1;
    if (totals.saturatedFat !== undefined && totals.saturatedFat > 12) score -= 1;
    if (totals.saturatedFat !== undefined && totals.saturatedFat > 20) score -= 1;
    if (totals.transFat !== undefined && totals.transFat > 0) score -= 2;
    if (totals.sodium !== undefined && totals.sodium > 800) score -= 1;
    if (totals.addedSugar !== undefined && totals.addedSugar > 15) score -= 1;
    if (totals.processingLevel !== undefined && totals.processingLevel === "ultra_processed") score -= 1;
    if (totals.isFried !== undefined && totals.isFried) score -= 1;

    return Math.round(clamp(score, 1, 10));
};

const TAG_POSITIONS = [
    { top: 94, left: 22 },
    { top: 156, right: 18 },
    { bottom: 48, left: -10 },
] as const;

const getUsageLabel = (usage: MealScanUsage | null) =>
    usage ? ` - ${getUsageResetLabel(usage, "scan")}` : "";

// A scan only counts as usable food when at least one item carries macros; the
// backend returns a single zeroed "unknown" item when no food is recognised.
const hasFood = (result: MealScanResult) =>
    getFoodItems(result).length > 0;

// Meal photos are downscaled + recompressed before upload. A full-resolution
// base64 image is several MB, which slows the upload and can blow past the
// server's 20s AI timeout (surfacing as "failed to scan meal"). ~1024px wide at
// 0.6 JPEG keeps it to a few hundred KB while staying readable for the model.
// Said once in the breakdown and again while the scan runs. These are model
// estimates from a photo, not a weighed measurement, and a number presented
// without that caveat gets treated as fact.
// Paced to the measured scan time on the primary provider (about 15-25s).
const MEAL_SCAN_EXPECTED_MS = 20000;
const MEAL_SCAN_STEPS = [
    "Reading your photo",
    "Spotting each food",
    "Estimating portions",
    "Calculating nutrients",
    "Finishing up",
];

const MEAL_SCAN_ACCURACY_NOTE =
    "AI meal scans are roughly 80% accurate. Edit anything that looks off before adding it.";

// Clears the docked action bar so the last card is never trapped under it.
const RESULT_SCROLL_BOTTOM_PADDING = 132;

const AI_HINT_MAX_LENGTH = 500;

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
    // Android draws this screen edge to edge, so anything docked at the bottom
    // sits under the system navigation bar unless it carries the inset itself.
    const bottomInset = useBottomSafeInset();
    const token = useAuthStore((state) => state.accessToken);
    const userId = useAuthStore((state) => state.user?.id ?? null);
    // Only true once the server has confirmed a free account, so a Premium
    // user never sees an ad while access is still loading.
    const { isFreeUser } = useAdEligibility();
    const [permission, requestPermission] = useCameraPermissions();
    const [isRequestingCamera, setRequestingCamera] = useState(false);
    const devCameraAllowed = useDevPermissionGranted("camera");
    const addMealMutation = useAddFoodDiaryMealMutation(resolvedDate);

    useEffect(() => {
        if (isFreeUser && isFocused) {
            InterstitialAdManager.load();
        }
    }, [isFocused, isFreeUser]);

    const cameraRef = useRef<CameraView>(null);
    // Synchronous lock so a double tap can't fire two captures before re-render.
    const lockRef = useRef(false);
    const [isWorking, setIsWorking] = useState(false);
    const [workingLabel, setWorkingLabel] = useState("Analysing your meal…");
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [result, setResult] = useState<MealScanResult | null>(null);
    const [resultImageUri, setResultImageUri] = useState<string | null>(null);
    const [usage, setUsage] = useState<MealScanUsage | null>(null);
    // The photo in hand, from capture until the user asks to retake it. It
    // outlives the scan so the same shot can be analysed again -- with a
    // corrected note, or after a failure -- without photographing the plate a
    // second time.
    const [capturedImage, setCapturedImage] = useState<PendingScanImage | null>(null);
    const [isHintSheetOpen, setHintSheetOpen] = useState(false);
    // Latched when the sheet opens rather than read off `result`, so its
    // wording does not flip under the user while it animates shut.
    const [isFixingResult, setFixingResult] = useState(false);
    const [isAppActive, setAppActive] = useState(AppState.currentState === "active");
    // An untouched viewfinder pauses itself; see CAMERA_IDLE_MS.
    const [isCameraIdle, setCameraIdle] = useState(false);
    // The photo currently being analysed. Held separately from resultImageUri,
    // which only exists once the scan succeeds -- without this the wait happened
    // over a live camera feed, so there was nothing on screen tying the spinner
    // to the picture that was actually sent.
    const [scanningImageUri, setScanningImageUri] = useState<string | null>(null);
    const [aiHint, setAiHint] = useState("");
    // Meal is known up-front when launched from a meal context; otherwise the user
    // picks it before the camera opens. It used to be asked at the bottom of the
    // result panel, below a long scroll, so the Done button sat disabled with the
    // reason off screen.
    const [selectedMeal, setSelectedMeal] = useState<MealType | null>(mealType ?? null);
    const [isMealPickerOpen, setMealPickerOpen] = useState(false);
    const [isAdding, setIsAdding] = useState(false);
    // Closed on arrival: the four headline tiles answer the common question,
    // and thirteen more rows above the meal picker would push the primary
    // action off screen.
    const [isNutrientBreakdownOpen, setNutrientBreakdownOpen] = useState(false);
    const [addError, setAddError] = useState<string | null>(null);
    // Running out of scans offers a coin unlock rather than a dead end.
    const usageUnlock = useUsageUnlock("meal_scan");
    const lastScanRef = useRef<{
        base64: string;
        mimeType: string;
        imageUri: string;
        userHint?: string;
    } | null>(null);
    // Synchronous, like lockRef: a rescan starts from a button rather than the
    // shutter, so a double tap would otherwise send -- and spend -- two scans.
    const scanInFlightRef = useRef(false);

    // The preview only needs to run while a shot is being framed.
    const isViewfinderReady =
        selectedMeal !== null && Boolean(permission?.granted || devCameraAllowed);
    const isCameraLive =
        isViewfinderReady &&
        shouldRunCamera({
            isFocused,
            isAppActive,
            hasPhoto: capturedImage !== null,
            isIdle: isCameraIdle,
        });

    useEffect(() => {
        const subscription = AppState.addEventListener("change", (state) => {
            setAppActive(state === "active");
        });

        return () => subscription.remove();
    }, []);

    // Not while a capture is in flight: unmounting the preview under
    // takePictureAsync would fail the shot.
    useEffect(() => {
        if (!isCameraLive || isWorking) {
            return;
        }

        const timer = setTimeout(() => setCameraIdle(true), CAMERA_IDLE_MS);
        return () => clearTimeout(timer);
    }, [isCameraLive, isWorking]);

    // Coming back to the screen is the user asking for the camera again.
    useEffect(() => {
        if (!isFocused || !isAppActive) {
            setCameraIdle(false);
        }
    }, [isAppActive, isFocused]);

    // Retaking a photo keeps the chosen meal: it was answered before the camera
    // ever opened, and asking again on every retry would be a dead end.
    const resetScanner = useCallback(() => {
        lockRef.current = false;
        lastScanRef.current = null;
        setIsWorking(false);
        setErrorMessage(null);
        setResult(null);
        setResultImageUri(null);
        setScanningImageUri(null);
        setUsage(null);
        setCapturedImage(null);
        setHintSheetOpen(false);
        setCameraIdle(false);
        setAiHint("");
        setIsAdding(false);
        setAddError(null);
    }, []);

    // Sends a base64 image to the AI scan endpoint and holds the parsed result.
    // A result already on screen is left alone until this one succeeds, so a
    // rescan that fails or hits the daily cap does not cost the user the first
    // answer.
    const runScan = useCallback(
        async (base64: string, mimeType: string, imageUri: string, userHint?: string) => {
            if (scanInFlightRef.current) {
                return;
            }

            if (!token) {
                lockRef.current = false;
                setIsWorking(false);
                setErrorMessage("Your session expired. Please sign in again.");
                return;
            }

            scanInFlightRef.current = true;
            setWorkingLabel("Analysing your meal…");
            setScanningImageUri(imageUri);
            setIsWorking(true);
            setErrorMessage(null);

            // Held so the coin unlock can retry this exact scan, hint and all,
            // instead of making the user take the photo again.
            lastScanRef.current = { base64, mimeType, imageUri, ...(userHint ? { userHint } : {}) };

            try {
                const trimmedHint = userHint?.trim() ?? "";
                const response = await scanMeal(token, {
                    image: base64,
                    mimeType,
                    ...(trimmedHint ? { userHint: trimmedHint } : {}),
                });

                if (isFreeUser) {
                    await InterstitialAdManager.showPerScanAd(isFreeUser, userId);
                }

                setResultImageUri(imageUri);
                setResult(response.data.result);
                setUsage(response.data.usage);
            } catch (error) {
                // The daily cap is not a failure to report -- it is an offer to
                // spend coins for one more scan.
                if (!(await usageUnlock.handleLimitError(error))) {
                    setErrorMessage(getErrorMessage(error));
                }
            } finally {
                scanInFlightRef.current = false;
                lockRef.current = false;
                setIsWorking(false);
                setScanningImageUri(null);
            }
        },
        [isFreeUser, token, usageUnlock, userId]
    );

    // A failed scan is retried on the photo already taken. Only a failure with
    // no photo behind it -- the capture itself -- goes back to the camera.
    const handleRetryScan = useCallback(async () => {
        const pending = lastScanRef.current;
        if (!pending) {
            resetScanner();
            return;
        }

        await runScan(
            pending.base64,
            pending.mimeType,
            pending.imageUri,
            pending.userHint
        );
    }, [resetScanner, runScan]);

    const handleUnlockScan = useCallback(async () => {
        if (!(await usageUnlock.unlock())) {
            return;
        }

        const pending = lastScanRef.current;
        if (pending) {
            await runScan(
                pending.base64,
                pending.mimeType,
                pending.imageUri,
                pending.userHint
            );
        }
    }, [runScan, usageUnlock]);

    const holdPreparedImageForHint = useCallback((base64: string, mimeType: string, uri: string) => {
        setAiHint("");
        setCapturedImage({ base64, mimeType, uri });
        setFixingResult(false);
        setHintSheetOpen(true);
        setIsWorking(false);
    }, []);

    // Dismissing the sheet over a result is a change of mind about fixing it,
    // and the result stays. Dismissing it on a fresh photo is a retake, as it
    // always was.
    const handleCloseHintPrompt = useCallback(() => {
        setHintSheetOpen(false);
        if (result) {
            return;
        }

        setCapturedImage(null);
        setAiHint("");
        lockRef.current = false;
    }, [result]);

    // The note stays in state after the scan so "Fix Results" reopens on what
    // was said last time rather than on an empty box.
    const handleRunPendingScan = useCallback(
        async (shouldUseHint: boolean) => {
            if (!capturedImage) {
                return;
            }

            const hint = shouldUseHint ? aiHint : "";
            if (!shouldUseHint) {
                setAiHint("");
            }
            setHintSheetOpen(false);
            await runScan(capturedImage.base64, capturedImage.mimeType, capturedImage.uri, hint);
        },
        [aiHint, capturedImage, runScan]
    );

    const handleFixResults = useCallback(() => {
        if (!capturedImage) {
            resetScanner();
            return;
        }

        setAddError(null);
        setFixingResult(true);
        setHintSheetOpen(true);
    }, [capturedImage, resetScanner]);

    const handleCapture = useCallback(async () => {
        // A paused viewfinder has nothing to capture; the shutter wakes it.
        if (isCameraIdle) {
            setCameraIdle(false);
            return;
        }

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
    }, [holdPreparedImageForHint, isCameraIdle]);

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
                // The scan's own estimate of how much is on the plate ("350 g",
                // "1 cup"), as a serving the diary can show and rescale. Without
                // it every scanned item was stored at the server's legacy 100 g
                // default, so the entry read "100 g" under a name that said 350.
                const serving = parseAiServing(item.quantity);
                await addMealMutation.mutateAsync({
                    name: item.name,
                    calories: round(item.calories),
                    proteinGrams: round(item.protein),
                    carbsGrams: round(item.carbs),
                    fatGrams: round(item.fat),
                    quantity: serving.quantity,
                    unit: serving.unit,
                    // Everything else the scan estimated - fiber, sugar and the
                    // micronutrients - travels with the entry too.
                    ...toDiaryNutrients(item),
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

    const renderMealOptions = (onSelect: (meal: MealType) => void) => (
        <View style={styles.mealGrid}>
            {MEAL_OPTIONS.map((meal) => {
                const isSelected = selectedMeal === meal.key;

                return (
                    <TouchableOpacity
                        key={meal.key}
                        accessibilityRole="button"
                        accessibilityState={{ selected: isSelected }}
                        style={[
                            styles.mealButton,
                            isSelected && styles.mealButtonSelected,
                        ]}
                        activeOpacity={0.88}
                        onPress={() => onSelect(meal.key)}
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
    );

    // A rescan keeps the earlier result in state, so the result view also has
    // to stand aside while one runs and while its failure is on screen.
    const showResult = result !== null && !isWorking && !errorMessage;

    // Rendered by both the result view and the scanner view. Keyed so the open
    // sheet is the same instance on either side of a rescan and closes with its
    // animation instead of vanishing when the view underneath changes.
    const sheets = (
        <Fragment key="scan-sheets">
            <SequencedBottomSheetModal
                visible={isHintSheetOpen}
                onClose={handleCloseHintPrompt}
                sheetStyle={styles.sheet}
                containerStyle={styles.sheetContainer}
                backdropColor={colors.overlay}
                avoidKeyboard
            >
                {() => (
                    <>
                        <View style={styles.sheetHandle} />

                        {/* The photo itself, so it is plain which shot the
                            note is about. Over a result the sheet is a
                            correction to it; on a fresh photo it is the
                            optional note it always was. */}
                        <View style={styles.hintHeader}>
                            {capturedImage ? (
                                <Image
                                    source={{ uri: capturedImage.uri }}
                                    style={styles.hintThumb}
                                    resizeMode="cover"
                                    accessibilityLabel="The photo about to be analysed"
                                />
                            ) : null}
                            <View style={styles.hintHeaderCopy}>
                                <Text style={styles.sheetEyebrow}>
                                    {isFixingResult ? "Same photo" : "Optional context"}
                                </Text>
                                <Text style={styles.sheetTitle}>
                                    {isFixingResult ? "Fix the results" : "Add a note for AI?"}
                                </Text>
                                <Text style={styles.hintHelperText}>
                                    {isFixingResult
                                        ? "Tell AI what it got wrong and it will scan this photo again."
                                        : "Portions, hidden ingredients, how it was cooked - anything the photo cannot show."}
                                </Text>
                                {/* A rescan is a scan like any other, and
                                    saying so here beats a surprise at the cap. */}
                                {isFixingResult && usage ? (
                                    <Text style={styles.hintHelperText}>
                                        Uses 1 scan - {usage.remaining} left today.
                                    </Text>
                                ) : null}
                            </View>
                        </View>

                        <TextInput
                            value={aiHint}
                            onChangeText={setAiHint}
                            placeholder={
                                isFixingResult
                                    ? "It is paneer, not tofu. Only 1 roti..."
                                    : "2 rotis, dal, paneer, homemade..."
                            }
                            placeholderTextColor={colors.textMuted}
                            style={styles.aiHintInput}
                            multiline
                            maxLength={AI_HINT_MAX_LENGTH}
                            textAlignVertical="top"
                        />
                        {/* Always rendered: appearing on the first keystroke
                            would shove the buttons down mid-thought. */}
                        <Text style={styles.hintCounter}>
                            {aiHint.length}/{AI_HINT_MAX_LENGTH}
                        </Text>

                        <View style={styles.hintActionRow}>
                            <TouchableOpacity
                                accessibilityRole="button"
                                style={styles.hintSkipButton}
                                activeOpacity={0.88}
                                onPress={
                                    isFixingResult
                                        ? resetScanner
                                        : () => void handleRunPendingScan(false)
                                }
                            >
                                <Text style={styles.hintSkipButtonText}>
                                    {isFixingResult ? "Retake photo" : "Skip"}
                                </Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                accessibilityRole="button"
                                style={[styles.primaryButton, styles.hintPrimaryButton]}
                                activeOpacity={0.88}
                                onPress={() => void handleRunPendingScan(true)}
                            >
                                <Sparkles color={colors.onAccent} size={16} strokeWidth={2.2} />
                                <Text style={styles.primaryButtonText}>
                                    {isFixingResult ? "Rescan" : "Analyse"}
                                </Text>
                            </TouchableOpacity>
                        </View>
                    </>
                )}
            </SequencedBottomSheetModal>

            <UnlockWithCoinsSheet
                visible={usageUnlock.isSheetVisible}
                feature="meal_scan"
                credits={usageUnlock.credits}
                coinBalance={usageUnlock.coinBalance}
                isPurchasing={usageUnlock.isPurchasing}
                error={usageUnlock.error}
                onClose={usageUnlock.closeSheet}
                onUnlock={() => void handleUnlockScan()}
            />
        </Fragment>
    );

    // Asked before the camera so the scan has somewhere to go the moment it
    // lands. Only reachable when the screen was opened without a meal context
    // (the Home quick action); everywhere else the meal arrives in the route.
    if (!selectedMeal) {
        return (
            <SafeAreaView style={styles.container} edges={["top", "bottom"]}>
                <StatusBar barStyle="light-content" />
                {renderHeader("Scan meal")}
                <View style={styles.centerContent}>
                    <View style={styles.iconBadge}>
                        <Camera color={colors.accent} size={30} />
                    </View>
                    <Text style={styles.stateTitle}>Which meal is this?</Text>
                    <Text style={styles.stateText}>
                        Pick the meal first and the scan goes straight into your
                        diary once it is done.
                    </Text>
                    <View style={styles.mealChooserGrid}>
                        {renderMealOptions(setSelectedMeal)}
                    </View>
                </View>
            </SafeAreaView>
        );
    }

    if (showResult && result) {
        const resultHasFood = hasFood(result);
        const foodItems = getFoodItems(result);
        const healthScore = getHealthScore(result.totals);
        const healthProgress = `${healthScore * 10}%` as DimensionValue;
        const resultMealLabel = getMealLabel(selectedMeal);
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
            // The action bar is docked with `position: absolute`, so it sits
            // outside the safe area padding -- it carries the inset itself and
            // the container keeps only the top edge.
            <SafeAreaView style={styles.resultContainer} edges={["top"]}>
                <StatusBar barStyle="light-content" />
                <ScrollView
                    style={styles.resultScroll}
                    contentContainerStyle={[
                        styles.resultScrollContent,
                        { paddingBottom: RESULT_SCROLL_BOTTOM_PADDING + bottomInset },
                    ]}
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

                            {/* Only when the meal was picked here rather than
                                handed over by the route -- changing it stays a
                                tap away, at the top instead of below the fold. */}
                            {!mealType ? (
                                <TouchableOpacity
                                    accessibilityRole="button"
                                    accessibilityLabel={`Change meal, currently ${resultMealLabel}`}
                                    style={styles.mealChangeChip}
                                    activeOpacity={0.88}
                                    onPress={() => setMealPickerOpen(true)}
                                >
                                    <Pencil color={colors.accent} size={13} strokeWidth={2.2} />
                                    <Text style={styles.mealChangeChipText}>Change</Text>
                                </TouchableOpacity>
                            ) : null}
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

                                <View style={styles.nutrientCard}>
                                    <TouchableOpacity
                                        accessibilityRole="button"
                                        accessibilityState={{
                                            expanded: isNutrientBreakdownOpen,
                                        }}
                                        accessibilityLabel={
                                            isNutrientBreakdownOpen
                                                ? "Hide detailed nutrients"
                                                : "Show detailed nutrients"
                                        }
                                        activeOpacity={0.88}
                                        style={styles.nutrientToggle}
                                        onPress={() =>
                                            setNutrientBreakdownOpen((open) => !open)
                                        }
                                    >
                                        <View style={styles.nutrientToggleCopy}>
                                            <Text style={styles.nutrientToggleTitle}>
                                                Detailed nutrients
                                            </Text>
                                            <Text style={styles.nutrientToggleHint}>
                                                Whole meal, every macro and micro
                                            </Text>
                                        </View>
                                        {isNutrientBreakdownOpen ? (
                                            <ChevronUp
                                                color={colors.textMuted}
                                                size={18}
                                                strokeWidth={2.2}
                                            />
                                        ) : (
                                            <ChevronDown
                                                color={colors.textMuted}
                                                size={18}
                                                strokeWidth={2.2}
                                            />
                                        )}
                                    </TouchableOpacity>

                                    {isNutrientBreakdownOpen ? (
                                        <View style={styles.nutrientList}>
                                            {SCAN_NUTRIENT_DISPLAY.map((nutrient) => {
                                                const value = formatScanNutrient(
                                                    result.totals[nutrient.key],
                                                    nutrient.unit
                                                );

                                                return (
                                                    <View
                                                        key={nutrient.key}
                                                        style={styles.nutrientRow}
                                                    >
                                                        <Text style={styles.nutrientLabel}>
                                                            {nutrient.label}
                                                        </Text>
                                                        <Text
                                                            style={[
                                                                styles.nutrientValue,
                                                                !value &&
                                                                    styles.nutrientValueMissing,
                                                            ]}
                                                        >
                                                            {value ?? "—"}
                                                        </Text>
                                                    </View>
                                                );
                                            })}
                                            <Text style={styles.nutrientFootnote}>
                                                Totals for the whole meal. A dash means
                                                the scan could not estimate it.
                                            </Text>
                                            <Text style={styles.nutrientFootnote}>
                                                {MEAL_SCAN_ACCURACY_NOTE}
                                            </Text>
                                        </View>
                                    ) : null}
                                </View>

                                {result.notes?.trim() ? (
                                    <Text style={styles.resultNotes}>{result.notes}</Text>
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

                <View style={[styles.resultActionBar, { paddingBottom: bottomInset }]}>
                    <TouchableOpacity
                        style={styles.resultFixButton}
                        activeOpacity={0.88}
                        onPress={handleFixResults}
                    >
                        <Sparkles color={colors.text} size={17} strokeWidth={2.2} />
                        <Text style={styles.resultFixButtonText}>Fix Results</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={[
                            styles.resultDoneButton,
                            (!resultHasFood || isAdding) && styles.disabledButton,
                        ]}
                        activeOpacity={0.9}
                        disabled={!resultHasFood || isAdding}
                        onPress={() => void handleAddToDiary()}
                    >
                        {isAdding ? (
                            <ActivityIndicator color={colors.background} />
                        ) : (
                            <Text style={styles.resultDoneButtonText}>
                                Add to {resultMealLabel.toLowerCase()}
                            </Text>
                        )}
                    </TouchableOpacity>
                </View>

                <SequencedBottomSheetModal
                    visible={isMealPickerOpen}
                    onClose={() => setMealPickerOpen(false)}
                    sheetStyle={styles.sheet}
                    containerStyle={styles.sheetContainer}
                    backdropColor={colors.overlay}
                >
                    {(closeSheet) => (
                        <>
                            <View style={styles.sheetHandle} />
                            <Text style={styles.sheetEyebrow}>Diary</Text>
                            <Text style={styles.sheetTitle}>Add to which meal?</Text>
                            {renderMealOptions((meal) => {
                                setSelectedMeal(meal);
                                closeSheet();
                            })}
                        </>
                    )}
                </SequencedBottomSheetModal>

                {sheets}
            </SafeAreaView>
        );
    }

    // From here down the camera only matters while there is no photo yet. One
    // picked from the library needs no camera permission to be analysed.
    // Permission still resolving on first mount.
    if (!permission && !capturedImage) {
        return (
            <SafeAreaView style={styles.container}>
                <StatusBar barStyle="light-content" />
                {renderHeader("Scan meal")}
                <View style={styles.centerContent}>
                    <ActivityIndicator color={colors.accent} />
                </View>
            </SafeAreaView>
        );
    }

    // Permission not yet granted: ask, or guide to settings if blocked.
    // devCameraAllowed is the Expo Go test override and is always false in a
    // real build, so it can never open the camera for someone who declined.
    if (permission && !permission.granted && !devCameraAllowed && !capturedImage) {
        return (
            <SafeAreaView style={styles.container}>
                <StatusBar barStyle="light-content" />
                {renderHeader("Scan meal")}
                <View style={styles.centerContent}>
                    <View style={styles.iconBadge}>
                        <Camera color={colors.accent} size={30} />
                    </View>
                    <Text style={styles.stateTitle}>Camera access needed</Text>
                    {/* Asked inline, on the screen the answer applies to. A
                        camera preview cannot render without the grant, so this
                        state has to exist -- but it carries the request itself
                        rather than stacking a dialog on top of it. */}
                    <Text style={styles.stateText}>
                        {isExpoGo
                            ? EXPO_GO_PERMISSION_MESSAGE
                            : "Aurax Fit needs your camera to photograph meals and estimate their nutrition."}
                    </Text>
                    <TouchableOpacity
                        accessibilityRole="button"
                        style={styles.primaryButton}
                        activeOpacity={0.88}
                        disabled={isRequestingCamera}
                        onPress={() => {
                            // Expo Go cannot open the real prompt, so the
                            // stand-in dialog takes its place here too.
                            if (isExpoGo) {
                                promptDevPermission("camera");
                                return;
                            }
                            if (!permission.canAskAgain) {
                                void Linking.openSettings();
                                return;
                            }
                            setRequestingCamera(true);
                            void requestPermission().finally(() =>
                                setRequestingCamera(false)
                            );
                        }}
                    >
                        {isRequestingCamera ? (
                            <ActivityIndicator color={colors.onAccent} />
                        ) : (
                            <Text style={styles.primaryButtonText}>
                                {permission.canAskAgain
                                    ? "Allow camera"
                                    : "Open settings"}
                            </Text>
                        )}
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
            <StatusBar barStyle="light-content" />
            {renderHeader("Scan meal")}

            <View style={styles.cameraWrap}>
                {/* Once there is a photo the preview has done its job: the
                    shot stands in for it and the camera is released. */}
                {capturedImage ? (
                    <Image
                        source={{ uri: capturedImage.uri }}
                        style={styles.capturedPhoto}
                        resizeMode="cover"
                        accessibilityLabel="The photo you took"
                    />
                ) : isCameraLive ? (
                    <CameraView ref={cameraRef} style={StyleSheet.absoluteFill} facing="back" />
                ) : null}

                {!capturedImage ? (
                    <View style={styles.overlay} pointerEvents="none">
                        <View style={styles.reticle}>
                            <Sparkles color={colors.accentSecondary} size={44} strokeWidth={1.5} />
                        </View>
                    </View>
                ) : null}

                {isCameraIdle && !capturedImage && !isWorking && !errorMessage ? (
                    <View style={styles.statusOverlay}>
                        <Text style={styles.errorTitle}>Camera paused</Text>
                        <Text style={styles.errorText}>
                            It switches off after a while to save battery.
                        </Text>
                        <TouchableOpacity
                            accessibilityRole="button"
                            style={styles.primaryButton}
                            activeOpacity={0.88}
                            onPress={() => setCameraIdle(false)}
                        >
                            <Camera color={colors.onAccent} size={16} />
                            <Text style={styles.primaryButtonText}>Resume camera</Text>
                        </TouchableOpacity>
                    </View>
                ) : null}

                {isWorking ? (
                    <View style={styles.statusOverlay}>
                        {scanningImageUri ? (
                            <Image
                                source={{ uri: scanningImageUri }}
                                style={styles.statusOverlayThumb}
                                resizeMode="cover"
                                accessibilityLabel="The photo being analysed"
                            />
                        ) : null}
                        {/* A photo on screen means the AI is working on it --
                            15-25s -- so show how far along it is. The quick
                            capture and prepare steps keep the spinner. */}
                        {scanningImageUri ? (
                            <ScanProgress
                                expectedMs={MEAL_SCAN_EXPECTED_MS}
                                steps={MEAL_SCAN_STEPS}
                            />
                        ) : (
                            <>
                                <ActivityIndicator color={colors.accent} size="large" />
                                <Text style={styles.statusOverlayText}>{workingLabel}</Text>
                            </>
                        )}
                        {/* The spinner and its label already say a scan is
                            running. The one thing worth the room is the caveat
                            on the numbers it is about to show. */}
                        {scanningImageUri ? (
                            <Text style={styles.statusOverlaySubtext}>
                                {MEAL_SCAN_ACCURACY_NOTE}
                            </Text>
                        ) : null}
                    </View>
                ) : null}

                {errorMessage ? (
                    <View style={styles.statusOverlay}>
                        <Text style={styles.errorTitle}>Scan failed</Text>
                        <Text style={styles.errorText}>{errorMessage}</Text>
                        <TouchableOpacity
                            style={styles.primaryButton}
                            activeOpacity={0.88}
                            onPress={() => void handleRetryScan()}
                        >
                            <RefreshCw color={colors.onAccent} size={16} />
                            <Text style={styles.primaryButtonText}>Try again</Text>
                        </TouchableOpacity>
                        {/* "Try again" re-sends the photo already taken, so
                            starting over needs its own way out. */}
                        {capturedImage ? (
                            <TouchableOpacity
                                accessibilityRole="button"
                                style={styles.secondaryButton}
                                activeOpacity={0.88}
                                onPress={resetScanner}
                            >
                                <Camera color={colors.accent} size={16} />
                                <Text style={styles.secondaryButtonText}>Retake photo</Text>
                            </TouchableOpacity>
                        ) : null}
                        {result ? (
                            <TouchableOpacity
                                accessibilityRole="button"
                                style={styles.secondaryButton}
                                activeOpacity={0.88}
                                onPress={() => setErrorMessage(null)}
                            >
                                <Text style={styles.secondaryButtonText}>Back to results</Text>
                            </TouchableOpacity>
                        ) : null}
                    </View>
                ) : null}
            </View>

            {isWorking || errorMessage ? (
                <View style={[styles.footer, { paddingBottom: bottomInset }]}>
                    <Text style={styles.footerText}>
                        {isWorking
                            ? "Hold steady…"
                            : "Fill the frame with your meal, then capture for an AI estimate."}
                    </Text>
                </View>
            ) : capturedImage ? (
                // A photo with nothing running on it: the note sheet was the
                // way in, and after closing the coin sheet without buying this
                // is the way back to it.
                <View style={[styles.capturePanel, { paddingBottom: bottomInset }]}>
                    <View style={styles.hintActionRow}>
                        <TouchableOpacity
                            accessibilityRole="button"
                            style={styles.hintSkipButton}
                            activeOpacity={0.88}
                            onPress={resetScanner}
                        >
                            <Text style={styles.hintSkipButtonText}>Retake photo</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            accessibilityRole="button"
                            style={[styles.primaryButton, styles.hintPrimaryButton]}
                            activeOpacity={0.88}
                            onPress={() => {
                                setFixingResult(false);
                                setHintSheetOpen(true);
                            }}
                        >
                            <Sparkles color={colors.onAccent} size={16} strokeWidth={2.2} />
                            <Text style={styles.primaryButtonText}>Scan this photo</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            ) : (
                <View style={[styles.capturePanel, { paddingBottom: bottomInset }]}>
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
            )}

            {sheets}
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
        paddingBottom: RESULT_SCROLL_BOTTOM_PADDING,
    },
    resultHero: {
        height: 338,
        position: "relative",
        overflow: "hidden",
        backgroundColor: "#050505",
    },
    resultHeroImage: {
        ...StyleSheet.absoluteFill,
        width: "100%",
        height: "100%",
    },
    resultHeroFallback: {
        ...StyleSheet.absoluteFill,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.surfaceMuted,
    },
    resultHeroShade: {
        ...StyleSheet.absoluteFill,
        backgroundColor: "rgba(0, 0, 0, 0.22)",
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
    nutrientCard: {
        borderRadius: radii.input,
        borderWidth: 1,
        borderColor: colors.borderSoft,
        backgroundColor: colors.surface,
        overflow: "hidden",
    },
    nutrientToggle: {
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.md,
    },
    nutrientToggleCopy: {
        flex: 1,
        minWidth: 0,
    },
    nutrientToggleTitle: {
        fontFamily: fonts.bodyStrong,
        fontSize: 15,
        lineHeight: 20,
        color: colors.text,
        ...textRenderingFix,
    },
    nutrientToggleHint: {
        fontFamily: fonts.label,
        fontSize: 12,
        lineHeight: 16,
        color: colors.textMuted,
        ...textRenderingFix,
    },
    nutrientList: {
        borderTopWidth: 1,
        borderTopColor: colors.borderSoft,
        paddingHorizontal: spacing.md,
        paddingBottom: spacing.md,
    },
    nutrientRow: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: spacing.md,
        paddingVertical: spacing.sm,
    },
    nutrientLabel: {
        flex: 1,
        minWidth: 0,
        fontFamily: fonts.body,
        fontSize: 14,
        lineHeight: 19,
        color: colors.textMuted,
        ...textRenderingFix,
    },
    nutrientValue: {
        fontFamily: fonts.bodyStrong,
        fontSize: 14,
        lineHeight: 19,
        color: colors.text,
        ...textRenderingFix,
    },
    nutrientValueMissing: {
        color: colors.textMuted,
    },
    nutrientFootnote: {
        marginTop: spacing.sm,
        fontFamily: fonts.body,
        fontSize: 12,
        lineHeight: 16,
        color: colors.textMuted,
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
    capturedPhoto: {
        ...StyleSheet.absoluteFill,
        width: "100%",
        height: "100%",
    },
    overlay: {
        ...StyleSheet.absoluteFill,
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
        ...StyleSheet.absoluteFill,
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
    statusOverlayThumb: {
        width: 132,
        height: 132,
        borderRadius: radii.input,
        borderWidth: 1,
        borderColor: "rgba(255, 255, 255, 0.18)",
    },
    statusOverlaySubtext: {
        ...type.caption,
        color: colors.textMuted,
        textAlign: "center",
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
    sheetContainer: {
        // The sheet's margin from the screen edge. The modal adds the safe area
        // on top of this, so the navigation bar never eats into it.
        padding: spacing.lg,
    },
    sheet: {
        width: "100%",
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
    },
    hintHeader: {
        flexDirection: "row",
        alignItems: "flex-start",
        gap: spacing.md,
    },
    hintThumb: {
        width: 66,
        height: 66,
        borderRadius: radii.input,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surfaceMuted,
    },
    hintHeaderCopy: {
        flex: 1,
        minWidth: 0,
    },
    hintHelperText: {
        ...type.caption,
        color: colors.textMuted,
        marginTop: spacing.xs,
        lineHeight: 17,
    },
    hintCounter: {
        ...type.caption,
        color: colors.textMuted,
        alignSelf: "flex-end",
    },
    mealChooserGrid: {
        alignSelf: "stretch",
        marginTop: spacing.sm,
    },
    mealChangeChip: {
        minHeight: 34,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.xs,
        paddingHorizontal: spacing.md,
        borderRadius: radii.pill,
        borderWidth: 1,
        borderColor: colors.accentBorder,
        backgroundColor: colors.accentSoft,
    },
    mealChangeChipText: {
        ...type.label,
        color: colors.accent,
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
