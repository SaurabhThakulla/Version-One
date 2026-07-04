import React, { useCallback, useRef, useState } from "react";
import {
    ActivityIndicator,
    Linking,
    Modal,
    Pressable,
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
import { ArrowLeft, Camera, RefreshCw, ScanLine } from "lucide-react-native";

import {
    BarcodeFood,
    BarcodeFoodDiaryResponse,
    FoodDiaryMeal,
    getFoodDiaryFoodByBarcode,
} from "../../api/foodDiary";
import { useAddSelectedFoodDiaryMealMutation } from "../../hooks/mutations/useFoodDiaryMutation";
import { useAuthStore } from "../../store/authStore";
import { RootStackParamList } from "../../types/types";
import { getLocalDateKey } from "../../utils/date";
import {
    colors,
    createThemedStyles,
    fonts,
    getStatusBarStyle,
    radii,
    spacing,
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

const formatMacro = (value: number | undefined) => `${Math.round(value ?? 0)}g`;
const formatCalories = (value: number | undefined) => `${Math.round(value ?? 0).toLocaleString()} kcal`;
const formatServing = (food: BarcodeFood) => `${food.servingSize} ${food.servingUnit}`.trim();

const getCategoryLabel = (value: string | null) =>
    value ? value.replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase()) : "Food";

// The outcome of a lookup, held while we ask which meal to add it to.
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

    // Synchronous lock: onBarcodeScanned fires many times per second, so a ref
    // prevents firing multiple lookups before React re-renders.
    const lockRef = useRef(false);
    const [isLooking, setIsLooking] = useState(false);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    // Set when a scan succeeded but no meal was provided (Home flow): we hold the
    // result and ask which meal to add it to before navigating.
    const [pendingResult, setPendingResult] = useState<PendingResult | null>(null);

    const resetScanner = useCallback(() => {
        lockRef.current = false;
        setErrorMessage(null);
        setIsLooking(false);
        setPendingResult(null);
    }, []);

    // Add known products with their default serving. Unknown products still need
    // manual nutrition data before they can be logged.
    const proceedWithMeal = useCallback(
        async (result: PendingResult, meal: MealType) => {
            if (result.kind === "found") {
                const servingSize = Number(result.food.servingSize);
                if (!Number.isFinite(servingSize) || servingSize <= 0) {
                    setPendingResult(null);
                    setIsLooking(false);
                    setErrorMessage("This product is missing a valid serving size.");
                    return;
                }

                setPendingResult(null);
                setIsLooking(true);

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

                    setIsLooking(false);
                    setErrorMessage(response.message || "Could not add this food to your diary.");
                } catch (error) {
                    setIsLooking(false);
                    setErrorMessage(getErrorMessage(error));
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
                    setErrorMessage(getErrorMessage(error));
                    return;
                }
            }

            // Meal already chosen (came from a meal's "Add food") → go straight to it.
            // Otherwise ask which meal before continuing (Home quick-action flow).
            if (mealType) {
                await proceedWithMeal(result, mealType);
            } else {
                setIsLooking(false);
                setPendingResult(result);
            }
        },
        [mealType, proceedWithMeal, token]
    );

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
                <StatusBar barStyle={getStatusBarStyle()} backgroundColor={colors.background} />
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
                <StatusBar barStyle={getStatusBarStyle()} backgroundColor={colors.background} />
                {renderHeader("Scan barcode")}
                <View style={styles.centerContent}>
                    <View style={styles.iconBadge}>
                        <Camera color={colors.accent} size={30} />
                    </View>
                    <Text style={styles.stateTitle}>Camera access needed</Text>
                    <Text style={styles.stateText}>
                        Aurax.Fit needs your camera to scan food barcodes and add products to your diary.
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
            <StatusBar barStyle="light-content" backgroundColor="#000000" />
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

            <View style={styles.footer}>
                <Text style={styles.footerText}>
                    {isLooking
                        ? "Hold steady…"
                        : "Point your camera at a product barcode (EAN-13, EAN-8, UPC-A, UPC-E)."}
                </Text>
            </View>

            <Modal
                visible={pendingResult !== null}
                transparent
                animationType="fade"
                onRequestClose={resetScanner}
            >
                <View style={styles.sheetBackdrop}>
                    <Pressable style={StyleSheet.absoluteFill} onPress={resetScanner} />
                    <View style={styles.sheet}>
                        <Text style={styles.sheetEyebrow}>
                            {pendingResult?.kind === "notFound"
                                ? "Product not found — add it to"
                                : "Add to"}
                        </Text>
                        <Text style={styles.sheetTitle}>Which meal?</Text>

                        {pendingResult?.kind === "found" ? (
                            <View style={styles.productCard}>
                                <View style={styles.productTopRow}>
                                    <View style={styles.productIconWrap}>
                                        <Text style={styles.productIconText}>N</Text>
                                    </View>
                                    <View style={styles.productCopy}>
                                        <Text style={styles.productName} numberOfLines={2}>
                                            {pendingResult.food.name}
                                        </Text>
                                        <Text style={styles.productMeta} numberOfLines={1}>
                                            {[pendingResult.food.brandname, getCategoryLabel(pendingResult.food.foodCategory)]
                                                .filter(Boolean)
                                                .join(" - ")}
                                        </Text>
                                    </View>
                                </View>

                                <View style={styles.caloriePanel}>
                                    <Text style={styles.calorieValue}>
                                        {formatCalories(pendingResult.food.nutrients.macro.calories)}
                                    </Text>
                                    <Text style={styles.calorieLabel}>
                                        per {formatServing(pendingResult.food)}
                                    </Text>
                                </View>

                                <View style={styles.macroGrid}>
                                    <View style={styles.macroPill}>
                                        <Text style={styles.macroLabel}>Protein</Text>
                                        <Text style={styles.macroValue}>{formatMacro(pendingResult.food.nutrients.macro.protein)}</Text>
                                    </View>
                                    <View style={styles.macroPill}>
                                        <Text style={styles.macroLabel}>Carbs</Text>
                                        <Text style={styles.macroValue}>{formatMacro(pendingResult.food.nutrients.macro.carbs)}</Text>
                                    </View>
                                    <View style={styles.macroPill}>
                                        <Text style={styles.macroLabel}>Fat</Text>
                                        <Text style={styles.macroValue}>{formatMacro(pendingResult.food.nutrients.macro.fat)}</Text>
                                    </View>
                                </View>
                            </View>
                        ) : pendingResult?.kind === "notFound" ? (
                            <View style={styles.productCard}>
                                <Text style={styles.productName}>Barcode not in the food library</Text>
                                <Text style={styles.productMeta}>{pendingResult.barcode}</Text>
                                <Text style={styles.notFoundCopy}>
                                    Add the product once with its serving and nutrients, then it will be ready next time.
                                </Text>
                            </View>
                        ) : null}

                        <View style={styles.mealGrid}>
                            {MEAL_OPTIONS.map((meal) => (
                                <TouchableOpacity
                                    key={meal.key}
                                    style={styles.mealButton}
                                    activeOpacity={0.88}
                                    onPress={() => {
                                        if (pendingResult) {
                                            void proceedWithMeal(pendingResult, meal.key);
                                        }
                                    }}
                                >
                                    <Text style={styles.mealButtonText}>{meal.label}</Text>
                                </TouchableOpacity>
                            ))}
                        </View>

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
    sheetEyebrow: {
        ...type.label,
        color: colors.textMuted,
    },
    sheetTitle: {
        ...type.heading,
        color: colors.text,
        marginBottom: spacing.sm,
    },
    mealGrid: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: spacing.sm,
    },
    mealButton: {
        flexGrow: 1,
        flexBasis: "47%",
        minHeight: 52,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: radii.button,
        borderWidth: 1,
        borderColor: colors.accentBorder,
        backgroundColor: colors.accentSoft,
    },
    mealButtonText: {
        ...type.body,
        color: colors.text,
        fontFamily: fonts.button,
    },
    productCard: {
        gap: spacing.md,
        padding: spacing.md,
        borderRadius: radii.card,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surface,
        marginBottom: spacing.md,
    },
    productTopRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.md,
    },
    productIconWrap: {
        width: 44,
        height: 44,
        borderRadius: radii.button,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.accentSoft,
        borderWidth: 1,
        borderColor: colors.accentBorder,
    },
    productIconText: {
        color: colors.accent,
        fontFamily: fonts.bodyStrong,
        fontSize: 18,
    },
    productCopy: {
        flex: 1,
        gap: 2,
    },
    productName: {
        ...type.body,
        color: colors.text,
        fontFamily: fonts.bodyStrong,
    },
    productMeta: {
        ...type.caption,
        color: colors.textMuted,
        textTransform: "capitalize",
    },
    caloriePanel: {
        padding: spacing.md,
        borderRadius: radii.card,
        backgroundColor: colors.accentSoft,
        borderWidth: 1,
        borderColor: colors.accentBorder,
    },
    calorieValue: {
        ...type.heading,
        color: colors.text,
    },
    calorieLabel: {
        ...type.caption,
        color: colors.textMuted,
    },
    macroGrid: {
        flexDirection: "row",
        gap: spacing.sm,
    },
    macroPill: {
        flex: 1,
        minHeight: 58,
        borderRadius: radii.card,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.card,
        padding: spacing.sm,
        justifyContent: "center",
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
    notFoundCopy: {
        ...type.caption,
        color: colors.textMuted,
        lineHeight: 17,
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
