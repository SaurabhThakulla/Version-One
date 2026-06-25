import React, { memo, useEffect, useMemo, useState } from "react";
import {
    View,
    Text,
    TouchableOpacity,
    FlatList,
    Modal,
    ActivityIndicator,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import Animated, {
    useAnimatedStyle,
    useSharedValue,
    withSequence,
    withSpring,
    withTiming,
} from "react-native-reanimated";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigation, useRoute } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { SafeAreaView } from "react-native-safe-area-context";

import { styles } from "../../styling/Page/taskStyles";
import CreateActionCard from "../../components/ui/CreateActionCard";
import TopToast from "../../components/TopToast";
import { useAuthStore } from "../../store/authStore";
import { Category } from "../../api/categories";
import { Task, type TasksResponse } from "../../api/tasks";
import { useCategoriesQuery, useTasksQuery } from "../../hooks/queries/useTasksQuery";
import { queryKeys } from "../../hooks/queries/queryKeys";
import { useRefreshOnFocus } from "../../hooks/queries/useRefreshOnFocus";
import {
    useAddTaskMutation,
    useDeleteTaskMutation,
    useUpdateTaskMutation,
} from "../../hooks/mutations/useTaskMutation";
import { useButtonLock } from "../../hooks/useButtonLock";
import { colors } from "../../styling/theme";
import { useThemeStore } from "../../store/themeStore";

type NavigationProp = NativeStackNavigationProp<any>;

type TaskRowProps = {
    item: Task;
    isMutating: boolean;
    isToggleLocked: boolean;
    onDelete: (taskId: string, taskTitle: string) => void;
    onToggle: (taskId: string, currentStatus: boolean) => void;
};

const TaskRow = memo(function TaskRow({
    item,
    isMutating,
    isToggleLocked,
    onDelete,
    onToggle,
}: TaskRowProps) {
    useThemeStore((state) => state.scheme);
    const scale = useSharedValue(1);
    const fillOpacity = useSharedValue(item.status ? 1 : 0);
    const animatedCheckStyle = useAnimatedStyle(() => ({
        transform: [{ scale: scale.value }],
    }));
    const animatedFillStyle = useAnimatedStyle(() => ({
        opacity: fillOpacity.value,
    }));

    useEffect(() => {
        fillOpacity.value = withTiming(item.status ? 1 : 0, { duration: 150 });
    }, [fillOpacity, item.status]);

    const handlePress = () => {
        scale.value = withSequence(
            withTiming(0.88, { duration: 90 }),
            withSpring(1, { damping: 12, stiffness: 300 })
        );
        onToggle(item.id, item.status);
    };

    return (
        <View style={[styles.taskCard, item.status && styles.taskDone]}>
            <View style={styles.taskLeft}>
                <TouchableOpacity
                    style={styles.checkButton}
                    onPress={handlePress}
                    onLongPress={() => {
                        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                    }}
                    disabled={isMutating || isToggleLocked || item.id.startsWith("temp-")}
                >
                    <Animated.View style={[styles.checkButtonFill, animatedFillStyle]} />
                    <Animated.View style={animatedCheckStyle}>
                        <Ionicons name="checkmark" size={15} color={colors.onAccent} />
                    </Animated.View>
                </TouchableOpacity>
                <Text
                    numberOfLines={1}
                    style={[styles.taskName, item.status && styles.taskNameDone]}
                >
                    {item.title}
                </Text>
            </View>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Text style={styles.taskTag}>{item.status ? "DONE" : "ACTIVE"}</Text>
                <TouchableOpacity onPress={() => onDelete(item.id, item.title)} disabled={isMutating}>
                    <Ionicons name="trash-outline" size={16} color={colors.danger} />
                </TouchableOpacity>
            </View>
        </View>
    );
});

export default function TaskScreen() {
    const navigation = useNavigation<NavigationProp>();
    const route = useRoute<any>();
    const categoryIdFromRoute = route.params?.categoryId;
    const token = useAuthStore((state) => state.accessToken);
    const queryClient = useQueryClient();

    const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(categoryIdFromRoute || null);
    const [showModal, setShowModal] = useState(false);
    const [toastMsg, setToastMsg] = useState<string | null>(null);
    const [pendingDelete, setPendingDelete] = useState<{ id: string; title: string } | null>(null);
    const [mutatingTaskId, setMutatingTaskId] = useState<string | null>(null);
    const categoriesQuery = useCategoriesQuery();
    const tasksQuery = useTasksQuery(selectedCategoryId);
    const addTaskMutation = useAddTaskMutation();
    const updateTaskMutation = useUpdateTaskMutation();
    const deleteTaskMutation = useDeleteTaskMutation();
    const { isPending: isTaskTogglePending, runAction: runTaskToggleAction } = useButtonLock();
    const categories = useMemo(function () {
        return (categoriesQuery.data?.categories ?? []).map(function (cat: Category, index: number) {
            return {
                ...cat,
                color: colors.accent,
                short: cat.title.substring(0, 2).toUpperCase(),
            };
        });
    }, [categoriesQuery.data?.categories]);
    const tasks = tasksQuery.data?.tasks ?? [];
    const loadingCategories = categoriesQuery.isLoading;
    const loadingTasks = tasksQuery.isLoading;

    useRefreshOnFocus(categoriesQuery.refetch, Boolean(token));
    useRefreshOnFocus(tasksQuery.refetch, Boolean(token && selectedCategoryId));

    useEffect(() => {
        if (!selectedCategoryId && categories.length > 0) {
            setSelectedCategoryId(categories[0].id);
        }
    }, [categories, selectedCategoryId]);

    const handleCreateTask = async (title: string, description: string) => {
        if (!title.trim() || !selectedCategoryId || !token) return;

        const pendingId = `create-${Date.now()}`;

        try {
            setMutatingTaskId(pendingId);
            const response = await addTaskMutation.mutateAsync({
                title: title.trim(),
                description: description.trim(),
                categoryId: selectedCategoryId,
            });
            if (response.success) {
                setToastMsg(`Task "${title}" created!`);
            } else {
                setToastMsg(response.message || "Failed to create task");
            }
        } catch (error) {
            setToastMsg("Failed to create task");
        } finally {
            setMutatingTaskId(null);
        }
    };

    const handleToggleTask = (taskId: string, currentStatus: boolean) => {
        if (!token || !selectedCategoryId) return;

        if (taskId.startsWith("temp-")) {
            setToastMsg("Please wait for task sync");
            return;
        }

        void runTaskToggleAction(async () => {
            const nextStatus = !currentStatus;
            const tasksQueryKey = queryKeys.tasks.byCategory(selectedCategoryId);
            const previousTasks = queryClient.getQueryData<TasksResponse>(tasksQueryKey);

            setMutatingTaskId(taskId);
            if (previousTasks) {
                queryClient.setQueryData<TasksResponse>(tasksQueryKey, {
                    ...previousTasks,
                    tasks: previousTasks.tasks.map((task) =>
                        task.id === taskId
                            ? { ...task, status: nextStatus }
                            : task
                    ),
                });
            }

            try {
                const response = await updateTaskMutation.mutateAsync({
                    taskId,
                    status: nextStatus,
                });
                if (!response.success) {
                    if (previousTasks) {
                        queryClient.setQueryData<TasksResponse>(tasksQueryKey, previousTasks);
                    }
                    setToastMsg(response.message || "Failed to update task");
                }
            } catch (error) {
                if (previousTasks) {
                    queryClient.setQueryData<TasksResponse>(tasksQueryKey, previousTasks);
                }
                setToastMsg("Failed to update task");
            } finally {
                setMutatingTaskId(null);
            }
        });
    };

    const handleDeleteTask = async (taskId: string, taskTitle: string) => {
        setPendingDelete({ id: taskId, title: taskTitle });
    };

    const confirmDeleteTask = async () => {
        if (!token || !pendingDelete) return;

        const taskToDelete = pendingDelete;

        setMutatingTaskId(taskToDelete.id);

        try {
            if (!taskToDelete.id.startsWith("temp-")) {
                const response = await deleteTaskMutation.mutateAsync(taskToDelete.id);
                if (!response.success) {
                    setToastMsg(response.message || "Failed to delete task");
                    return;
                }
            }

            setToastMsg(`Task "${taskToDelete.title}" deleted.`);
        } catch (error) {
            setToastMsg("Failed to delete task");
        } finally {
            setPendingDelete(null);
            setMutatingTaskId(null);
        }
    };

    const selectedCategory = categories.find(c => c.id === selectedCategoryId);
    const completedCount = tasks.filter(t => t.status).length;

    if (loadingCategories) {
        return (
            <View style={[styles.container, { alignItems: "center", justifyContent: "center" }]}>
                <ActivityIndicator color={colors.accent} />
            </View>
        );
    }

    return (
        <View style={styles.container}>
            <TopToast message={toastMsg} onHide={() => setToastMsg(null)} />
            {/* Header */}
            {categoryIdFromRoute && (
                <View style={{
                    flexDirection: "row",
                    alignItems: "center",
                    paddingHorizontal: 16,
                    paddingVertical: 12,
                    backgroundColor: colors.card,
                    borderBottomWidth: 1,
                    borderBottomColor: colors.border,
                }}>
                    <TouchableOpacity
                        onPress={() => navigation.goBack()}
                        style={{ width: 40, height: 40, alignItems: "center", justifyContent: "center", borderRadius: 8, backgroundColor: colors.card }}
                    >
                        <Ionicons name="arrow-back" size={20} color={colors.text} />
                    </TouchableOpacity>
                    <Text style={{ color: colors.text, fontSize: 18, fontWeight: "700", marginLeft: 12, flex: 1 }}>
                        {selectedCategory?.title} Tasks
                    </Text>
                </View>
            )}

            {/* Category Tabs */}
            <View style={{ paddingHorizontal: 16, paddingVertical: 12 }}>
                <Text style={{ color: colors.textSecondary, fontSize: 12, fontWeight: "600", marginBottom: 8, textTransform: "uppercase" }}>
                    Categories
                </Text>
            </View>
            <CreateActionCard
                title="Add Tasks"
                description="Create and Manage your Tasks."
                iconName="view-grid-plus-outline"
                buttonText="Create Task"
                eyebrow="Tasks Tools"
                helperText="Workout, diet, habits"
                accentColor={colors.accent}
                onCreate={handleCreateTask}
            />

            {/* Stats */}
            <View style={styles.statsRow}>
                <View style={styles.statCard}>
                    <Text style={styles.statLabel}>TOTAL</Text>
                    <Text style={styles.statValue}>{tasks.length}</Text>
                </View>
                <View style={styles.statCard}>
                    <Text style={styles.statLabel}>DONE</Text>
                    <Text style={styles.statValue}>{completedCount}</Text>
                </View>
            </View>

            {/* Tasks List */}
            <Text style={{ color: colors.textSecondary, fontSize: 12, fontWeight: "600", marginHorizontal: 16, marginBottom: 8, textTransform: "uppercase" }}>
                {selectedCategory?.title} Tasks
            </Text>

            {tasksQuery.isError ? (
                <Text style={{ color: colors.danger, marginHorizontal: 16, marginTop: 20 }}>
                    Could not load tasks. Pull back here or reopen the screen to retry.
                </Text>
            ) : loadingTasks ? (
                <ActivityIndicator color={colors.accent} style={{ marginTop: 20 }} />
            ) : (
                <FlatList
                    data={tasks}
                    keyExtractor={item => item.id}
                    contentContainerStyle={styles.taskList}
                    removeClippedSubviews
                    getItemLayout={(_, index) => ({
                        length: 64,
                        offset: 64 * index,
                        index,
                    })}
                    ListEmptyComponent={
                        <Text style={{ color: colors.textSecondary, textAlign: "center", paddingVertical: 28 }}>
                            No tasks yet
                        </Text>
                    }
                    renderItem={({ item }) => (
                        <TaskRow
                            item={item}
                            isMutating={mutatingTaskId === item.id}
                            isToggleLocked={isTaskTogglePending}
                            onDelete={handleDeleteTask}
                            onToggle={handleToggleTask}
                        />
                    )}
                />
            )}

            <Modal
                visible={!!pendingDelete}
                transparent
                animationType="fade"
                onRequestClose={() => setPendingDelete(null)}
            >
                <View style={{ flex: 1, backgroundColor: colors.overlay, justifyContent: "center", padding: 20 }}>
                    <View style={{ backgroundColor: colors.card, borderRadius: 18, borderWidth: 1, borderColor: colors.border, padding: 18 }}>
                        <Text style={{ color: colors.text, fontSize: 18, fontWeight: "700", marginBottom: 8 }}>Delete Task</Text>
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
                                onPress={confirmDeleteTask}
                                style={{ paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10, backgroundColor: colors.danger }}
                            >
                                <Text style={{ color: colors.onDanger, fontWeight: "700" }}>Delete</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>
            {/* Category Detail Modal */}
            <Modal
                visible={showModal}
                transparent={false}
                animationType="slide"
                onRequestClose={() => setShowModal(false)}
            >
                <SafeAreaView style={{ flex: 1, backgroundColor: colors.card }}>
                    <View style={{
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "space-between",
                        paddingHorizontal: 16,
                        paddingVertical: 12,
                        backgroundColor: colors.card,
                        borderBottomWidth: 1,
                        borderBottomColor: colors.border,
                    }}>
                        <View>
                            <Text style={{ color: colors.textSecondary, fontSize: 12, fontWeight: "600", textTransform: "uppercase" }}>
                                Category Tasks
                            </Text>
                            <Text style={{ color: colors.text, fontSize: 18, fontWeight: "700", marginTop: 4 }}>
                                {selectedCategory?.title}
                            </Text>
                        </View>
                        <TouchableOpacity
                            onPress={() => setShowModal(false)}
                            style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center", borderRadius: 8, backgroundColor: colors.card }}
                        >
                            <Ionicons name="close" size={24} color={colors.text} />
                        </TouchableOpacity>
                    </View>

                    <View style={{ flex: 1, paddingHorizontal: 16, paddingVertical: 12 }}>
                        <Text style={{ color: colors.textSecondary, fontSize: 12, fontWeight: "600", marginBottom: 12, textTransform: "uppercase" }}>
                            {tasks.length} tasks
                        </Text>

                        {tasks.length === 0 ? (
                            <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
                                <Text style={{ color: colors.textSecondary, fontSize: 16 }}>No tasks yet</Text>
                            </View>
                        ) : (
                            <FlatList
                                data={tasks}
                                keyExtractor={item => item.id}
                                renderItem={({ item }) => (
                                    <View style={{
                                        flexDirection: "row",
                                        alignItems: "center",
                                        backgroundColor: colors.card,
                                        marginBottom: 10,
                                        padding: 12,
                                        borderRadius: 8,
                                        borderLeftWidth: 3,
                                        borderLeftColor: selectedCategory?.color,
                                    }}>
                                        <TouchableOpacity
                                            onPress={() => handleToggleTask(item.id, item.status)}
                                            disabled={
                                                mutatingTaskId === item.id ||
                                                isTaskTogglePending ||
                                                item.id.startsWith("temp-")
                                            }
                                            style={{
                                                width: 24,
                                                height: 24,
                                                borderRadius: 6,
                                                borderWidth: 2,
                                                borderColor: item.status ? selectedCategory?.color : colors.textSecondary,
                                                backgroundColor: item.status ? selectedCategory?.color : "transparent",
                                                alignItems: "center",
                                                justifyContent: "center",
                                            }}
                                        >
                                            {item.status && <Ionicons name="checkmark" size={14} color={colors.onAccent} />}
                                        </TouchableOpacity>

                                        <Text style={{
                                            color: item.status ? colors.textSecondary : colors.text,
                                            fontSize: 14,
                                            fontWeight: "600",
                                            marginLeft: 12,
                                            flex: 1,
                                            textDecorationLine: item.status ? "line-through" : "none",
                                        }}>
                                            {item.title}
                                        </Text>

                                        <TouchableOpacity onPress={() => handleDeleteTask(item.id, item.title)} disabled={mutatingTaskId === item.id}>
                                            <Ionicons name="trash-outline" size={16} color={colors.danger} />
                                        </TouchableOpacity>
                                    </View>
                                )}
                            />
                        )}
                    </View>
                </SafeAreaView>
            </Modal>
        </View>
    );
}
