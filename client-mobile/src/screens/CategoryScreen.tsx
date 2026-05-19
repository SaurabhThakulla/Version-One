import React from "react";
import {
    View,
    Text,
    TouchableOpacity,
    StyleSheet,
    Alert,
} from "react-native";
import { useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { styles } from "../styling/Page/categoryStyles";
import { Ionicons } from "@expo/vector-icons";
import CreateActionCard from "../components/ui/CreateActionCard";
import TopNavbar from "../components/TopNavbar";
import { SafeAreaView } from "react-native-safe-area-context";
import SmoothScrollView from "../components/ui/SmoothScrollView";

type NavigationProp = NativeStackNavigationProp<any>;

const categories = [
    {
        id: 1,
        title: "Workout",
        short: "WO",
        description:
            "Strength blocks for push, pull, and leg days.",
        tasks: "15 tasks",
        completed: 4,
        left: 11,
        color: "#C8FF4D",
        progress: "35%",
    },
    {
        id: 2,
        title: "Habits",
        short: "HB",
        description:
            "Small wins that stack up through the week.",
        tasks: "5 tasks",
        completed: 5,
        left: 0,
        color: "#79A8FF",
        progress: "100%",
    },
    {
        id: 3,
        title: "Diet",
        short: "DT",
        description:
            "Meals and nutrition checkpoints for the day.",
        tasks: "5 tasks",
        completed: 0,
        left: 5,
        color: "#FF9B6A",
        progress: "0%",
    },
];

export default function categoriesScreen() {
    const navigation = useNavigation<NavigationProp>();

    const handleCreateCategory = (title: string, description: string) => {
        if (!title.trim()) {
            Alert.alert("Error", "Please enter a category title");
            return Promise.resolve();
        }

        return new Promise<void>((resolve) => {
            setTimeout(() => {
                Alert.alert(
                    "Success",
                    description.trim()
                        ? `Category "${title}" created with description.`
                        : `Category "${title}" created!`
                );
                resolve();
            }, 1000);
        });
    };

    const handleCategoryPress = (categoryId: number) => {
        navigation.navigate("Tasks", { categoryId });
    };

    return (
        <SafeAreaView style={styles.container}> 
            <View style={styles.backgroundGlowRight} />
            <View style={styles.backgroundGlowTop} />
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
                description="Create and organize workout, diet, and habit categories."
                iconName="view-grid-plus-outline"
                buttonText="Create Category"
                eyebrow="Category Tools"
                helperText="Workout, diet, habits"
                accentColor="#C8FF4D"
                onCreate={handleCreateCategory}
            />

            <View style={styles.statsRow}>
                <View style={styles.statCard}>
                    <Text style={styles.statLabel}>Total</Text>
                    <Text style={styles.statValue}>0</Text>
                    <Text style={styles.statNote}>categories queued</Text>
                </View>
                <View style={styles.statCard}>
                    <Text style={styles.statLabel}>Done</Text>
                    <Text style={styles.statValue}>0</Text>
                    <Text style={styles.statNote}>completed today</Text>
                </View>
                <View style={styles.statCard}>
                    <Text style={styles.statLabel}>Active</Text>
                    <Text style={styles.statValue}>0</Text>
                    <Text style={styles.statNote}>categories live</Text>
                </View>
            </View>

            {categories.map((item) => (
                <TouchableOpacity 
                    key={item.id} 
                    style={styles.categoryCard}
                    onPress={() => handleCategoryPress(item.id)}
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
                        <View style={[
                            styles.taskBadge,
                            {
                                backgroundColor: item.color + "14",
                                borderColor: item.color + "33",
                            }
                        ]}>
                            <Text style={[styles.taskBadgeText, { color: item.color }]}>
                                {item.tasks}
                            </Text>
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
            ))}

            </SmoothScrollView>
        </SafeAreaView>
    );
}
 
