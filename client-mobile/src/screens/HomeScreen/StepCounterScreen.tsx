// StepCounterScreen.jsx

import React from "react";
import {
    View,
    Text,
    ScrollView,
    TouchableOpacity,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { Svg, Circle, Defs, LinearGradient, Stop } from "react-native-svg";

import { styles } from "../../styling/Page/stepsStyles";
import TopNavbar from "../../components/TopNavbar";
type NavigationProp = NativeStackNavigationProp<any>;
const weekData = [
    { day: "Mon", steps: 11200, type: "done" },
    { day: "Tue", steps: 8700, type: "done" },
    { day: "Wed", steps: 12400, type: "done" },
    { day: "Thu", steps: 7600, type: "low" },
    { day: "Fri", steps: 10100, type: "done" },
    { day: "Sat", steps: 9300, type: "done" },
    { day: "Sun", steps: 8450, type: "today" },
];

const radius = 84;
const circumference = 2 * Math.PI * radius;
const progress = 84.5;
const strokeDashoffset =
    circumference - (circumference * progress) / 100;

export default function StepCounterScreen() {
    const navigation = useNavigation<NavigationProp>();

    const maxSteps = Math.max(
        ...weekData.map(function (item) {
            return item.steps;
        })
    );

    return (
        <SafeAreaView style={styles.container}>
            <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.scrollContent}
            >
                <TopNavbar/>
                
                <View style={{
                    flexDirection: "row",
                    alignItems: "center",
                    paddingHorizontal: 0,
                    paddingVertical: 12,
                    marginBottom: 8,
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
                        Steps Details
                    </Text>
                </View>

                {/* Ring */}
                <View style={styles.ringSection}>
                    <View style={styles.ringContainer}>

                        <View style={styles.ringGlow} />

                        <Svg
                            width={200}
                            height={200}
                            style={styles.svg}
                        >
                            <Defs>
                                <LinearGradient
                                    id="grad"
                                    x1="0%"
                                    y1="0%"
                                    x2="100%"
                                    y2="0%"
                                >
                                    <Stop
                                        offset="0%"
                                        stopColor="#00ff87"
                                    />
                                    <Stop
                                        offset="100%"
                                        stopColor="#00c6fb"
                                    />
                                </LinearGradient>
                            </Defs>

                            <Circle
                                cx="100"
                                cy="100"
                                r={radius}
                                stroke="#141428"
                                strokeWidth="14"
                                fill="none"
                            />

                            <Circle
                                cx="100"
                                cy="100"
                                r={radius}
                                stroke="url(#grad)"
                                strokeWidth="14"
                                strokeLinecap="round"
                                strokeDasharray={circumference}
                                strokeDashoffset={strokeDashoffset}
                                fill="none"
                            />
                        </Svg>

                        <View style={styles.ringInner}>
                            <Text style={styles.ringSteps}>
                                8,450
                            </Text>

                            <Text style={styles.ringLabel}>
                                steps today
                            </Text>

                            <Text style={styles.ringGoal}>
                                Goal: 10,000
                            </Text>
                        </View>
                    </View>

                    {/* Progress */}
                    <View style={styles.progressPill}>
                        <Text style={styles.progressText}>
                            Progress
                        </Text>

                        <View style={styles.progressTrack}>
                            <View
                                style={[
                                    styles.progressFill,
                                    { width: "84.5%" },
                                ]}
                            />
                        </View>

                        <Text style={styles.progressPct}>
                            84.5%
                        </Text>
                    </View>
                </View>

                {/* Stats */}
                <Text style={styles.sectionLabel}>
                    Activity stats
                </Text>

                <View style={styles.statsGrid}>

                    <View style={[styles.statCard, styles.greenCard]}>
                        <View style={[styles.statIcon, styles.greenIcon]}>
                            <Ionicons
                                name="flame"
                                size={18}
                                color="#00ff87"
                            />
                        </View>

                        <Text style={styles.statValue}>
                            423
                            <Text style={styles.greenUnit}>
                                kcal
                            </Text>
                        </Text>

                        <Text style={styles.statLabel}>
                            Calories burned
                        </Text>

                        <Text style={styles.statDelta}>
                            +12% vs yesterday
                        </Text>
                    </View>

                    <View style={[styles.statCard, styles.blueCard]}>
                        <View style={[styles.statIcon, styles.blueIcon]}>
                            <Ionicons
                                name="location"
                                size={18}
                                color="#00c4ff"
                            />
                        </View>

                        <Text style={styles.statValue}>
                            5.9
                            <Text style={styles.blueUnit}>
                                km
                            </Text>
                        </Text>

                        <Text style={styles.statLabel}>
                            Distance walked
                        </Text>

                        <Text style={styles.statDelta}>
                            +0.8km vs yesterday
                        </Text>
                    </View>

                    <View style={[styles.statCard, styles.purpleCard]}>
                        <View style={[styles.statIcon, styles.purpleIcon]}>
                            <Ionicons
                                name="time"
                                size={18}
                                color="#a78bfa"
                            />
                        </View>

                        <Text style={styles.statValue}>
                            72
                            <Text style={styles.purpleUnit}>
                                min
                            </Text>
                        </Text>

                        <Text style={styles.statLabel}>
                            Active minutes
                        </Text>

                        <Text style={styles.statDelta}>
                            +15min this week
                        </Text>
                    </View>

                    <View style={[styles.statCard, styles.orangeCard]}>
                        <View style={[styles.statIcon, styles.orangeIcon]}>
                            <Ionicons
                                name="flash"
                                size={18}
                                color="#fb923c"
                            />
                        </View>

                        <Text style={styles.statValue}>
                            5
                            <Text style={styles.orangeUnit}>
                                {" "}days
                            </Text>
                        </Text>

                        <Text style={styles.statLabel}>
                            Active streak
                        </Text>

                        <Text style={styles.statDelta}>
                            Personal best!
                        </Text>
                    </View>
                </View>

                {/* Weekly Chart */}
                <View style={styles.chartCard}>

                    <View style={styles.chartHeader}>
                        <Text style={styles.chartTitle}>
                            Weekly steps
                        </Text>

                        <Text style={styles.chartAvg}>
                            Avg:{" "}
                            <Text style={styles.chartAvgHighlight}>
                                9,240
                            </Text>
                            /day
                        </Text>
                    </View>

                    <View style={styles.barsWrap}>
                        {weekData.map(function (item, index) {

                            const height =
                                (item.steps / maxSteps) * 100;

                            return (
                                <View
                                    key={index}
                                    style={styles.barCol}
                                >
                                    <View style={styles.barOuter}>
                                        <View
                                            style={[
                                                styles.barFill,
                                                item.type === "today" &&
                                                styles.todayBar,
                                                item.type === "done" &&
                                                styles.doneBar,
                                                item.type === "low" &&
                                                styles.lowBar,
                                                {
                                                    height: `${height}%`,
                                                },
                                            ]}
                                        />
                                    </View>

                                    <Text
                                        style={[
                                            styles.barDay,
                                            item.type === "today" &&
                                            styles.todayBarDay,
                                        ]}
                                    >
                                        {item.day}
                                    </Text>
                                </View>
                            );
                        })}
                    </View>
                </View>

                {/* Achievement */}
                <View style={styles.achievementCard}>

                    <View style={styles.achievementIcon}>
                        <Ionicons
                            name="trophy"
                            size={24}
                            color="#a78bfa"
                        />
                    </View>

                    <View style={{ flex: 1 }}>
                        <Text style={styles.achievementTitle}>
                            New achievement
                        </Text>

                        <View style={styles.badge}>
                            <Ionicons
                                name="flash"
                                size={11}
                                color="#a78bfa"
                            />

                            <Text style={styles.badgeText}>
                                5-day streak
                            </Text>
                        </View>

                        <Text style={styles.achievementMsg}>
                            You've hit your goal 5 days in a row.
                            Keep the momentum!
                        </Text>
                    </View>
                </View>

                {/* Motivation */}
                <View style={styles.motiveCard}>

                    <View style={styles.motiveIcon}>
                        <MaterialCommunityIcons
                            name="format-quote-close"
                            size={20}
                            color="#00ff87"
                        />
                    </View>

                    <Text style={styles.motiveText}>
                        "The only bad workout is the one that
                        didn't happen. You're crushing it today."
                    </Text>
                </View>

            </ScrollView>
        </SafeAreaView>
    );
}
