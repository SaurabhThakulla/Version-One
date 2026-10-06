import React, { useEffect, useRef, type ReactNode } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";

import type { TutorialTargetId } from "./tutorials";

/** Live views for each target, read by TutorialLayer when it measures. */
export const tutorialTargetRegistry = new Map<TutorialTargetId, View>();

type TutorialTargetProps = {
    id: TutorialTargetId;
    children: ReactNode;
    style?: StyleProp<ViewStyle>;
    /** Renders the children bare, for lists where only one item is the target. */
    disabled?: boolean;
};

/**
 * Marks a real control as something a tutorial can point at. Renders a plain
 * View around it, so layout is unchanged as long as the child fills it.
 */
export default function TutorialTarget({ id, children, style, disabled }: TutorialTargetProps) {
    const ref = useRef<View>(null);

    useEffect(() => {
        if (disabled) return;
        const node = ref.current;
        if (node) {
            tutorialTargetRegistry.set(id, node);
        }
        return () => {
            if (tutorialTargetRegistry.get(id) === node) {
                tutorialTargetRegistry.delete(id);
            }
        };
    }, [id, disabled]);

    if (disabled) {
        return <>{children}</>;
    }

    return (
        // collapsable={false}: Android drops layout-only views, and a dropped
        // view cannot be measured.
        <View ref={ref} collapsable={false} style={style}>
            {children}
        </View>
    );
}
