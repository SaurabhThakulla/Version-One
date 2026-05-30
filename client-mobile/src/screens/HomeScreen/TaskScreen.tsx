import React, { useState, useEffect, useMemo } from "react";
import {
    View,
    Text,
    TouchableOpacity,
    FlatList,
    Modal,
    ActivityIndicator,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation, useRoute } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { SafeAreaView } from "react-native-safe-area-context";

import { styles } from "../../styling/Page/taskStyles";
import CreateActionCard from "../../components/ui/CreateActionCard";
import TopToast from "../../components/TopToast";
import { useAuthStore } from "../../store/authStore";
import { Category } from "../../api/categories";
import { useCategoriesQuery, useTasksQuery } from "../../hooks/queries/useTasksQuery";
import { useRefreshOnFocus } from "../../hooks/queries/useRefreshOnFocus";
import {
    useAddTaskMutation,
    useDeleteTaskMutation,
    useUpdateTaskMutation,
} from "../../hooks/mutations/useTaskMutation";

type NavigationProp = NativeStackNavigationProp<any>;

const COLORS = ["#C8FF4D", "#79A8FF", "#FF9B6A", "#FFD45A"];

export default function TaskScreen() {
    const navigation = useNavigation<NavigationProp>();
    const route = useRoute<any>();
    const categoryIdFromRoute = route.params?.categoryId;
    const token = useAuthStore((state) => state.token);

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
    const categories = useMemo(function () {
        return (categoriesQuery.data?.categories ?? []).map(function (cat: Category, index: number) {
            return {
                ...cat,
                color: COLORS[index % COLORS.length],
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

    const handleToggleTask = async (taskId: string, currentStatus: boolean) => {
        if (!token) return;

        if (taskId.startsWith("temp-")) {
            setToastMsg("Please wait for task sync");
            return;
        }

        setMutatingTaskId(taskId);
        try {
            const response = await updateTaskMutation.mutateAsync({
                taskId,
                status: !currentStatus,
            });
            if (!response.success) {
                setToastMsg(response.message || "Failed to update task");
            }
        } catch (error) {
            setToastMsg("Failed to update task");
        } finally {
            setMutatingTaskId(null);
        }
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
                <ActivityIndicator color="#C8FF4D" />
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
                    backgroundColor: "#0A0F1B",
                    borderBottomWidth: 1,
                    borderBottomColor: "#0F1620",
                }}>
                    <TouchableOpacity
                        onPress={() => navigation.goBack()}
                        style={{ width: 40, height: 40, alignItems: "center", justifyContent: "center", borderRadius: 8, backgroundColor: "#0F1620" }}
                    >
                        <Ionicons name="arrow-back" size={20} color="#F5F7FF" />
                    </TouchableOpacity>
                    <Text style={{ color: "#F5F7FF", fontSize: 18, fontWeight: "700", marginLeft: 12, flex: 1 }}>
                        {selectedCategory?.title} Tasks
                    </Text>
                </View>
            )}

            {/* Category Tabs */}
            <View style={{ paddingHorizontal: 16, paddingVertical: 12 }}>
                <Text style={{ color: "#7383A6", fontSize: 12, fontWeight: "600", marginBottom: 8, textTransform: "uppercase" }}>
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
                accentColor="#C8FF4D"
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
            <Text style={{ color: "#7383A6", fontSize: 12, fontWeight: "600", marginHorizontal: 16, marginBottom: 8, textTransform: "uppercase" }}>
                {selectedCategory?.title} Tasks
            </Text>

            {tasksQuery.isError ? (
                <Text style={{ color: "#FF8A8A", marginHorizontal: 16, marginTop: 20 }}>
                    Could not load tasks. Pull back here or reopen the screen to retry.
                </Text>
            ) : loadingTasks ? (
                <ActivityIndicator color="#C8FF4D" style={{ marginTop: 20 }} />
            ) : (
                <FlatList
                    data={tasks}
                    keyExtractor={item => item.id}
                    contentContainerStyle={styles.taskList}
                    ListEmptyComponent={
                        <Text style={{ color: "#7383A6", textAlign: "center", paddingVertical: 28 }}>
                            No tasks yet
                        </Text>
                    }
                    renderItem={({ item }) => (
                        <View style={[styles.taskCard, item.status && styles.taskDone]}>
                            <View style={styles.taskLeft}>
                                <TouchableOpacity
                                    style={[styles.checkButton, item.status && styles.checkButtonDone]}
                                    onPress={() => handleToggleTask(item.id, item.status)}
                                    disabled={mutatingTaskId === item.id || item.id.startsWith("temp-")}
                                >
                                    <Text style={styles.checkText}>✓</Text>
                                </TouchableOpacity>
                                <Text style={[styles.taskName, item.status && styles.taskNameDone]}>
                                    {item.title}
                                </Text>
                            </View>
                            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                                <Text style={styles.taskTag}>{item.status ? "DONE" : "ACTIVE"}</Text>
                                <TouchableOpacity onPress={() => handleDeleteTask(item.id, item.title)} disabled={mutatingTaskId === item.id}>
                                    <Ionicons name="trash-outline" size={16} color="#FF6B6B" />
                                </TouchableOpacity>
                            </View>
                        </View>
                    )}
                />
            )}

            <Modal
                visible={!!pendingDelete}
                transparent
                animationType="fade"
                onRequestClose={() => setPendingDelete(null)}
            >
                <View style={{ flex: 1, backgroundColor: "rgba(5,10,20,0.72)", justifyContent: "center", padding: 20 }}>
                    <View style={{ backgroundColor: "#0A0F1B", borderRadius: 18, borderWidth: 1, borderColor: "#24324A", padding: 18 }}>
                        <Text style={{ color: "#F5F7FF", fontSize: 18, fontWeight: "700", marginBottom: 8 }}>Delete Task</Text>
                        <Text style={{ color: "#A8B4CE", fontSize: 14, marginBottom: 18 }}>
                            Delete "{pendingDelete?.title}"?
                        </Text>
                        <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 10 }}>
                            <TouchableOpacity
                                onPress={() => setPendingDelete(null)}
                                style={{ paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10, backgroundColor: "#152033" }}
                            >
                                <Text style={{ color: "#F5F7FF", fontWeight: "600" }}>Cancel</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                onPress={confirmDeleteTask}
                                style={{ paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10, backgroundColor: "#FF6B6B" }}
                            >
                                <Text style={{ color: "#0A0F1B", fontWeight: "700" }}>Delete</Text>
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
                <SafeAreaView style={{ flex: 1, backgroundColor: "#050A14" }}>
                    <View style={{
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "space-between",
                        paddingHorizontal: 16,
                        paddingVertical: 12,
                        backgroundColor: "#0A0F1B",
                        borderBottomWidth: 1,
                        borderBottomColor: "#0F1620",
                    }}>
                        <View>
                            <Text style={{ color: "#7383A6", fontSize: 12, fontWeight: "600", textTransform: "uppercase" }}>
                                Category Tasks
                            </Text>
                            <Text style={{ color: "#F5F7FF", fontSize: 18, fontWeight: "700", marginTop: 4 }}>
                                {selectedCategory?.title}
                            </Text>
                        </View>
                        <TouchableOpacity
                            onPress={() => setShowModal(false)}
                            style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center", borderRadius: 8, backgroundColor: "#0F1620" }}
                        >
                            <Ionicons name="close" size={24} color="#F5F7FF" />
                        </TouchableOpacity>
                    </View>

                    <View style={{ flex: 1, paddingHorizontal: 16, paddingVertical: 12 }}>
                        <Text style={{ color: "#7383A6", fontSize: 12, fontWeight: "600", marginBottom: 12, textTransform: "uppercase" }}>
                            {tasks.length} tasks
                        </Text>

                        {tasks.length === 0 ? (
                            <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
                                <Text style={{ color: "#7383A6", fontSize: 16 }}>No tasks yet</Text>
                            </View>
                        ) : (
                            <FlatList
                                data={tasks}
                                keyExtractor={item => item.id}
                                renderItem={({ item }) => (
                                    <View style={{
                                        flexDirection: "row",
                                        alignItems: "center",
                                        backgroundColor: "#0F1620",
                                        marginBottom: 10,
                                        padding: 12,
                                        borderRadius: 8,
                                        borderLeftWidth: 3,
                                        borderLeftColor: selectedCategory?.color,
                                    }}>
                                        <TouchableOpacity
                                            onPress={() => handleToggleTask(item.id, item.status)}
                                            disabled={mutatingTaskId === item.id || item.id.startsWith("temp-")}
                                            style={{
                                                width: 24,
                                                height: 24,
                                                borderRadius: 6,
                                                borderWidth: 2,
                                                borderColor: item.status ? selectedCategory?.color : "#7383A6",
                                                backgroundColor: item.status ? selectedCategory?.color : "transparent",
                                                alignItems: "center",
                                                justifyContent: "center",
                                            }}
                                        >
                                            {item.status && <Ionicons name="checkmark" size={14} color="#0D1117" />}
                                        </TouchableOpacity>

                                        <Text style={{
                                            color: item.status ? "#7383A6" : "#F5F7FF",
                                            fontSize: 14,
                                            fontWeight: "600",
                                            marginLeft: 12,
                                            flex: 1,
                                            textDecorationLine: item.status ? "line-through" : "none",
                                        }}>
                                            {item.title}
                                        </Text>

                                        <TouchableOpacity onPress={() => handleDeleteTask(item.id, item.title)} disabled={mutatingTaskId === item.id}>
                                            <Ionicons name="trash-outline" size={16} color="#FF6B6B" />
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
