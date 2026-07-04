import React, { useMemo, useState } from "react";
import {
    View,
    Text,
    TouchableOpacity,
    Modal,
    TextInput,
} from "react-native";
import { useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { styles } from "../../styling/Page/categoryStyles";
import { Ionicons } from "@expo/vector-icons";
import CreateActionCard from "../../components/ui/CreateActionCard";
import TopToast from "../../components/TopToast";
import { SafeAreaView } from "react-native-safe-area-context";
import SmoothScrollView from "../../components/ui/SmoothScrollView";
import { Category } from "../../api/categories";
import { useAuthStore } from "../../store/authStore";
import {
    type TaskCompletionSummary,
    useCategoriesQuery,
    useOverallTaskCompletionQuery,
} from "../../hooks/queries/useTasksQuery";
import { useWorkoutHistoryQuery } from "../../hooks/queries/useWorkoutQuery";
import { useRefreshOnFocus } from "../../hooks/queries/useRefreshOnFocus";
import {
    useAddCategoryMutation,
    useDeleteCategoryMutation,
    useUpdateCategoryMutation,
} from "../../hooks/mutations/useCategoryMutation";
import { colors } from "../../styling/theme";

type NavigationProp = NativeStackNavigationProp<any>;

type UICategory = Category & {
    short: string;
    description: string;
    tasks: string;
    completed: number;
    left: number;
    color: string;
    progress: string;
    kind: "custom" | "workout" | "nutrition";
};

const WORKOUT_GOAL_TOTAL = 1;
const BUILT_IN_CATEGORY_TITLES = new Set(["workout", "nutrition", "nutrients"]);

const padDatePart = (value: number) => String(value).padStart(2, "0");

const getLocalDateKey = (date = new Date()) =>
    `${date.getFullYear()}-${padDatePart(date.getMonth() + 1)}-${padDatePart(date.getDate())}`;

const getProgressPercent = (completed: number, total: number) =>
    total > 0 ? Math.round((completed / total) * 100) : 0;

const getTaskLabel = (total: number) =>
    `${total} task${total === 1 ? "" : "s"}`;

const getStatValue = (value: number, loading: boolean) =>
    loading ? "--" : String(value);

const toUICategory = (cat: Category, summary?: TaskCompletionSummary): UICategory => {
    const total = summary?.total ?? 0;
    const completed = summary?.completed ?? 0;
    const left = Math.max(total - completed, 0);

    return {
        ...cat,
        short: cat.title.substring(0, 2).toUpperCase(),
        description: "Tap to manage tasks",
        tasks: getTaskLabel(total),
        completed,
        left,
        color: colors.accent,
        progress: `${getProgressPercent(completed, total)}%`,
        kind: "custom",
    };
};

const createBuiltInCategories = (workoutDone: boolean): UICategory[] => {
    const workoutCompleted = workoutDone ? 1 : 0;

    return [
        {
            id: "builtin-workout",
            userid: "",
            createdAt: "",
            title: "Workout",
            short: "WO",
            description: workoutDone
                ? "Workout completed today"
                : "Open your workout splits and training logs",
            tasks: "Workout goal",
            completed: workoutCompleted,
            left: WORKOUT_GOAL_TOTAL - workoutCompleted,
            get color() {
                return colors.accent;
            },
            progress: `${getProgressPercent(workoutCompleted, WORKOUT_GOAL_TOTAL)}%`,
            kind: "workout",
        },
        {
            id: "builtin-nutrition",
            userid: "",
            createdAt: "",
            title: "Nutrition",
            short: "NU",
            description: "Open your nutrition diary and meal tracking",
            tasks: "Nutrition diary",
            completed: 0,
            left: 0,
            get color() {
                return colors.accent;
            },
            progress: "0%",
            kind: "nutrition",
        },
    ];
};

function mergeBuiltInCategories(categories: UICategory[], builtInCategories: UICategory[]) {
    const customCategories = categories.filter((category) => !BUILT_IN_CATEGORY_TITLES.has(category.title.trim().toLowerCase()));

    return [...builtInCategories, ...customCategories];
}

export default function CategoriesScreen() {
    const navigation = useNavigation<NavigationProp>();
    const [toastMsg, setToastMsg] = useState<string | null>(null);
    const [pendingDelete, setPendingDelete] = useState<{ id: string; title: string } | null>(null);
    const [openMenuCategoryId, setOpenMenuCategoryId] = useState<string | null>(null);
    const [editingCategory, setEditingCategory] = useState<{ id: string; title: string } | null>(null);
    const [editTitle, setEditTitle] = useState("");
    const token = useAuthStore((state) => state.accessToken);
    const categoriesQuery = useCategoriesQuery();
    const taskCompletionQuery = useOverallTaskCompletionQuery();
    const workoutHistoryQuery = useWorkoutHistoryQuery(Boolean(token));
    const addCategoryMutation = useAddCategoryMutation();
    const deleteCategoryMutation = useDeleteCategoryMutation();
    const updateCategoryMutation = useUpdateCategoryMutation();
    const todayDate = getLocalDateKey();
    const workoutsToday = useMemo(function () {
        return (workoutHistoryQuery.data?.sessions ?? []).filter(function (session) {
            const reference = session.finishedAt ?? session.startedAt;
            return reference ? getLocalDateKey(new Date(reference)) === todayDate : false;
        });
    }, [todayDate, workoutHistoryQuery.data?.sessions]);
    const workoutDone = workoutsToday.length > 0;
    const builtInCategories = useMemo(function () {
        return createBuiltInCategories(workoutDone);
    }, [workoutDone]);
    const taskCompletion = taskCompletionQuery.data;
    const categoryTaskSummaries = taskCompletion?.byCategory ?? {};
    const taskTotal = taskCompletion?.total ?? 0;
    const taskCompleted = taskCompletion?.completed ?? 0;
    const planTotal = taskTotal + WORKOUT_GOAL_TOTAL;
    const planCompleted = taskCompleted + (workoutDone ? 1 : 0);
    const planActive = Math.max(planTotal - planCompleted, 0);
    const statsLoading =
        (taskCompletionQuery.isLoading && !taskCompletion) ||
        (workoutHistoryQuery.isLoading && !workoutHistoryQuery.data);
    const categories = useMemo(function () {
        if (!token) {
            return builtInCategories;
        }

        if (!categoriesQuery.data?.success) {
            return builtInCategories;
        }

        return mergeBuiltInCategories(
            categoriesQuery.data.categories.map(function (cat) {
                return toUICategory(cat, categoryTaskSummaries[cat.id]);
            }),
            builtInCategories
        );
    }, [builtInCategories, categoriesQuery.data, categoryTaskSummaries, token]);

    useRefreshOnFocus(categoriesQuery.refetch, Boolean(token));
    useRefreshOnFocus(taskCompletionQuery.refetch, Boolean(token));
    useRefreshOnFocus(workoutHistoryQuery.refetch, Boolean(token));

    const handleCreateCategory = async (title: string, _description: string) => {
        const normalizedTitle = title.trim();
        const reservedCategoryTitles = new Set(["workout", "nutrition", "nutrients"]);

        if (!normalizedTitle) {
            setToastMsg("Please enter a category title");
            return;
        }

        if (reservedCategoryTitles.has(normalizedTitle.toLowerCase())) {
            setToastMsg(`${normalizedTitle} is already available`);
            return;
        }

        if (!token) {
            setToastMsg("You must be logged in");
            return;
        }

        try {
            const response = await addCategoryMutation.mutateAsync({ title: normalizedTitle });
            if (response.success) {
                setToastMsg(`Category "${normalizedTitle}" created!`);
            } else {
                setToastMsg(response.message || "Failed to create category");
            }
        } catch (error) {
            setToastMsg(error instanceof Error ? error.message : "Failed to create category");
        }
    };

    const handleDeleteCategory = async (categoryId: string, categoryTitle: string) => {
        setOpenMenuCategoryId(null);
        setPendingDelete({ id: categoryId, title: categoryTitle });
    };

    const handleEditCategory = (categoryId: string, categoryTitle: string) => {
        setOpenMenuCategoryId(null);
        setEditingCategory({ id: categoryId, title: categoryTitle });
        setEditTitle(categoryTitle);
    };

    const closeEditCategory = () => {
        if (updateCategoryMutation.isPending) return;

        setEditingCategory(null);
        setEditTitle("");
    };

    const confirmEditCategory = async () => {
        if (!token || !editingCategory) return;

        const normalizedTitle = editTitle.trim();
        const reservedCategoryTitles = new Set(["workout", "nutrition", "nutrients"]);

        if (!normalizedTitle) {
            setToastMsg("Please enter a category title");
            return;
        }

        if (reservedCategoryTitles.has(normalizedTitle.toLowerCase())) {
            setToastMsg(`${normalizedTitle} is already available`);
            return;
        }

        if (normalizedTitle === editingCategory.title.trim()) {
            closeEditCategory();
            return;
        }

        try {
            const response = await updateCategoryMutation.mutateAsync({
                categoryId: editingCategory.id,
                data: { title: normalizedTitle },
            });

            if (response.success) {
                setToastMsg("Category updated!");
                closeEditCategory();
            } else {
                setToastMsg(response.message || "Failed to update category");
            }
        } catch (error) {
            setToastMsg(error instanceof Error ? error.message : "Failed to update category");
        }
    };

    const confirmDeleteCategory = async () => {
        if (!token || !pendingDelete) return;

        const categoryToDelete = pendingDelete;

        try {
            const response = await deleteCategoryMutation.mutateAsync(categoryToDelete.id);
            if (response.success) {
                setToastMsg("Category deleted!");
            } else {
                setToastMsg(response.message || "Failed to delete");
            }
        } catch (error) {
            setToastMsg(error instanceof Error ? error.message : "Failed to delete");
        } finally {
            setPendingDelete(null);
        }
    };

    const handleCategoryPress = (categoryId: string) => {
        navigation.navigate("Tasks", { categoryId });
    };

    const handleWorkoutPress = () => {
        navigation.navigate("WorkoutScreen");
    };

    const handleNutritionPress = () => {
        navigation.navigate("DiaryScreen");
    };

    const handleCategoryCardPress = (item: UICategory) => {
        if (item.kind === "workout") {
            handleWorkoutPress();
            return;
        }

        if (item.kind === "nutrition") {
            handleNutritionPress();
            return;
        }

        handleCategoryPress(item.id);
    };

    return (
        <SafeAreaView style={styles.container} edges={["left", "right"]}> 
            <View style={styles.backgroundGlowRight} />
            <View style={styles.backgroundGlowTop} />
            <TopToast message={toastMsg} onHide={() => setToastMsg(null)} />
            <SmoothScrollView
            style={styles.container}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContainer}
        >
            <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>Categories</Text>
                <Text style={styles.sectionRight}>{categories.length} total</Text>
            </View>
            <CreateActionCard
                style={styles.actionCard}
                title="Add Category"
                description="Create and organize your diet and habit categories."
                iconName="view-grid-plus-outline"
                buttonText="Create Category"
                eyebrow="Category Tools"
                helperText="Diet, habits"
                accentColor={colors.accent}
                onCreate={handleCreateCategory}
            />

            <View style={styles.statsRow}>
                <View style={styles.statCard}>
                    <Text style={styles.statLabel}>Total</Text>
                    <Text style={styles.statValue}>{getStatValue(planTotal, statsLoading)}</Text>
                    <Text style={styles.statNote}>planned</Text>
                </View>
                <View style={styles.statCard}>
                    <Text style={styles.statLabel}>Done</Text>
                    <Text style={styles.statValue}>{getStatValue(planCompleted, statsLoading)}</Text>
                    <Text style={styles.statNote}>complete</Text>
                </View>
                <View style={styles.statCard}>
                    <Text style={styles.statLabel}>Active</Text>
                    <Text style={styles.statValue}>{getStatValue(planActive, statsLoading)}</Text>
                    <Text style={styles.statNote}>left</Text>
                </View>
            </View>

            {categories.map((item) => (
                <View
                    key={item.id}
                    style={[
                        styles.categoryCardWrap,
                        openMenuCategoryId === item.id && styles.categoryCardWrapActive,
                    ]}
                >
                    <TouchableOpacity 
                        style={styles.categoryCard}
                        onPress={() => handleCategoryCardPress(item)}
                        activeOpacity={0.7}
                    >
                        {/* colored shine line */}
                        <View style={[styles.categoryShine, { backgroundColor: item.color + "26" }]} />

                        <View style={styles.categoryTop}>
                            <View style={[styles.categoryIcon, { backgroundColor: item.color }]}>
                                <Text style={styles.categoryIconText}>{item.short}</Text>
                            </View>
                            <View style={styles.categoryContent}>
                                <Text style={styles.categoryTitle}>{item.title}</Text>
                                <Text style={styles.categoryDescription}>{item.description}</Text>
                            </View>
                        </View>

                        <View style={styles.progressBar}>
                            <View style={[
                                styles.progressFill,
                                {
                                    width: `${Number.parseInt(item.progress, 10)}%` as `${number}%`,
                                    backgroundColor: item.color,
                                }
                            ]} />
                        </View>

                        <View style={styles.progressBottom}>
                            <Text style={styles.progressText}>{item.completed} completed</Text>
                            <Text style={[styles.progressText, { color: item.color }]}>{item.progress}</Text>
                            <Text style={styles.progressText}>{item.left} left</Text>
                        </View>

                    </TouchableOpacity>
                    {item.kind === "custom" ? (
                        <>
                            <TouchableOpacity
                                style={styles.categoryMenuButton}
                                onPress={() =>
                                    setOpenMenuCategoryId((current) =>
                                        current === item.id ? null : item.id
                                    )
                                }
                                activeOpacity={0.78}
                                accessibilityRole="button"
                                accessibilityLabel={`Open options for ${item.title}`}
                            >
                                <Ionicons
                                    name="ellipsis-horizontal"
                                    size={20}
                                    color={colors.textTertiary}
                                />
                            </TouchableOpacity>
                            {openMenuCategoryId === item.id ? (
                                <View style={styles.categoryMenu}>
                                    <TouchableOpacity
                                        style={styles.categoryMenuItem}
                                        onPress={() => handleEditCategory(item.id, item.title)}
                                        activeOpacity={0.82}
                                    >
                                        <Ionicons
                                            name="create-outline"
                                            size={17}
                                            color={colors.text}
                                        />
                                        <Text style={styles.categoryMenuText}>Edit</Text>
                                    </TouchableOpacity>
                                    <View style={styles.categoryMenuDivider} />
                                    <TouchableOpacity
                                        style={styles.categoryMenuItem}
                                        onPress={() => handleDeleteCategory(item.id, item.title)}
                                        activeOpacity={0.82}
                                    >
                                        <Ionicons
                                            name="trash-outline"
                                            size={17}
                                            color={colors.danger}
                                        />
                                        <Text style={styles.categoryMenuDangerText}>Delete</Text>
                                    </TouchableOpacity>
                                </View>
                            ) : null}
                        </>
                    ) : null}
                </View>
            ))}

            </SmoothScrollView>

            <Modal
                visible={!!pendingDelete}
                transparent
                animationType="fade"
                onRequestClose={() => setPendingDelete(null)}
            >
                <View style={{ flex: 1, backgroundColor: colors.overlay, justifyContent: "center", padding: 20 }}>
                    <View style={{ backgroundColor: colors.card, borderRadius: 18, borderWidth: 1, borderColor: colors.border, padding: 18 }}>
                        <Text style={{ color: colors.text, fontSize: 18, fontWeight: "700", marginBottom: 8 }}>Delete Category</Text>
                        <Text style={{ color: colors.textSecondary, fontSize: 14, marginBottom: 18 }}>
                            Delete "{pendingDelete?.title}"?
                        </Text>
                        <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 10 }}>
                            <TouchableOpacity
                                onPress={() => setPendingDelete(null)}
                                style={{ paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10, backgroundColor: colors.card }}
                            >
                                <Text style={{ color: colors.text, fontWeight: "600" }}>Cancel</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                onPress={confirmDeleteCategory}
                                style={{ paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10, backgroundColor: colors.danger }}
                            >
                                <Text style={{ color: colors.onDanger, fontWeight: "700" }}>Delete</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>

            <Modal
                visible={!!editingCategory}
                transparent
                animationType="fade"
                onRequestClose={closeEditCategory}
            >
                <View style={styles.modalRoot}>
                    <View style={styles.modalCard}>
                        <Text style={styles.modalTitle}>Edit Category</Text>
                        <Text style={styles.modalText}>
                            Rename "{editingCategory?.title}".
                        </Text>
                        <TextInput
                            value={editTitle}
                            onChangeText={setEditTitle}
                            placeholder="Category name"
                            placeholderTextColor={colors.textMuted}
                            style={styles.editInput}
                            autoFocus
                            returnKeyType="done"
                            onSubmitEditing={() => void confirmEditCategory()}
                        />
                        <View style={styles.modalActions}>
                            <TouchableOpacity
                                onPress={closeEditCategory}
                                style={styles.modalCancelButton}
                                activeOpacity={0.86}
                            >
                                <Text style={styles.modalCancelText}>Cancel</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                onPress={() => void confirmEditCategory()}
                                style={[
                                    styles.modalPrimaryButton,
                                    updateCategoryMutation.isPending && styles.actionDisabled,
                                ]}
                                activeOpacity={0.86}
                                disabled={updateCategoryMutation.isPending}
                            >
                                <Text style={styles.modalPrimaryText}>
                                    {updateCategoryMutation.isPending ? "Saving..." : "Save"}
                                </Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>
        </SafeAreaView>
    );
}
 
