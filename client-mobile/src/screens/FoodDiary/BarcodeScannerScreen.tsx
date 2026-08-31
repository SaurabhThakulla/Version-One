import React, { useCallback, useRef, useState } from "react";
import {
    ActivityIndicator,
    Linking,
    ScrollView,
    StatusBar,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useIsFocused } from "@react-navigation/native";
import {
    BarcodeScanningResult,
    CameraView,
    useCameraPermissions,
} from "expo-camera";
import axios from "axios";
import {
    ArrowLeft,
    Barcode,
    Camera,
    Droplet,
    Drumstick,
    Flame,
    Pencil,
    RefreshCw,
    ScanLine,
    Wheat,
} from "lucide-react-native";

import {
    BarcodeFood,
    BarcodeFoodDiaryResponse,
    FoodDiaryMeal,
    getFoodDiaryFoodByBarcode,
} from "../../api/foodDiary";
import { useAddSelectedFoodDiaryMealMutation } from "../../hooks/mutations/useFoodDiaryMutation";
import { useUsageUnlock } from "../../hooks/useUsageUnlock";
import UnlockWithCoinsSheet from "../../components/ui/UnlockWithCoinsSheet";
import SequencedBottomSheetModal from "../../components/ui/SequencedBottomSheetModal";
import { useAuthStore } from "../../store/authStore";
import { RootStackParamList } from "../../types/types";
import { getLocalDateKey } from "../../utils/date";
import { useBottomSafeInset } from "../../utils/safeArea";
import {
    colors,
    createThemedStyles,
    fonts,
    getStatusBarStyle,
    radii,
    spacing,
    textRenderingFix,
    type,
} from "../../styling/theme";

type Props = NativeStackScreenProps<RootStackParamList, "BarcodeScannerScreen">;

// Standard retail food barcode symbologies. UPC-E is included; the scanner
// reports its expanded form so the backend still sees 8/12/13/14 digits.
const BARCODE_TYPES = ["ean13", "ean8", "upc_a", "upc_e"] as const;
const VALID_BARCODE_LENGTHS = new Set([8, 12, 13, 14]);

const isValidBarcode = (value: string) =>
    /^\d+$/.test(value) && VALID_BARCODE_LENGTHS.has(value.length);

type MealType = FoodDiaryMeal["mealType"];
type BarcodeResultSource = BarcodeFoodDiaryResponse["data"]["source"];

const MEAL_OPTIONS: Array<{ key: MealType; label: string }> = [
    { key: "breakfast", label: "Breakfast" },
    { key: "lunch", label: "Lunch" },
    { key: "dinner", label: "Dinner" },
    { key: "snack", label: "Snack" },
];

const getTodayKey = getLocalDateKey;

// Clears the docked action bar so the last card is never trapped under it.
const RESULT_SCROLL_BOTTOM_PADDING = 132;

const getMealLabel = (meal: MealType | null | undefined) =>
    MEAL_OPTIONS.find((option) => option.key === meal)?.label ?? "Meal";

const formatMacro = (value: number | undefined) => `${Math.round(value ?? 0)}g`;
const formatCalories = (value: number | undefined) => `${Math.round(value ?? 0).toLocaleString()} kcal`;
const formatServing = (food: BarcodeFood) => `${food.servingSize} ${food.servingUnit}`.trim();

const getCategoryLabel = (value: string | null) =>
    value ? value.replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase()) : "Food";

const getSourceLabel = (source: BarcodeResultSource) =>
    source === "open_food_facts" ? "Open Food Facts" : "Aurax Fit food library";

// The outcome of a lookup, held while the user reviews and confirms it.
type PendingResult =
    | { kind: "found"; food: BarcodeFood; source: BarcodeResultSource }
    | { kind: "notFound"; barcode: string };

const getErrorMessage = (error: unknown) => {
    if (axios.isAxiosError<{ message?: string }>(error)) {
        if (!error.response) {
            return "Network error. Check your connection and try again.";
        }

        return error.response.data?.message ?? "Could not look up this barcode.";
    }

    return "Something went wrong. Please try again.";
};

export default function BarcodeScannerScreen({ navigation, route }: Props) {
    const { mealType, diaryDate } = route.params ?? {};
    const resolvedDate = diaryDate ?? getTodayKey();
    const isFocused = useIsFocused();
    const token = useAuthStore((state) => state.accessToken);
    const addFoodMutation = useAddSelectedFoodDiaryMealMutation(resolvedDate);
    const [permission, requestPermission] = useCameraPermissions();
    // Android draws this screen edge to edge, so anything docked at the bottom
    // sits under the system navigation bar unless it carries the inset itself.
    const bottomInset = useBottomSafeInset();

    // Synchronous lock: onBarcodeScanned fires many times per second, so a ref
    // prevents firing multiple lookups before React re-renders.
    const lockRef = useRef(false);
    const [isLooking, setIsLooking] = useState(false);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    // Hold the lookup result for the Meal Scan-style review and confirmation view.
    const [pendingResult, setPendingResult] = useState<PendingResult | null>(null);
    // Meal is known up-front when launched from a meal context; otherwise the
    // user picks it before the camera opens, so a scan always has somewhere to
    // go the moment it lands.
    const [selectedMeal, setSelectedMeal] = useState<MealType | null>(mealType ?? null);
    const [isMealPickerOpen, setMealPickerOpen] = useState(false);
    const [isAdding, setIsAdding] = useState(false);
    const [addError, setAddError] = useState<string | null>(null);
    // Running out of barcode lookups offers a coin unlock rather than a dead end.
    const usageUnlock = useUsageUnlock("barcode_scan");
    const lastBarcodeRef = useRef<string | null>(null);

    // Scanning again keeps the chosen meal: it was answered before the camera
    // ever opened, and asking again on every retry would be a dead end.
    const resetScanner = useCallback(() => {
        lockRef.current = false;
        setErrorMessage(null);
        setIsLooking(false);
        setPendingResult(null);
        setIsAdding(false);
        setAddError(null);
    }, []);

    // Add known products with their default serving. Unknown products still need
    // manual nutrition data before they can be logged.
    const proceedWithMeal = useCallback(
        async (result: PendingResult, meal: MealType) => {
            if (result.kind === "found") {
                const servingSize = Number(result.food.servingSize);
                if (!Number.isFinite(servingSize) || servingSize <= 0) {
                    setAddError("This product is missing a valid serving size.");
                    return;
                }

                setIsAdding(true);
                setAddError(null);

                try {
                    const response = await addFoodMutation.mutateAsync({
                        food: {
                            source: result.source,
                            id: result.source === "open_food_facts"
                                ? result.food.barcode ?? result.food.id
                                : result.food.id,
                        },
                        quantity: servingSize,
                        servingUnit: result.food.servingUnit,
                        mealType: meal,
                        diaryDate: resolvedDate,
                    });

                    if (response.success) {
                        navigation.reset({ index: 0, routes: [{ name: "DiaryScreen" }] });
                        return;
                    }

                    setIsAdding(false);
                    setAddError(response.message || "Could not add this food to your diary.");
                } catch (error) {
                    setIsAdding(false);
                    setAddError(getErrorMessage(error));
                }
                return;
            }

            navigation.replace("CreateFoodScreen", {
                mealType: meal,
                diaryDate: resolvedDate,
                barcode: result.barcode,
            });
        },
        [addFoodMutation, navigation, resolvedDate]
    );

    const handleBarcodeScanned = useCallback(
        async (scan: BarcodeScanningResult) => {
            const barcode = scan.data?.trim() ?? "";

            // Ignore partial/garbage reads without locking so the user can keep aiming.
            if (lockRef.current || !isValidBarcode(barcode)) {
                return;
            }

            lockRef.current = true;
            setErrorMessage(null);
            setIsLooking(true);

            if (!token) {
                setIsLooking(false);
                setErrorMessage("Your session expired. Please sign in again.");
                return;
            }

            let result: PendingResult;
            try {
                const response = await getFoodDiaryFoodByBarcode(token, barcode);
                const food = response.data.food;
                result = {
                    kind: "found",
                    food,
                    source: response.data.source,
                };
            } catch (error) {
                // 404 = product not found locally or on Open Food Facts → add manually.
                if (axios.isAxiosError(error) && error.response?.status === 404) {
                    result = { kind: "notFound", barcode };
                } else {
                    setIsLooking(false);

                    // The daily cap offers a coin unlock instead of an error.
                    // The barcode is kept so the unlock can look it up rather
                    // than asking the user to line the product up again.
                    if (await usageUnlock.handleLimitError(error)) {
                        lastBarcodeRef.current = barcode;
                        return;
                    }

                    setErrorMessage(getErrorMessage(error));
                    return;
                }
            }

            // Match the meal-scan flow: always show a review screen before adding.
            // The meal is already settled by this point, either from the route or
            // from the picker the screen opens with.
            setIsLooking(false);
            setPendingResult(result);
        },
        [token, usageUnlock]
    );

    const handleUnlockScan = useCallback(async () => {
        if (!(await usageUnlock.unlock())) {
            return;
        }

        const barcode = lastBarcodeRef.current;
        if (!barcode) {
            return;
        }

        // handleBarcodeScanned refuses while the lock is held, and the failed
        // lookup left it held so the camera would stop re-firing.
        lockRef.current = false;
        await handleBarcodeScanned({ data: barcode } as BarcodeScanningResult);
    }, [handleBarcodeScanned, usageUnlock]);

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
                        onPress={() => {
                            setAddError(null);
                            onSelect(meal.key);
                        }}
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

    // Asked before the camera so a scan has somewhere to go the moment it lands.
    // Only reachable when the screen was opened without a meal context (the Home
    // quick action); everywhere else the meal arrives in the route.
    if (!selectedMeal) {
        return (
            <SafeAreaView style={styles.container} edges={["top", "bottom"]}>
                <StatusBar barStyle={getStatusBarStyle()} />
                {renderHeader("Scan barcode")}
                <View style={styles.centerContent}>
                    <View style={styles.iconBadge}>
                        <Barcode color={colors.accent} size={30} />
                    </View>
                    <Text style={styles.stateTitle}>Which meal is this?</Text>
                    <Text style={styles.stateText}>
                        Pick the meal first and the product goes straight into
                        your diary once it is scanned.
                    </Text>
                    <View style={styles.mealChooserGrid}>
                        {renderMealOptions(setSelectedMeal)}
                    </View>
                </View>
            </SafeAreaView>
        );
    }

    if (pendingResult) {
        const isFound = pendingResult.kind === "found";
        const food = isFound ? pendingResult.food : null;
        const barcodeValue = isFound
            ? pendingResult.food.barcode ?? pendingResult.food.id
            : pendingResult.barcode;
        const sourceLabel = pendingResult.kind === "found"
            ? getSourceLabel(pendingResult.source)
            : null;
        const resultMealLabel = getMealLabel(selectedMeal);
        const macroTiles = food ? [
            {
                key: "calories",
                label: "Calories",
                value: formatCalories(food.nutrients.macro.calories),
                Icon: Flame,
                tint: colors.text,
                soft: colors.surface,
            },
            {
                key: "carbs",
                label: "Carbs",
                value: formatMacro(food.nutrients.macro.carbs),
                Icon: Wheat,
                tint: colors.warning,
                soft: colors.warningSoft,
            },
            {
                key: "protein",
                label: "Protein",
                value: formatMacro(food.nutrients.macro.protein),
                Icon: Drumstick,
                tint: colors.danger,
                soft: colors.dangerSoft,
            },
            {
                key: "fat",
                label: "Fats",
                value: formatMacro(food.nutrients.macro.fat),
                Icon: Droplet,
                tint: colors.accentSecondary,
                soft: colors.accentSoft,
            },
        ] : [];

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
                        <View style={styles.resultHeroFallback}>
                            <Barcode color="#FFFFFF" size={112} strokeWidth={1.25} />
                        </View>
                        <View style={styles.resultHeroShade} />
                        <View style={styles.resultBarcodeChip}>
                            <ScanLine color={colors.accent} size={18} strokeWidth={2} />
                            <Text style={styles.resultBarcodeValue}>{barcodeValue}</Text>
                        </View>
                    </View>

                    <View style={styles.resultPanel}>
                        <View style={styles.resultMealHeader}>
                            <View style={styles.resultTitleBlock}>
                                <Text style={styles.resultMealType}>
                                    {isFound
                                        ? resultMealLabel
                                        : `New food for ${resultMealLabel.toLowerCase()}`}
                                </Text>
                                <Text style={styles.resultMealTitle} numberOfLines={2}>
                                    {food?.name ?? "Product not found"}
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

                        {food ? (
                            <>
                                <Text style={styles.resultProductMeta} numberOfLines={2}>
                                    {[food.brandname, getCategoryLabel(food.foodCategory)]
                                        .filter(Boolean)
                                        .join(" - ")}
                                </Text>
                                <Text style={styles.resultEstimateText}>
                                    Per {formatServing(food)} - {sourceLabel}
                                </Text>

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
                                            </View>
                                        );
                                    })}
                                </View>

                                <View style={styles.productDetailsCard}>
                                    <View style={styles.productDetailRow}>
                                        <Text style={styles.productDetailLabel}>Serving</Text>
                                        <Text style={styles.productDetailValue}>{formatServing(food)}</Text>
                                    </View>
                                    <View style={styles.productDetailDivider} />
                                    <View style={styles.productDetailRow}>
                                        <Text style={styles.productDetailLabel}>Product source</Text>
                                        <Text style={styles.productDetailValue}>{sourceLabel}</Text>
                                    </View>
                                </View>
                            </>
                        ) : (
                            <View style={styles.resultEmptyCard}>
                                <Text style={styles.resultEmptyTitle}>No product found</Text>
                                <Text style={styles.resultEmptyText}>
                                    We do not have this barcode in our product database yet. We will support it soon.
                                </Text>
                            </View>
                        )}

                        {addError ? <Text style={styles.addErrorText}>{addError}</Text> : null}
                    </View>
                </ScrollView>

                <View style={[styles.resultActionBar, { paddingBottom: bottomInset }]}>
                    <TouchableOpacity
                        style={styles.resultFixButton}
                        activeOpacity={0.88}
                        disabled={isAdding}
                        onPress={resetScanner}
                    >
                        <RefreshCw color={colors.text} size={17} strokeWidth={2.2} />
                        <Text style={styles.resultFixButtonText}>Scan again</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={[
                            styles.resultDoneButton,
                            isAdding && styles.disabledButton,
                        ]}
                        activeOpacity={0.9}
                        disabled={isAdding}
                        onPress={() => void proceedWithMeal(pendingResult, selectedMeal)}
                    >
                        {isAdding ? (
                            <ActivityIndicator color={colors.background} />
                        ) : (
                            <Text style={styles.resultDoneButtonText}>
                                {isFound
                                    ? `Add to ${resultMealLabel.toLowerCase()}`
                                    : "Add product"}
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
            </SafeAreaView>
        );
    }

    // Permission still resolving on first mount.
    if (!permission) {
        return (
            <SafeAreaView style={styles.container}>
                <StatusBar barStyle={getStatusBarStyle()} />
                {renderHeader("Scan barcode")}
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
                <StatusBar barStyle={getStatusBarStyle()} />
                {renderHeader("Scan barcode")}
                <View style={styles.centerContent}>
                    <View style={styles.iconBadge}>
                        <Camera color={colors.accent} size={30} />
                    </View>
                    <Text style={styles.stateTitle}>Camera access needed</Text>
                    <Text style={styles.stateText}>
                        Aurax Fit needs your camera to scan food barcodes and add products to your diary.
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
                </View>
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={styles.container} edges={["top"]}>
            <StatusBar barStyle="light-content" />
            {renderHeader("Scan barcode")}

            <View style={styles.cameraWrap}>
                {isFocused ? (
                    <CameraView
                        style={StyleSheet.absoluteFill}
                        facing="back"
                        barcodeScannerSettings={{ barcodeTypes: [...BARCODE_TYPES] }}
                        onBarcodeScanned={
                            lockRef.current || isLooking || errorMessage || pendingResult
                                ? undefined
                                : handleBarcodeScanned
                        }
                    />
                ) : null}

                <View style={styles.overlay} pointerEvents="none">
                    <View style={styles.reticle}>
                        <ScanLine color={colors.accentSecondary} size={48} strokeWidth={1.5} />
                    </View>
                </View>

                {isLooking ? (
                    <View style={styles.statusOverlay}>
                        <ActivityIndicator color={colors.accent} size="large" />
                        <Text style={styles.statusOverlayText}>Looking up product…</Text>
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
                            <Text style={styles.primaryButtonText}>Scan again</Text>
                        </TouchableOpacity>
                    </View>
                ) : null}
            </View>

            <View style={[styles.footer, { paddingBottom: bottomInset }]}>
                <Text style={styles.footerText}>
                    {isLooking
                        ? "Hold steady…"
                        : "Point your camera at a product barcode (EAN-13, EAN-8, UPC-A, UPC-E)."}
                </Text>
            </View>

            <UnlockWithCoinsSheet
                visible={usageUnlock.isSheetVisible}
                feature="barcode_scan"
                credits={usageUnlock.credits}
                coinBalance={usageUnlock.coinBalance}
                isPurchasing={usageUnlock.isPurchasing}
                error={usageUnlock.error}
                onClose={() => {
                    // Closing without buying leaves the camera able to fire
                    // again, so a second attempt does not need a screen reset.
                    lockRef.current = false;
                    usageUnlock.closeSheet();
                }}
                onUnlock={() => void handleUnlockScan()}
            />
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
        height: 320,
        position: "relative",
        overflow: "hidden",
        backgroundColor: "#050505",
    },
    resultHeroFallback: {
        ...StyleSheet.absoluteFillObject,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "#101827",
    },
    resultHeroShade: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: "rgba(0, 0, 0, 0.18)",
    },
    resultBarcodeChip: {
        position: "absolute",
        left: spacing.xl,
        right: spacing.xl,
        bottom: 52,
        minHeight: 52,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: spacing.sm,
        paddingHorizontal: spacing.md,
        borderRadius: radii.input,
        backgroundColor: colors.card,
        shadowColor: "#000000",
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.18,
        shadowRadius: 16,
        elevation: 6,
    },
    resultBarcodeValue: {
        fontFamily: fonts.bodyStrong,
        fontSize: 16,
        lineHeight: 21,
        color: colors.text,
        letterSpacing: 1.2,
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
    resultProductMeta: {
        ...type.body,
        color: colors.textMuted,
        textTransform: "capitalize",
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
    productDetailsCard: {
        paddingHorizontal: spacing.md,
        borderRadius: radii.input,
        borderWidth: 1,
        borderColor: colors.borderSoft,
        backgroundColor: colors.surface,
    },
    productDetailRow: {
        minHeight: 48,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: spacing.md,
    },
    productDetailLabel: {
        ...type.caption,
        color: colors.textMuted,
    },
    productDetailValue: {
        flex: 1,
        ...type.caption,
        color: colors.text,
        fontFamily: fonts.bodyStrong,
        textAlign: "right",
    },
    productDetailDivider: {
        height: 1,
        backgroundColor: colors.borderSoft,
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
        width: "70%",
        aspectRatio: 1.6,
        borderRadius: radii.card,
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
    footer: {
        paddingHorizontal: spacing.xxl,
        paddingVertical: spacing.lg,
    },
    footerText: {
        ...type.caption,
        color: colors.textMuted,
        textAlign: "center",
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
    disabledButton: {
        opacity: 0.6,
    },
    addErrorText: {
        ...type.caption,
        color: colors.danger,
        marginTop: spacing.xs,
    },
}));
