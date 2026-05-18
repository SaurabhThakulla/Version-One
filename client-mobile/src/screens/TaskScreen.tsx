import React from "react";
import {
    View,
    Text,
    TouchableOpacity,
    TextInput,
} from "react-native";

import { SafeAreaView } from "react-native-safe-area-context";
import { styles } from "../styling/Page/taskStyles";

const categories = [
    {
        id: 1,
        title: "Workout",
        short: "WO",
        description: "Strength blocks for push, pull, and leg days.",
        tasks: 15,
        completed: 4,
        left: 11,
        color: "#C8FF4D",
        progress: 35,
    },
    {
        id: 2,
        title: "Habits",
        short: "HB",
        description: "Small wins that stack up through the week.",
        tasks: 5,
        completed: 5,
        left: 0,
        color: "#79A8FF",
        progress: 100,
    },
    {
        id: 3,
        title: "Diet",
        short: "DT",
        description: "Meals and nutrition checkpoints for the day.",
        tasks: 5,
        completed: 0,
        left: 5,
        color: "#FF9B6A",
        progress: 0,
    },
];

export default function TasksScreen() {
    return (
        <SafeAreaView style={styles.container}>

            <View style={styles.backgroundGlowTop} />
            <View style={styles.backgroundGlowBottom} />

            {/* Header */}
            <View style={styles.topbar}>

                <View>
                    <Text style={styles.brandSub}>
                        FitCore planner
                    </Text>

                    <Text style={styles.brandTitle}>
                        Daily task flow
                    </Text>
                </View>

                <TouchableOpacity style={styles.bell}>
                    <Text style={styles.bellText}>!</Text>
                </TouchableOpacity>

            </View>

            {/* Stats */}
            <View style={styles.statsRow}>

                <View style={styles.statCard}>
                    <Text style={styles.statLabel}>TOTAL</Text>
                    <Text style={styles.statValue}>25</Text>
                    <Text style={styles.statSub}>tasks queued</Text>
                </View>

                <View style={styles.statCard}>
                    <Text style={styles.statLabel}>DONE</Text>
                    <Text style={styles.statValue}>9</Text>
                    <Text style={styles.statSub}>completed today</Text>
                </View>

                <View style={styles.statCard}>
                    <Text style={styles.statLabel}>ACTIVE</Text>
                    <Text style={styles.statValue}>3</Text>
                    <Text style={styles.statSub}>categories live</Text>
                </View>

            </View>

            {/* Quick Add */}
            <View style={styles.quickCard}>

                <Text style={styles.quickTitle}>
                    Quick capture
                </Text>

                <Text style={styles.quickDesc}>
                    Drop a task into your custom list instantly.
                </Text>

                <View style={styles.inputShell}>

                    <TextInput
                        placeholder="Add a custom task"
                        placeholderTextColor="#7383A6"
                        style={styles.input}
                    />

                    <TouchableOpacity style={styles.addBtn}>
                        <Text style={styles.addBtnText}>+</Text>
                    </TouchableOpacity>

                </View>

            </View>

            {/* Section */}
            <View style={styles.sectionHeader}>

                <Text style={styles.sectionTitle}>
                    CATEGORIES
                </Text>

                <Text style={styles.sectionRight}>
                    3 areas active
                </Text>

            </View>

            {/* Cards */}
            {categories.map((item) => (
                <TouchableOpacity
                    key={item.id}
                    style={styles.categoryCard}
                    activeOpacity={0.9}
                >

                    <View style={styles.categoryTop}>

                        <View style={styles.categoryLeft}>

                            <View
                                style={[
                                    styles.categoryIcon,
                                    { backgroundColor: item.color }
                                ]}
                            >
                                <Text style={styles.categoryIconText}>
                                    {item.short}
                                </Text>
                            </View>

                            <View style={styles.categoryContent}>

                                <Text style={styles.categoryTitle}>
                                    {item.title}
                                </Text>

                                <Text style={styles.categoryDescription}>
                                    {item.description}
                                </Text>

                            </View>

                        </View>

                        <View
                            style={[
                                styles.badge,
                                {
                                    backgroundColor: item.color + "20"
                                }
                            ]}
                        >
                            <Text
                                style={[
                                    styles.badgeText,
                                    { color: item.color }
                                ]}
                            >
                                {item.tasks} tasks
                            </Text>
                        </View>

                    </View>

                    {/* Progress */}
                    <View style={styles.progressTrack}>

                        <View
                            style={[
                                styles.progressFill,
                                {
                                    width: `${item.progress}%`,
                                    backgroundColor: item.color,
                                }
                            ]}
                        />

                    </View>

                    <View style={styles.cardMeta}>

                        <Text style={styles.metaText}>
                            {item.completed} completed
                        </Text>

                        <Text style={styles.metaText}>
                            {item.left} left
                        </Text>

                    </View>

                </TouchableOpacity>
            ))}

        </SafeAreaView>
    );
}