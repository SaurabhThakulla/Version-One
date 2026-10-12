import React, { useCallback, useRef, useState, type ReactNode } from "react";
import * as Haptics from "expo-haptics";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
    measure,
    scrollTo,
    useAnimatedReaction,
    useAnimatedRef,
    useAnimatedStyle,
    useFrameCallback,
    useSharedValue,
    withSpring,
    withTiming,
    type AnimatedRef,
    type SharedValue,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

/**
 * Exercise cards that are rearranged by dragging the cards themselves.
 *
 * Hold any card: every card folds down to a slim row where it stands, the held
 * one lifts under the finger, and the rest slide out of its way as it moves.
 * Letting go puts the cards back at full size in the new order. Folding them
 * is what makes this workable -- a full card is taller than half the screen
 * and full of inputs, and dragging one of those past another is guesswork.
 *
 * The scroll view has to be animated (`scrollRef`), so the dragged row can
 * follow the finger while the list scrolls under it near the screen edges.
 */

type Item = { id: string };

type Props<T extends Item> = {
    items: T[];
    enabled: boolean;
    scrollRef: AnimatedRef<any>;
    scrollY: SharedValue<number>;
    /** The full card, as it shows when nothing is being dragged. */
    renderItem: (item: T, index: number) => ReactNode;
    /** The slim row a card folds to while the list is being rearranged. */
    renderCompact: (item: T) => ReactNode;
    onDragStateChange?: (dragging: boolean) => void;
    /** Every id, in the new order; only called when the order changed. */
    onReorder: (orderedIds: string[]) => void;
};

export const COMPACT_ROW_HEIGHT = 68;
const HOLD_TO_DRAG_MS = 300;
const EDGE_ZONE = 90;
const MAX_AUTO_SCROLL = 14;
const SPRING = { damping: 24, stiffness: 280, mass: 0.6 };

type Positions = Record<string, number>;

function moveInPositions(positions: Positions, from: number, to: number): Positions {
    "worklet";
    const next: Positions = {};
    for (const id in positions) {
        const position = positions[id]!;
        if (position === from) {
            next[id] = to;
        } else if (from < to && position > from && position <= to) {
            next[id] = position - 1;
        } else if (from > to && position >= to && position < from) {
            next[id] = position + 1;
        } else {
            next[id] = position;
        }
    }
    return next;
}

const clamp = (value: number, min: number, max: number) => {
    "worklet";
    return Math.min(Math.max(value, min), max);
};

const liftHaptic = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
};
const stepHaptic = () => {
    void Haptics.selectionAsync().catch(() => undefined);
};

type DragState = {
    /** The lifted card's id; null while nothing is lifted. */
    activeId: SharedValue<string | null>;
    positions: SharedValue<Positions>;
    /** Lifted row's top, relative to the list. */
    activeTop: SharedValue<number>;
    fingerY: SharedValue<number>;
    viewportTop: SharedValue<number>;
    viewportHeight: SharedValue<number>;
    /** The list's top inside the scroll content. */
    listTop: SharedValue<number>;
};

function DraggableCard<T extends Item>({
    item,
    index,
    ids,
    enabled,
    folded,
    state,
    scrollRef,
    scrollY,
    listRef,
    renderItem,
    renderCompact,
    onLift,
    onDrop,
}: {
    item: T;
    index: number;
    ids: string[];
    enabled: boolean;
    folded: boolean;
    state: DragState;
    scrollRef: AnimatedRef<any>;
    scrollY: SharedValue<number>;
    listRef: AnimatedRef<Animated.View>;
    renderItem: Props<T>["renderItem"];
    renderCompact: Props<T>["renderCompact"];
    onLift: (id: string) => void;
    onDrop: (orderedIds: string[]) => void;
}) {
    const top = useSharedValue(index * COMPACT_ROW_HEIGHT);
    const count = ids.length;

    // Rows that are not lifted take their slot: at once when the list folds,
    // with a spring when the lifted row pushes them along.
    useAnimatedReaction(
        () => ({ position: state.positions.value[item.id], lifted: state.activeId.value }),
        (current, previous) => {
            if (current.position === undefined || current.lifted === item.id) return;
            const target = current.position * COMPACT_ROW_HEIGHT;
            const justFolded = previous?.lifted == null && current.lifted !== null;
            top.value = justFolded ? target : withSpring(target, SPRING);
        }
    );

    const pan = Gesture.Pan()
        .enabled(enabled)
        .activateAfterLongPress(HOLD_TO_DRAG_MS)
        .onStart((event) => {
            const viewport = measure(scrollRef);
            const list = measure(listRef);
            if (!viewport || !list) return;

            state.viewportTop.value = viewport.pageY;
            state.viewportHeight.value = viewport.height;
            // Taken before the cards fold: content above the list does not move.
            state.listTop.value = list.pageY - viewport.pageY + scrollY.value;
            state.positions.value = Object.fromEntries(ids.map((id, position) => [id, position]));
            state.fingerY.value = event.absoluteY;
            state.activeTop.value = clamp(
                event.absoluteY - viewport.pageY + scrollY.value - state.listTop.value - COMPACT_ROW_HEIGHT / 2,
                0,
                (count - 1) * COMPACT_ROW_HEIGHT
            );
            state.activeId.value = item.id;
            scheduleOnRN(onLift, item.id);
            scheduleOnRN(liftHaptic);
        })
        .onUpdate((event) => {
            if (state.activeId.value !== item.id) return;
            state.fingerY.value = event.absoluteY;
        })
        .onFinalize(() => {
            if (state.activeId.value !== item.id) return;
            const slot = state.positions.value[item.id] ?? 0;
            const ordered = [...ids].sort(
                (left, right) => (state.positions.value[left] ?? 0) - (state.positions.value[right] ?? 0)
            );
            state.activeTop.value = withTiming(slot * COMPACT_ROW_HEIGHT, { duration: 140 }, () => {
                scheduleOnRN(onDrop, ordered);
            });
        });

    const animatedStyle = useAnimatedStyle(() => {
        const lifted = state.activeId.value === item.id;
        if (!folded) {
            return { top: 0, zIndex: 0, transform: [{ scale: 1 }], shadowOpacity: 0, elevation: 0 };
        }
        return {
            top: lifted ? state.activeTop.value : top.value,
            zIndex: lifted ? 20 : 0,
            transform: [{ scale: withSpring(lifted ? 1.03 : 1, SPRING) }],
            shadowOpacity: lifted ? 0.3 : 0,
            elevation: lifted ? 10 : 0,
        };
    });

    return (
        <GestureDetector gesture={pan}>
            <Animated.View
                style={[
                    folded
                        ? { position: "absolute", left: 0, right: 0, height: COMPACT_ROW_HEIGHT }
                        : null,
                    {
                        shadowColor: "#000000",
                        shadowOffset: { width: 0, height: 8 },
                        shadowRadius: 14,
                    },
                    animatedStyle,
                ]}
            >
                {folded ? renderCompact(item) : renderItem(item, index)}
            </Animated.View>
        </GestureDetector>
    );
}

export default function DraggableExerciseList<T extends Item>({
    items,
    enabled,
    scrollRef,
    scrollY,
    renderItem,
    renderCompact,
    onDragStateChange,
    onReorder,
}: Props<T>) {
    const listRef = useAnimatedRef<Animated.View>();
    const [folded, setFolded] = useState(false);
    const ids = items.map((item) => item.id);
    // The order the drop is compared against, read when the drop lands.
    const idsRef = useRef(ids);
    idsRef.current = ids;

    const state: DragState = {
        activeId: useSharedValue<string | null>(null),
        positions: useSharedValue<Positions>({}),
        activeTop: useSharedValue(0),
        fingerY: useSharedValue(0),
        viewportTop: useSharedValue(0),
        viewportHeight: useSharedValue(0),
        listTop: useSharedValue(0),
    };
    const lastSlot = useSharedValue(-1);

    // Every frame while a card is lifted: keep it under the finger, scroll
    // when the finger sits near an edge, and move the others out of its way.
    const frame = useFrameCallback(() => {
        const activeId = state.activeId.value;
        if (activeId === null) return;

        const finger = state.fingerY.value;
        const fromTop = finger - state.viewportTop.value;
        const fromBottom = state.viewportTop.value + state.viewportHeight.value - finger;
        let step = 0;
        if (fromTop < EDGE_ZONE) {
            step = -MAX_AUTO_SCROLL * (1 - Math.max(fromTop, 0) / EDGE_ZONE);
        } else if (fromBottom < EDGE_ZONE) {
            step = MAX_AUTO_SCROLL * (1 - Math.max(fromBottom, 0) / EDGE_ZONE);
        }
        if (step !== 0) {
            scrollTo(scrollRef, 0, Math.max(0, scrollY.value + step), false);
        }

        const count = Object.keys(state.positions.value).length;
        const maxTop = (count - 1) * COMPACT_ROW_HEIGHT;
        const top = clamp(
            finger - state.viewportTop.value + scrollY.value - state.listTop.value - COMPACT_ROW_HEIGHT / 2,
            0,
            maxTop
        );
        state.activeTop.value = top;

        const from = state.positions.value[activeId];
        const to = clamp(Math.round(top / COMPACT_ROW_HEIGHT), 0, count - 1);
        if (from !== undefined && to !== from) {
            state.positions.value = moveInPositions(state.positions.value, from, to);
            if (lastSlot.value !== to) {
                lastSlot.value = to;
                scheduleOnRN(stepHaptic);
            }
        }
    }, false);

    const handleLift = useCallback(() => {
        setFolded(true);
        frame.setActive(true);
        onDragStateChange?.(true);
    }, [frame, onDragStateChange]);

    const handleDrop = useCallback((orderedIds: string[]) => {
        frame.setActive(false);
        state.activeId.value = null;
        lastSlot.value = -1;
        setFolded(false);
        onDragStateChange?.(false);
        if (orderedIds.some((id, index) => id !== idsRef.current[index])) {
            onReorder(orderedIds);
        }
    }, [frame, lastSlot, onDragStateChange, onReorder, state.activeId]);

    return (
        <Animated.View
            ref={listRef}
            style={folded ? { height: items.length * COMPACT_ROW_HEIGHT } : undefined}
        >
            {items.map((item, index) => (
                <DraggableCard
                    key={item.id}
                    item={item}
                    index={index}
                    ids={ids}
                    enabled={enabled}
                    folded={folded}
                    state={state}
                    scrollRef={scrollRef}
                    scrollY={scrollY}
                    listRef={listRef}
                    renderItem={renderItem}
                    renderCompact={renderCompact}
                    onLift={handleLift}
                    onDrop={handleDrop}
                />
            ))}
        </Animated.View>
    );
}
