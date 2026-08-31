import { useEffect, useRef, useState } from "react";
import { Animated, Easing, Text, type TextStyle, type StyleProp } from "react-native";

export type CountUpValueProps = {
    value: number;
    /** Formats the animating number. Defaults to a rounded integer. */
    format?: (value: number) => string;
    durationMs?: number;
    delayMs?: number;
    style?: StyleProp<TextStyle>;
    /** Skips the animation, e.g. when the user prefers reduced motion. */
    disabled?: boolean;
};

/**
 * A number that counts up to its value once, on mount.
 *
 * Driven by `Animated` with a listener rather than by a per-frame React state
 * update from a timer: the listener runs on the animation's own schedule, so
 * several of these on one screen do not each schedule their own interval.
 *
 * `useNativeDriver` is deliberately off -- the value being animated is text
 * content, not a transform, so it has to come back to JS to be rendered.
 */
export default function CountUpValue({
    value,
    format = (current) => String(Math.round(current)),
    durationMs = 900,
    delayMs = 0,
    style,
    disabled = false,
}: CountUpValueProps) {
    const progress = useRef(new Animated.Value(0)).current;
    const [displayValue, setDisplayValue] = useState(() =>
        format(disabled ? value : 0)
    );

    useEffect(() => {
        if (disabled) {
            setDisplayValue(format(value));
            return;
        }

        progress.setValue(0);
        const listenerId = progress.addListener(({ value: fraction }) => {
            setDisplayValue(format(value * fraction));
        });

        const animation = Animated.timing(progress, {
            toValue: 1,
            duration: durationMs,
            delay: delayMs,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: false,
        });

        animation.start(({ finished }) => {
            // Landing exactly on the real value matters: an eased animation can
            // stop a hair short, and a run that was 5.00 km should not settle
            // on 4.99.
            if (finished) {
                setDisplayValue(format(value));
            }
        });

        return () => {
            animation.stop();
            progress.removeListener(listenerId);
        };
        // `format` is intentionally not a dependency: callers pass an inline
        // function, and depending on it would restart the count on every render.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [delayMs, disabled, durationMs, progress, value]);

    return <Text style={style}>{displayValue}</Text>;
}
