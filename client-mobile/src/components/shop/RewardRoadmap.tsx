import { Ionicons } from "@expo/vector-icons";
import { useEffect, useRef, useState } from "react";
import {
    ActivityIndicator,
    Animated,
    Easing,
    Image,
    Text,
    TouchableOpacity,
    View,
    type LayoutChangeEvent,
} from "react-native";
import Svg, { Path } from "react-native-svg";

import { colors, createThemedStyles, fonts, radii, spacing } from "../../styling/theme";

export type RoadmapNodeState =
    /** Collected or owned. */
    | "done"
    /** The one to act on now: claim it, or buy it. */
    | "current"
    /** Further along the road. */
    | "locked";

export type RoadmapNode = {
    key: string;
    state: RoadmapNodeState;
    /** Shown inside the stop when there is no image. */
    icon: React.ComponentProps<typeof Ionicons>["name"];
    /** A picture of the item itself, e.g. a banner or a frame. */
    imageUrl?: string | null;
    /** Short text inside a locked or plain stop, e.g. "5" for level 5. */
    badge?: string;
    title: string;
    subtitle: string;
    /** The button under a current stop; omitted when nothing can be done yet. */
    actionLabel?: string;
    actionDisabled?: boolean;
    pending?: boolean;
    onAction?: () => void;
};

const ROW_HEIGHT = 168;
const NODE_SIZE = 64;
const CURRENT_NODE_SIZE = 76;
// Where each stop sits across the width, repeating: the road snakes like a
// level map instead of running down one column.
const LANES = [0.5, 0.78, 0.5, 0.22];

/**
 * A level-map road: stops one after another, joined by a winding path.
 *
 * It climbs, like a level map: the first stop sits at the bottom and the road
 * winds upward. Solid where you have been, dotted where you have not. The stop
 * you can act on now pulses and carries its button; everything past it waits
 * its turn. `onFocusY` reports where that stop sits, so the screen can scroll
 * to it rather than open on the far end of the road.
 */
export default function RewardRoadmap({
    nodes,
    onFocusY,
}: {
    nodes: RoadmapNode[];
    /** The top of the stop worth looking at, measured from the road's top. */
    onFocusY?: (y: number) => void;
}) {
    const [width, setWidth] = useState(0);
    // Index 0 is the start, at the bottom.
    const rowTop = (index: number) => (nodes.length - 1 - index) * ROW_HEIGHT;

    // Where you are: the stop to act on, else the furthest one done, else the start.
    const currentIndex = nodes.findIndex((node) => node.state === "current");
    let lastDoneIndex = -1;
    nodes.forEach((node, index) => {
        if (node.state === "done") lastDoneIndex = index;
    });
    const focusIndex = currentIndex !== -1 ? currentIndex : Math.max(lastDoneIndex, 0);

    useEffect(() => {
        if (width > 0 && nodes.length > 0) {
            onFocusY?.((nodes.length - 1 - focusIndex) * ROW_HEIGHT);
        }
        // Only when the road is first laid out or where you are moves.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [width, focusIndex, nodes.length]);

    const handleLayout = (event: LayoutChangeEvent) => {
        const next = Math.round(event.nativeEvent.layout.width);
        if (next !== width) setWidth(next);
    };

    const points = nodes.map((_, index) => ({
        x: width * LANES[index % LANES.length]!,
        y: rowTop(index) + CURRENT_NODE_SIZE / 2,
    }));
    const height = Math.max(1, nodes.length) * ROW_HEIGHT;

    return (
        <View style={[styles.root, { height }]} onLayout={handleLayout}>
            {width > 0 ? (
                <Svg width={width} height={height} style={styles.path}>
                    {points.slice(1).map((point, index) => {
                        const from = points[index]!;
                        const midY = (from.y + point.y) / 2;
                        // A segment is travelled once the stop it leads to is done.
                        const travelled = nodes[index + 1]!.state === "done";
                        return (
                            <Path
                                key={nodes[index + 1]!.key}
                                d={`M ${from.x} ${from.y} C ${from.x} ${midY}, ${point.x} ${midY}, ${point.x} ${point.y}`}
                                stroke={travelled ? colors.accent : colors.border}
                                strokeWidth={travelled ? 8 : 6}
                                strokeLinecap="round"
                                strokeDasharray={travelled ? undefined : "1 14"}
                                fill="none"
                            />
                        );
                    })}
                </Svg>
            ) : null}

            {width > 0
                ? nodes.map((node, index) => (
                    <RoadmapStop key={node.key} node={node} x={points[index]!.x} y={rowTop(index)} />
                ))
                : null}
        </View>
    );
}

const LABEL_WIDTH = 150;

function RoadmapStop({ node, x, y }: { node: RoadmapNode; x: number; y: number }) {
    const isCurrent = node.state === "current";
    const isDone = node.state === "done";
    const size = isCurrent ? CURRENT_NODE_SIZE : NODE_SIZE;
    const pulse = useRef(new Animated.Value(0)).current;

    // The stop you can act on breathes, so the eye finds it on a long road.
    useEffect(() => {
        if (!isCurrent) return;
        const loop = Animated.loop(
            Animated.timing(pulse, {
                toValue: 1,
                duration: 1400,
                easing: Easing.out(Easing.quad),
                useNativeDriver: true,
            })
        );
        loop.start();
        return () => loop.stop();
    }, [isCurrent, pulse]);

    return (
        <View
            style={[styles.stop, { left: x - LABEL_WIDTH / 2, top: y + (CURRENT_NODE_SIZE - size) / 2 }]}
            pointerEvents="box-none"
        >
            <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
                {isCurrent ? (
                    <Animated.View
                        pointerEvents="none"
                        style={[
                            styles.pulseRing,
                            {
                                width: size,
                                height: size,
                                borderRadius: size / 2,
                                opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.55, 0] }),
                                transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.55] }) }],
                            },
                        ]}
                    />
                ) : null}
                <View
                    style={[
                        styles.node,
                        { width: size, height: size, borderRadius: size / 2 },
                        isDone && styles.nodeDone,
                        isCurrent && styles.nodeCurrent,
                        node.state === "locked" && styles.nodeLocked,
                    ]}
                >
                    {node.imageUrl ? (
                        <Image
                            source={{ uri: node.imageUrl }}
                            resizeMode="cover"
                            style={[styles.nodeImage, node.state === "locked" && styles.nodeImageLocked]}
                        />
                    ) : node.badge && !isDone ? (
                        <Text style={[styles.nodeBadge, isCurrent && styles.nodeBadgeCurrent]}>{node.badge}</Text>
                    ) : (
                        <Ionicons
                            name={isDone ? "checkmark" : node.icon}
                            size={isCurrent ? 30 : 24}
                            color={isDone ? colors.onAccent : isCurrent ? colors.accent : colors.textMuted}
                        />
                    )}
                    {isDone && node.imageUrl ? (
                        <View style={styles.doneTick}>
                            <Ionicons name="checkmark" size={12} color={colors.onAccent} />
                        </View>
                    ) : null}
                    {node.state === "locked" && node.imageUrl ? (
                        <View style={styles.lockBadge}>
                            <Ionicons name="lock-closed" size={11} color={colors.textMuted} />
                        </View>
                    ) : null}
                </View>
            </View>

            <Text style={[styles.title, node.state === "locked" && styles.titleLocked]} numberOfLines={1}>
                {node.title}
            </Text>
            <Text style={styles.subtitle} numberOfLines={1}>
                {node.subtitle}
            </Text>

            {isCurrent && node.actionLabel ? (
                <TouchableOpacity
                    accessibilityRole="button"
                    activeOpacity={0.86}
                    disabled={node.actionDisabled || node.pending}
                    style={[styles.action, (node.actionDisabled || node.pending) && styles.actionDisabled]}
                    onPress={node.onAction}
                >
                    {node.pending ? (
                        <ActivityIndicator size="small" color={colors.onAccent} />
                    ) : (
                        <Text style={styles.actionText}>{node.actionLabel}</Text>
                    )}
                </TouchableOpacity>
            ) : null}
        </View>
    );
}

const styles = createThemedStyles((colors) => ({
    root: {
        position: "relative",
        marginTop: spacing.sm,
    },
    path: {
        position: "absolute",
        top: 0,
        left: 0,
    },
    stop: {
        position: "absolute",
        width: LABEL_WIDTH,
        alignItems: "center",
    },
    pulseRing: {
        position: "absolute",
        backgroundColor: colors.accent,
    },
    node: {
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
        borderWidth: 3,
        borderColor: colors.border,
        backgroundColor: colors.card,
    },
    nodeDone: {
        borderColor: colors.accent,
        backgroundColor: colors.accent,
    },
    nodeCurrent: {
        borderColor: colors.accent,
        backgroundColor: colors.card,
    },
    nodeLocked: {
        backgroundColor: colors.surface,
    },
    nodeImage: {
        width: "100%",
        height: "100%",
    },
    nodeImageLocked: {
        opacity: 0.35,
    },
    nodeBadge: {
        color: colors.textMuted,
        fontFamily: fonts.display,
        fontSize: 20,
    },
    nodeBadgeCurrent: {
        color: colors.accent,
        fontSize: 24,
    },
    doneTick: {
        position: "absolute",
        right: 4,
        bottom: 4,
        width: 18,
        height: 18,
        borderRadius: 9,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.accent,
    },
    lockBadge: {
        position: "absolute",
        right: 5,
        bottom: 5,
        width: 18,
        height: 18,
        borderRadius: 9,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.card,
    },
    title: {
        marginTop: 6,
        color: colors.text,
        fontFamily: fonts.labelStrong,
        fontSize: 13,
        textAlign: "center",
    },
    titleLocked: {
        color: colors.textSecondary,
    },
    subtitle: {
        marginTop: 1,
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 11,
        textAlign: "center",
    },
    action: {
        minWidth: 96,
        marginTop: 6,
        paddingHorizontal: 14,
        paddingVertical: 7,
        alignItems: "center",
        borderRadius: radii.pill,
        backgroundColor: colors.accent,
    },
    actionDisabled: {
        opacity: 0.5,
    },
    actionText: {
        color: colors.onAccent,
        fontFamily: fonts.button,
        fontSize: 13,
    },
}));
