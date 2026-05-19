import React, { useState, useEffect } from "react";
import {
    View,
    Text,
    TextInput,
    TouchableOpacity,
    FlatList,
    Modal,
    Alert,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation, useRoute } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";

import { styles } from "../styling/Page/taskStyles";
import { SafeAreaView } from "react-native-safe-area-context";
import CreateActionCard from "../components/ui/CreateActionCard";

type NavigationProp = NativeStackNavigationProp<any>;
type RouteProp = any;

type Task = {
    id: string;
    name: string;
    done: boolean;
    categoryId: number;
};

const CATEGORIES = [
    { id: 1, title: "Workout", color: "#C8FF4D", short: "WO" },
    { id: 2, title: "Habits", color: "#79A8FF", short: "HB" },
    { id: 3, title: "Diet", color: "#FF9B6A", short: "DT" },
];

export default function TaskScreen() {
    const navigation = useNavigation<NavigationProp>();
    const route = useRoute<RouteProp>();
    const categoryIdFromRoute = (route.params as any)?.categoryId;

    const [taskInput, setTaskInput] = useState("");
    const [selectedCategory, setSelectedCategory] = useState(categoryIdFromRoute || 1);
    const [tasks, setTasks] = useState<Task[]>([]);
    const [showCategoryDetail, setShowCategoryDetail] = useState(false);
    const [detailCategoryId, setDetailCategoryId] = useState(categoryIdFromRoute || 1);

    // Set selected category when coming from CategoryScreen
    useEffect(() => {
        if (categoryIdFromRoute) {
            setSelectedCategory(categoryIdFromRoute);
            setDetailCategoryId(categoryIdFromRoute);
        }
    }, [categoryIdFromRoute]);

    function addTask() {

        if (!taskInput.trim()) {
            return;
        }

        const newTask: Task = {
            id: Date.now().toString(),
            name: taskInput,
            done: false,
            categoryId: selectedCategory,
        };

        setTasks([...tasks, newTask]);

        setTaskInput("");
    }

    function toggleTask(id: string) {

        const updatedTasks = tasks.map(function (task) {

            if (task.id === id) {
                return {
                    ...task,
                    done: !task.done,
                };
            }

            return task;
        });

        setTasks(updatedTasks);
    }

    // Filter tasks by selected category
    const filteredTasks = tasks.filter(task => task.categoryId === selectedCategory);
    const handleCreateTask = (title: string, description: string) => {
        if (!title.trim()) {
            Alert.alert("Error", "Please enter a Task title");
            return Promise.resolve();
        }

        return new Promise<void>((resolve) => {
            setTimeout(() => {
                Alert.alert(
                    "Success",
                    description.trim()
                        ? `Task "${title}" created with description.`
                        : `Task "${title}" created!`
                );
                resolve();
            }, 1000);
        });
    };
    const completedTasks = filteredTasks.filter(function (task) {
        return task.done;
    }).length;

    const selectedCategoryData = CATEGORIES.find(cat => cat.id === selectedCategory);

    return (
        <View style={styles.container}>
            {/* Back Button Header - Show when navigated from CategoryScreen */}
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
                        style={{
                            width: 40,
                            height: 40,
                            alignItems: "center",
                            justifyContent: "center",
                            borderRadius: 8,
                            backgroundColor: "#0F1620",
                        }}
                    >
                        <Ionicons name="arrow-back" size={20} color="#F5F7FF" />
                    </TouchableOpacity>
                    <Text style={{ 
                        color: "#F5F7FF", 
                        fontSize: 18, 
                        fontWeight: "700",
                        marginLeft: 12,
                        flex: 1 
                    }}>
                        {CATEGORIES.find(c => c.id === categoryIdFromRoute)?.title} Tasks
                    </Text>
                </View>
            )}

            {/* Category Tabs */}
            <View style={{ paddingHorizontal: 16, paddingVertical: 12 }}>
                <Text style={{ color: "#7383A6", fontSize: 12, fontWeight: "600", marginBottom: 8, textTransform: "uppercase" }}>
                    Categories
                </Text>
                <FlatList
                    data={CATEGORIES}
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    keyExtractor={item => item.id.toString()}
                    renderItem={({ item }) => (
                        <TouchableOpacity
                            onPress={() => {
                                setSelectedCategory(item.id);
                                setDetailCategoryId(item.id);
                                setShowCategoryDetail(true);
                            }}
                            style={{
                                paddingHorizontal: 12,
                                paddingVertical: 8,
                                borderRadius: 8,
                                marginRight: 10,
                                backgroundColor: selectedCategory === item.id ? item.color : "#0F1620",
                                borderWidth: selectedCategory === item.id ? 0 : 1,
                                borderColor: "#2A3447",
                            }}
                        >
                            <Text style={{
                                color: selectedCategory === item.id ? "#0D1117" : item.color,
                                fontSize: 12,
                                fontWeight: "600",
                            }}>
                                {item.short}
                            </Text>
                        </TouchableOpacity>
                    )}
                />
            </View>

            {/* Stats */}
            <View style={styles.statsRow}>
                <View style={styles.statCard}>
                    <Text style={styles.statLabel}>
                        TOTAL
                    </Text>
                    <Text style={styles.statValue}>
                        {filteredTasks.length}
                    </Text>
                </View>
                <View style={styles.statCard}>
                    <Text style={styles.statLabel}>
                        DONE
                    </Text>
                    <Text style={styles.statValue}>
                        {completedTasks}
                    </Text>
                </View>
            </View>
            {/* Add Task */}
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

            {/* Tasks List */}
            <Text style={{ color: "#7383A6", fontSize: 12, fontWeight: "600", marginHorizontal: 16, marginBottom: 8, textTransform: "uppercase" }}>
                {selectedCategoryData?.title} Tasks
            </Text>
            <FlatList
                data={filteredTasks}
                keyExtractor={function (item) {
                    return item.id;
                }}
                contentContainerStyle={styles.taskList}
                renderItem={function ({ item }) {
                    return (
                        <View
                            style={[
                                styles.taskCard,
                                item.done && styles.taskDone,
                            ]}
                        >
                            <View style={styles.taskLeft}>
                                <TouchableOpacity
                                    style={[
                                        styles.checkButton,
                                        item.done && styles.checkButtonDone,
                                    ]}
                                    onPress={function () {
                                        toggleTask(item.id);
                                    }}
                                >
                                    <Text style={styles.checkText}>
                                        ✓
                                    </Text>
                                </TouchableOpacity>
                                <Text
                                    style={[
                                        styles.taskName,
                                        item.done && styles.taskNameDone,
                                    ]}
                                >
                                    {item.name}
                                </Text>
                            </View>
                            <Text style={styles.taskTag}>
                                {item.done ? "DONE" : "ACTIVE"}
                            </Text>
                        </View>
                    );
                }}
            />

            {/* Category Detail Modal */}
            <Modal
                visible={showCategoryDetail}
                transparent={false}
                animationType="slide"
                onRequestClose={() => setShowCategoryDetail(false)}
            >
                <SafeAreaView style={{ flex: 1, backgroundColor: "#050A14" }}>
                    {/* Modal Header */}
                    <View
                        style={{
                            flexDirection: "row",
                            alignItems: "center",
                            justifyContent: "space-between",
                            paddingHorizontal: 16,
                            paddingVertical: 12,
                            backgroundColor: "#0A0F1B",
                            borderBottomWidth: 1,
                            borderBottomColor: "#0F1620",
                        }}
                    >
                        <View>
                            <Text style={{ color: "#7383A6", fontSize: 12, fontWeight: "600", textTransform: "uppercase" }}>
                                Category Tasks
                            </Text>
                            <Text style={{ color: "#F5F7FF", fontSize: 18, fontWeight: "700", marginTop: 4 }}>
                                {CATEGORIES.find(c => c.id === detailCategoryId)?.title}
                            </Text>
                        </View>

                        <TouchableOpacity
                            onPress={() => setShowCategoryDetail(false)}
                            style={{
                                width: 44,
                                height: 44,
                                alignItems: "center",
                                justifyContent: "center",
                                borderRadius: 8,
                                backgroundColor: "#0F1620",
                            }}
                        >
                            <Ionicons name="close" size={24} color="#F5F7FF" />
                        </TouchableOpacity>
                    </View>

                    {/* Tasks List */}
                    <View style={{ flex: 1, paddingHorizontal: 16, paddingVertical: 12 }}>
                        <Text style={{ color: "#7383A6", fontSize: 12, fontWeight: "600", marginBottom: 12, textTransform: "uppercase" }}>
                            {tasks.filter(t => t.categoryId === detailCategoryId).length} tasks
                        </Text>

                        {tasks.filter(t => t.categoryId === detailCategoryId).length === 0 ? (
                            <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
                                <Text style={{ color: "#7383A6", fontSize: 16 }}>No tasks yet</Text>
                            </View>
                        ) : (
                            <FlatList
                                data={tasks.filter(t => t.categoryId === detailCategoryId)}
                                keyExtractor={item => item.id}
                                scrollEnabled={true}
                                showsVerticalScrollIndicator={false}
                                renderItem={({ item }) => (
                                    <View
                                        style={{
                                            flexDirection: "row",
                                            alignItems: "center",
                                            backgroundColor: "#0F1620",
                                            marginBottom: 10,
                                            padding: 12,
                                            borderRadius: 8,
                                            borderLeftWidth: 3,
                                            borderLeftColor: CATEGORIES.find(c => c.id === detailCategoryId)?.color,
                                        }}
                                    >
                                        <TouchableOpacity
                                            onPress={() => toggleTask(item.id)}
                                            style={{
                                                width: 24,
                                                height: 24,
                                                borderRadius: 6,
                                                borderWidth: 2,
                                                borderColor: item.done ? CATEGORIES.find(c => c.id === detailCategoryId)?.color : "#7383A6",
                                                backgroundColor: item.done ? CATEGORIES.find(c => c.id === detailCategoryId)?.color : "transparent",
                                                alignItems: "center",
                                                justifyContent: "center",
                                            }}
                                        >
                                            {item.done && <Ionicons name="checkmark" size={14} color="#0D1117" />}
                                        </TouchableOpacity>

                                        <Text
                                            style={{
                                                color: item.done ? "#7383A6" : "#F5F7FF",
                                                fontSize: 14,
                                                fontWeight: "600",
                                                marginLeft: 12,
                                                flex: 1,
                                                textDecorationLine: item.done ? "line-through" : "none",
                                            }}
                                        >
                                            {item.name}
                                        </Text>

                                        <Text
                                            style={{
                                                color: item.done ? CATEGORIES.find(c => c.id === detailCategoryId)?.color : "#7383A6",
                                                fontSize: 10,
                                                fontWeight: "600",
                                                backgroundColor: CATEGORIES.find(c => c.id === detailCategoryId)?.color + "20",
                                                paddingHorizontal: 8,
                                                paddingVertical: 4,
                                                borderRadius: 4,
                                            }}
                                        >
                                            {item.done ? "✓" : "○"}
                                        </Text>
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