import React from "react";
import { SafeAreaView } from "react-native-safe-area-context";import {
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";

import { Ionicons } from "@expo/vector-icons";

import CreateActionCard from "../components/ui/CreateActionCard";
import SmoothScrollView from "../components/ui/SmoothScrollView";
import { styles } from "../styling/Page/postsStyles";
import TopNavbar from "../components/TopNavbar";

const posts = [
    {
        id: 1,
        author: "Alex Carter",
        time: "2h ago",
        tag: "Workout",
        title: "How do I increase bench press strength fast?",
        desc: "I've been stuck at 70kg for almost 2 months.",
        votes: 128,
        comments: 42,
        avatar: "A",
        color: "#C8F53B",
    },
    {
        id: 2,
        author: "Sophie Lee",
        time: "5h ago",
        tag: "Diet",
        title: "Best cheap protein foods for students?",
        desc: "Need affordable protein options besides whey.",
        votes: 94,
        comments: 38,
        avatar: "S",
        color: "#5B8AFF",
    },
];

export default function FeedScreen() {
    return (
        <SafeAreaView style={styles.container}>
            <View style={styles.backgroundGlowGreen} />
            <View style={styles.backgroundGlowBlue} />
            <SmoothScrollView
                contentContainerStyle={styles.scrollContainer}
            >
                <TopNavbar username="saurabh" />

                <View style={styles.searchWrapper}>
                    <View style={styles.searchBox}>
                        <Ionicons
                            name="search"
                            size={18}
                            color="#8C8CA1"
                        />

                        <TextInput
                            placeholder="Search workouts, diets, discussions..."
                            placeholderTextColor="#8C8CA1"
                            style={styles.searchInput}
                        />
                    </View>
                </View>

                <View style={styles.createActionWrap}>
                    <CreateActionCard
                        title="Add Post"
                        description="Share workout progress, questions, meals, and milestone updates from one reusable action card."
                        iconName="message-plus-outline"
                        buttonText="Create Post"
                        eyebrow="Community Post"
                        helperText="Photos, progress, questions"
                        accentColor="#C8FF4D"
                    />
                </View>

                <View style={styles.sectionHeader}>
                    <Text style={styles.sectionTitle}>
                        Hot Posts
                    </Text>

                    <View style={styles.trendingBadge}>
                        <Text style={styles.trendingText}>
                            Trending Now
                        </Text>
                    </View>
                </View>

                <View style={styles.postsWrapper}>
                    {posts.map((post) => (
                        <View key={post.id} style={styles.postCard}>

                            {/* shine line */}
                            <View style={styles.postCardShine} />

                            {/* top row — author + tag */}
                            <View style={styles.postTop}>
                                <View style={styles.authorRow}>
                                    <View style={[styles.avatarBox, { backgroundColor: post.color }]}>
                                        <Text style={styles.avatarText}>{post.avatar}</Text>
                                    </View>
                                    <View>
                                        <Text style={styles.authorName}>{post.author}</Text>
                                        <Text style={styles.postTime}>{post.time}</Text>
                                    </View>
                                </View>

                                <View style={[
                                    styles.tagBadge,
                                    {
                                        backgroundColor: post.tag === "Workout"
                                            ? "rgba(200,245,59,0.08)"
                                            : "rgba(80,140,255,0.08)",
                                        borderColor: post.tag === "Workout"
                                            ? "rgba(200,245,59,0.15)"
                                            : "rgba(80,140,255,0.15)",
                                    }
                                ]}>
                                    <Text style={{ color: post.tag === "Workout" ? "#C8F53B" : "#6B9FFF" }}>
                                        {post.tag}
                                    </Text>
                                </View>
                            </View>

                            {/* title + desc */}
                            <Text style={styles.postTitle}>{post.title}</Text>
                            <Text style={styles.postDescription}>{post.desc}</Text>

                            {/* bottom row — votes + actions */}
                            <View style={styles.postBottom}>
                                <View style={styles.voteRow}>
                                    <TouchableOpacity style={styles.voteButton}>
                                        <Ionicons name="chevron-up" size={15} color="#C8F53B" />
                                    </TouchableOpacity>
                                    <Text style={styles.voteCount}>{post.votes}</Text>
                                    <TouchableOpacity style={styles.voteButton}>
                                        <Ionicons name="chevron-down" size={15} color="#555870" />
                                    </TouchableOpacity>
                                </View>

                                <View style={styles.actionsRight}>
                                    <TouchableOpacity style={styles.actionBtn}>
                                        <Ionicons name="chatbubble-outline" size={12} color="#555870" />
                                        <Text style={styles.bottomActionText}>{post.comments}</Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity style={styles.actionBtn}>
                                        <Ionicons name="arrow-redo-outline" size={12} color="#555870" />
                                        <Text style={styles.bottomActionText}>Share</Text>
                                    </TouchableOpacity>
                                </View>
                            </View>

                        </View>
                    ))}
                </View>
            </SmoothScrollView>
        </SafeAreaView>
    );
}
