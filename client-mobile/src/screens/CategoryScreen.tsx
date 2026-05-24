import React, { useState, useEffect } from "react";
import {
    View,
    Text,
    TouchableOpacity,
    Modal,
} from "react-native";
import { useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { styles } from "../styling/Page/categoryStyles";
import { Ionicons } from "@expo/vector-icons";
import CreateActionCard from "../components/ui/CreateActionCard";
import TopNavbar from "../components/TopNavbar";
import TopToast from "../components/TopToast";
import { SafeAreaView } from "react-native-safe-area-context";
import SmoothScrollView from "../components/ui/SmoothScrollView";
import { getCategories, addCategory, deleteCategory, Category } from "../api/categories";
import { useAuthStore } from "../store/authStore";

type NavigationProp = NativeStackNavigationProp<any>;

const COLORS = ["#C8FF4D", "#79A8FF", "#FF9B6A", "#FFD45A"];

export default function categoriesScreen() {
    const navigation = useNavigation<NavigationProp>();
    const [categories, setCategories] = useState<any[]>([]);
    const [loading, setLoading] = useState(false);
    const [toastMsg, setToastMsg] = useState<string | null>(null);
    const [pendingDelete, setPendingDelete] = useState<{ id: string; title: string } | null>(null);
    const token = useAuthStore((state) => state.token);

    useEffect(() => {
        fetchCategories();
    }, [token]);

    const fetchCategories = async () => {
        if (!token) return;
        try {
            const response = await getCategories(token);
            if (response.success) {
                const enrichedCategories = response.categories.map((cat, index) => ({
                    ...cat,
                    id: cat.id,
                    title: cat.title,
                    short: cat.title.substring(0, 2).toUpperCase(),
                    description: "Tap to manage tasks",
                    tasks: "0 tasks",
                    completed: 0,
                    left: 0,
                    color: COLORS[index % COLORS.length],
                    progress: "0%",
                }));
                setCategories(enrichedCategories);
            }
        } catch (error) {
            console.error("Failed to fetch categories:", error);
        }
    };

    const handleCreateCategory = async (title: string, description: string) => {
        if (!title.trim()) {
            setToastMsg("Please enter a category title");
            return;
        }

        if (!token) {
            setToastMsg("You must be logged in");
            return;
        }

        try {
            setLoading(true);
            const response = await addCategory(token, { title: title.trim() });
            if (response.success) {
                setToastMsg(`Category "${title}" created!`);
                await fetchCategories();
            } else {
                setToastMsg(response.message || "Failed to create category");
            }
        } catch (error) {
            setToastMsg(error instanceof Error ? error.message : "Failed to create category");
        } finally {
            setLoading(false);
        }
    };

    const handleDeleteCategory = async (categoryId: string, categoryTitle: string) => {
        setPendingDelete({ id: categoryId, title: categoryTitle });
    };

    const confirmDeleteCategory = async () => {
        if (!token || !pendingDelete) return;
        try {
            const response = await deleteCategory(token, pendingDelete.id);
            if (response.success) {
                setCategories(prev => prev.filter(cat => cat.id !== pendingDelete.id));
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

    return (
        <SafeAreaView style={styles.container}> 
            <View style={styles.backgroundGlowRight} />
            <View style={styles.backgroundGlowTop} />
            <TopToast message={toastMsg} onHide={() => setToastMsg(null)} />
            <SmoothScrollView
            style={styles.container}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContainer}
        >
            <TopNavbar />

            <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>Categories</Text>
                <Text style={styles.sectionRight}>{categories.length} total</Text>
            </View>
            <CreateActionCard
                title="Add Category"
                description="Create and organize your diet and habit categories."
                iconName="view-grid-plus-outline"
                buttonText="Create Category"
                eyebrow="Category Tools"
                helperText="Diet, habits"
                accentColor="#C8FF4D"
                onCreate={handleCreateCategory}
            />

            <View style={styles.statsRow}>
                <View style={styles.statCard}>
                    <Text style={styles.statLabel}>Total</Text>
                    <Text style={styles.statValue}>{categories.length}</Text>
                    <Text style={styles.statNote}>categories queued</Text>
                </View>
                <View style={styles.statCard}>
                    <Text style={styles.statLabel}>Done</Text>
                    <Text style={styles.statValue}>0</Text>
                    <Text style={styles.statNote}>completed today</Text>
                </View>
                <View style={styles.statCard}>
                    <Text style={styles.statLabel}>Active</Text>
                    <Text style={styles.statValue}>{categories.length}</Text>
                    <Text style={styles.statNote}>categories live</Text>
                </View>
            </View>

            {categories.map((item) => (
                <View key={item.id} style={{ position: "relative" }}>
                    <TouchableOpacity 
                        style={styles.categoryCard}
                        onPress={() => item.title?.trim().toLowerCase() === "workout" ? handleWorkoutPress() : handleCategoryPress(item.id)}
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
                    <TouchableOpacity
                        style={{
                            position: "absolute",
                            top: 12,
                            right: 12,
                            padding: 8,
                            zIndex: 10,
                        }}
                        onPress={() => handleDeleteCategory(item.id, item.title)}
                    >
                        <Ionicons name="trash" size={18} color="#FF6B6B" />
                    </TouchableOpacity>
                </View>
            ))}

            </SmoothScrollView>

            <Modal
                visible={!!pendingDelete}
                transparent
                animationType="fade"
                onRequestClose={() => setPendingDelete(null)}
            >
                <View style={{ flex: 1, backgroundColor: "rgba(5,10,20,0.72)", justifyContent: "center", padding: 20 }}>
                    <View style={{ backgroundColor: "#0A0F1B", borderRadius: 18, borderWidth: 1, borderColor: "#24324A", padding: 18 }}>
                        <Text style={{ color: "#F5F7FF", fontSize: 18, fontWeight: "700", marginBottom: 8 }}>Delete Category</Text>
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
                                onPress={confirmDeleteCategory}
                                style={{ paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10, backgroundColor: "#FF6B6B" }}
                            >
                                <Text style={{ color: "#0A0F1B", fontWeight: "700" }}>Delete</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>
        </SafeAreaView>
    );
}
 
