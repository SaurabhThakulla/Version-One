import React, { useState, useEffect, useCallback } from "react";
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
import { getCategories, Category } from "../../api/categories";
import { getTasks, addTask, updateTask, deleteTask, Task } from "../../api/tasks";

type NavigationProp = NativeStackNavigationProp<any>;

const COLORS = ["#C8FF4D", "#79A8FF", "#FF9B6A", "#FFD45A"];

export default function TaskScreen() {
    const navigation = useNavigation<NavigationProp>();
    const route = useRoute<any>();
    const categoryIdFromRoute = route.params?.categoryId;
    const token = useAuthStore((state) => state.token);

    const [categories, setCategories] = useState<(Category & { color: string; short: string })[]>([]);
    const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(categoryIdFromRoute || null);
    const [tasks, setTasks] = useState<Task[]>([]);
    const [loadingCategories, setLoadingCategories] = useState(true);
    const [loadingTasks, setLoadingTasks] = useState(false);
    const [showModal, setShowModal] = useState(false);
    const [toastMsg, setToastMsg] = useState<string | null>(null);
    const [pendingDelete, setPendingDelete] = useState<{ id: string; title: string } | null>(null);
    const [mutatingTaskId, setMutatingTaskId] = useState<string | null>(null);

    const fetchCategories = useCallback(async () => {
        if (!token) return;
        try {
            setLoadingCategories(true);
            const response = await getCategories(token);
            if (response.success) {
                const enriched = response.categories.map((cat: Category, index: number) => ({
                    ...cat,
                    color: COLORS[index % COLORS.length],
                    short: cat.title.substring(0, 2).toUpperCase(),
                }));
                setCategories(enriched);

                // Auto-select: route param first, else first category
                if (!selectedCategoryId && enriched.length > 0) {
                    setSelectedCategoryId(enriched[0].id);
                }
            }
        } catch (error) {
            console.error("Failed to fetch categories:", error);
        } finally {
            setLoadingCategories(false);
        }
    }, [token, selectedCategoryId]);

    const fetchTasks = useCallback(async (categoryId: string) => {
        if (!token) return;
        try {
            setLoadingTasks(true);
            const response = await getTasks(token, categoryId);
            if (response.success) {
                setTasks(response.tasks);
            }
        } catch (error) {
            console.error("Failed to fetch tasks:", error);
        } finally {
            setLoadingTasks(false);
        }
    }, [token]);

    useEffect(() => {
        void fetchCategories();
    }, [fetchCategories]);

    useEffect(() => {
        if (!selectedCategoryId) {
            setTasks([]);
            return;
        }
        void fetchTasks(selectedCategoryId);
    }, [fetchTasks, selectedCategoryId]);

    const handleCreateTask = async (title: string, description: string) => {
        if (!title.trim() || !selectedCategoryId || !token) return;

        const optimisticTask: Task = {
            id: `temp-${Date.now()}`,
            title: title.trim(),
            description: description.trim(),
            status: false,
            categoryId: selectedCategoryId,
            userId: "",
        };

        setTasks((prev) => [optimisticTask, ...prev]);

        try {
            setMutatingTaskId(optimisticTask.id);
            const response = await addTask(token, {
                title: title.trim(),
                description: description.trim(),
                categoryId: selectedCategoryId,
            });
            if (response.success) {
                setToastMsg(`Task "${title}" created!`);
                // Backend add endpoint does not return created task payload.
                // Reconcile in background so temp ids are replaced with server ids.
                void fetchTasks(selectedCategoryId);
            } else {
                setTasks((prev) => prev.filter((task) => task.id !== optimisticTask.id));
                setToastMsg(response.message || "Failed to create task");
            }
        } catch (error) {
            setTasks((prev) => prev.filter((task) => task.id !== optimisticTask.id));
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
        setTasks((prev) =>
            prev.map((task) =>
                task.id === taskId ? { ...task, status: !currentStatus } : task
            )
        );

        try {
            const response = await updateTask(token, taskId, !currentStatus);
            if (!response.success) {
                setTasks((prev) =>
                    prev.map((task) =>
                        task.id === taskId ? { ...task, status: currentStatus } : task
                    )
                );
                setToastMsg(response.message || "Failed to update task");
            }
        } catch (error) {
            setTasks((prev) =>
                prev.map((task) =>
                    task.id === taskId ? { ...task, status: currentStatus } : task
                )
            );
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
        const previousTasks = tasks;

        setMutatingTaskId(taskToDelete.id);
        setTasks((prev) => prev.filter((task) => task.id !== taskToDelete.id));

        try {
            if (!taskToDelete.id.startsWith("temp-")) {
                const response = await deleteTask(token, taskToDelete.id);
                if (!response.success) {
                    setTasks(previousTasks);
                    setToastMsg(response.message || "Failed to delete task");
                    return;
                }
            }

            setToastMsg(`Task "${taskToDelete.title}" deleted.`);
        } catch (error) {
            setTasks(previousTasks);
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

            {loadingTasks ? (
                <ActivityIndicator color="#C8FF4D" style={{ marginTop: 20 }} />
            ) : (
                <FlatList
                    data={tasks}
                    keyExtractor={item => item.id}
                    contentContainerStyle={styles.taskList}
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
