import React, { useEffect, useRef } from 'react';
import {
    View,
    Text,
    ScrollView,
    TouchableOpacity,
    Animated,
    Dimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import Svg, {
    Polygon,
    Circle,
    Line,
    G,
    Defs,
    RadialGradient,
    Stop,
} from 'react-native-svg';
import styles from '../../styling/workout/ExerciseBreakdownScreen.styles';

const { width } = Dimensions.get('window');

// ─── Radar Chart ────────────────────────────────────────────────────────────
const RadarChart = () => {
    const cx = 160;
    const cy = 160;
    const maxR = 110;
    const levels = 5;

    const axes = [
        { label: 'STRENGTH', value: 87, score: 87 },
        { label: 'POWER', value: 88, score: 88},
        { label: 'MOBILITY', value: 85, score: 85},
        { label: 'RECOVERY', value: 83, score: 83},
        { label: 'VOLUME', value: 86, score: 86},
        { label: 'CARDIO', value: 84, score: 84},
    ];

    const n = axes.length;

    const getPoint = (index: number, radius: number) => {
        const angle = (Math.PI * 2 * index) / n - Math.PI / 2;
        return {
            x: cx + radius * Math.cos(angle),
            y: cy + radius * Math.sin(angle),
        };
    };

    // Grid polygons
    const gridPolygons = Array.from({ length: levels }, (_, i) => {
        const r = (maxR * (i + 1)) / levels;
        const pts = axes.map((_, idx) => {
            const p = getPoint(idx, r);
            return `${p.x},${p.y}`;
        });
        return pts.join(' ');
    });

    // Data polygon
    const dataPoints = axes.map((axis, i) => {
        const r = (axis.value / 100) * maxR;
        const p = getPoint(i, r);
        return `${p.x},${p.y}`;
    });

    // Label positions
    const labelOffset = 30;
    const labelPositions = axes.map((axis, i) => {
        const p = getPoint(i, maxR + labelOffset);
        return { ...p, ...axis };
    });

    return (
        <View style={styles.radarContainer}>
            <Svg width={320} height={320} viewBox="0 0 320 320">
                <Defs>
                    <RadialGradient id="glowGrad" cx="50%" cy="50%" r="50%">
                        <Stop offset="0%" stopColor="#CCFF00" stopOpacity="0.35" />
                        <Stop offset="100%" stopColor="#CCFF00" stopOpacity="0" />
                    </RadialGradient>
                </Defs>

                {/* Glow background */}
                <Circle cx={cx} cy={cy} r={maxR} fill="url(#glowGrad)" />

                {/* Grid lines */}
                {gridPolygons.map((pts, i) => (
                    <Polygon
                        key={`grid-${i}`}
                        points={pts}
                        fill="none"
                        stroke="rgba(204,255,0,0.15)"
                        strokeWidth={1}
                    />
                ))}

                {/* Axis spokes */}
                {axes.map((_, i) => {
                    const outer = getPoint(i, maxR);
                    return (
                        <Line
                            key={`spoke-${i}`}
                            x1={cx} y1={cy}
                            x2={outer.x} y2={outer.y}
                            stroke="rgba(204,255,0,0.2)"
                            strokeWidth={1}
                        />
                    );
                })}

                {/* Data area fill */}
                <Polygon
                    points={dataPoints.join(' ')}
                    fill="rgba(204,255,0,0.18)"
                    stroke="#CCFF00"
                    strokeWidth={2.5}
                    strokeLinejoin="round"
                />

                {/* Data dots */}
                {axes.map((axis, i) => {
                    const r = (axis.value / 100) * maxR;
                    const p = getPoint(i, r);
                    return (
                        <G key={`dot-${i}`}>
                            <Circle cx={p.x} cy={p.y} r={7} fill="rgba(204,255,0,0.3)" />
                            <Circle cx={p.x} cy={p.y} r={4} fill="#CCFF00" />
                        </G>
                    );
                })}
            </Svg>

            {/* Labels overlay */}
            {labelPositions.map((pos, i) => (
                <View
                    key={`label-${i}`}
                    style={[
                        styles.radarLabel,
                        {
                            left: pos.x - 30,
                            top: pos.y - 22,
                        },
                    ]}
                >
                    <Text style={styles.radarLabelText}>{pos.label}</Text>
                    <Text style={styles.radarLabelScore}>{pos.score}</Text>
                </View>
            ))}
        </View>
    );
};

// ─── Intensity Bar ────────────────────────────────────────────────────────────
const IntensityBar = () => {
    const anim = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        Animated.timing(anim, {
            toValue: 0.75,
            duration: 1200,
            delay: 400,
            useNativeDriver: false,
        }).start();
    }, []);

    const widthInterp = anim.interpolate({
        inputRange: [0, 1],
        outputRange: ['0%', '75%'],
    });

    return (
        <View style={styles.intensityTrack}>
            <Animated.View style={[styles.intensityFill, { width: widthInterp }]} />
        </View>
    );
};

// ─── Exercise Card ────────────────────────────────────────────────────────────
type ExerciseCardProps = {
    category: string;
    name: string;
    detail: string;
    volumeLabel: string;
    volume: string;
};

const ExerciseCard = ({ category, name, detail, volumeLabel, volume }: ExerciseCardProps) => (
    <TouchableOpacity style={styles.exerciseCard} activeOpacity={0.75}>
        <View style={styles.exerciseIconBox}>
            <Text style={styles.exerciseIconText}>
                {category === 'CHEST' ? '💪' : category === 'LEGS' ? '🦵' : '🔗'}
            </Text>
        </View>
        <View style={styles.exerciseInfo}>
            <View style={styles.categoryPill}>
                <Text style={styles.categoryText}>{category}</Text>
            </View>
            <Text style={styles.exerciseName}>{name}</Text>
            <Text style={styles.exerciseDetail}>{detail}</Text>
        </View>
        <View style={styles.exerciseVolume}>
            <Text style={styles.volumeLabel}>{volumeLabel}</Text>
            <Text style={styles.volumeValue}>{volume}</Text>
        </View>
        <Text style={styles.chevron}>›</Text>
    </TouchableOpacity>
);

// ─── Main Screen ──────────────────────────────────────────────────────────────
export default function ExerciseBreakdownScreen() {
    const navigation = useNavigation<any>();
    const fadeAnim = useRef(new Animated.Value(0)).current;
    const slideAnim = useRef(new Animated.Value(30)).current;

    useEffect(() => {
        Animated.parallel([
            Animated.timing(fadeAnim, { toValue: 1, duration: 700, useNativeDriver: true }),
            Animated.timing(slideAnim, { toValue: 0, duration: 700, useNativeDriver: true }),
        ]).start();
    }, []);

    const exercises = [
        { category: 'CHEST', name: 'Incline Press', detail: '4 x 10 @ 65 lbs', volumeLabel: 'VOLUME', volume: '2,600 lbs' },
        { category: 'LEGS', name: 'Bulgarian Split Squat', detail: '5 x 8 @ Bodyweight', volumeLabel: 'VOLUME', volume: '40 Reps' },
        { category: 'BACK', name: 'Lat Pulldown', detail: '4 x 12 @ 120 lbs', volumeLabel: 'VOLUME', volume: '5,760 lbs' },
    ];

    return (
        <View style={styles.root}>
            {/* Header */}
            <View style={styles.header}>
                <TouchableOpacity style={styles.menuBtn} onPress={() => navigation.goBack()}>
                    <Ionicons name="arrow-back-outline" size={20} color="#CCFF00" />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>EXERCISE BREAKDOWN</Text>
            </View>

            <ScrollView
                style={styles.scroll}
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={false}
            >
                <Animated.View style={{ opacity: fadeAnim, transform: [{ translateY: slideAnim }] }}>

                    {/* Radar Card */}
                    <View style={styles.card}>
                        <RadarChart />
                    </View>

                    {/* Score + Kcal Row */}
                    <View style={styles.row}>
                        {/* Overall Score */}
                        <View style={[styles.card, styles.scoreCard]}>
                            <Text style={styles.sectionLabel}>OVERALL SCORE</Text>
                            <View style={styles.scoreRow}>
                                <View>
                                    <Text style={styles.scoreValue}>
                                        86<Text style={styles.scoreMax}>/100</Text>
                                    </Text>
                                    <Text style={styles.scoreCaption}>
                                        Great work! You're performing{'\n'}strong across the board.
                                    </Text>
                                </View>
                                <View style={styles.trophyCircle} />
                            </View>
                        </View>

                        {/* Kcal */}
                        <View style={[styles.card, styles.kcalCard]}>
                            <Text style={styles.sectionLabel}>TOTAL KCAL BURNED</Text>
                                <View style={styles.kcalRow}>
                                <View style={styles.fireCircle} />
                                <Text style={styles.kcalValue}>482</Text>
                            </View>
                        </View>
                    </View>

                    {/* Intensity */}
                    <View style={styles.card}>
                        <View style={styles.intensityHeader}>
                            <Text style={styles.sectionLabel}>INTENSITY</Text>
                            <View style={styles.intensityBadge}>
                                <Text style={styles.intensityBadgeText}>HIGH</Text>
                            </View>
                        </View>
                        <IntensityBar />
                        <View style={styles.intensityTicks}>
                            {[0, 1, 2, 3, 4].map(i => (
                                <View key={i} style={styles.tick} />
                            ))}
                        </View>
                    </View>

                    {/* Exercise Volume */}
                    <Text style={styles.sectionTitle}>EXERCISE VOLUME BREAKDOWN</Text>
                    {exercises.map((ex, i) => (
                        <ExerciseCard key={i} {...ex} />
                    ))}

                    {/* Footer Banner */}
                    <View style={styles.footerBanner}>
                        <View style={styles.starCircle}>
                            <Text style={styles.starIcon}>⭐</Text>
                        </View>
                        <View>
                            <Text style={styles.footerTitle}>CONSISTENCY IS YOUR SUPERPOWER.</Text>
                            <Text style={styles.footerSub}>Keep showing up!</Text>
                        </View>
                    </View>

                </Animated.View>
            </ScrollView>
        </View>
    );
}
