import React, { forwardRef, useMemo } from "react";
import Svg, {
    Circle,
    Defs,
    G,
    Line,
    LinearGradient,
    Polygon,
    Polyline,
    Rect,
    Stop,
    Text as SvgText,
} from "react-native-svg";

import { project } from "../map/mapProjection";
import { getColors } from "../../styling/theme";
import type { GeoPoint } from "../../services/activity/activityMath";
import type { ShareField, ShareRadar, ShareTemplate } from "./shareTypes";
import {
    NUTRITION_GOAL_RING_RATIO,
    RADAR_RING_RATIOS,
    WORKOUT_TARGET_RING_RATIO,
    clampPercent,
    getChartLabelPlacement,
    getChartLabelText,
    getChartPoint,
    getNutritionBalanceScore,
    getNutritionVisualRatio,
    getWorkoutMetricTarget,
    getWorkoutRadarVisualRatio,
    isOverNutritionLimit,
} from "../../screens/HomeScreen/profileRadarGeometry";

/**
 * The share card, drawn entirely in SVG.
 *
 * SVG rather than a captured view because `Svg.toDataURL` can rasterise it at
 * any resolution, so the same component renders both the small on-screen
 * preview and the 1080px PNG that gets shared -- there is no second layout to
 * keep in sync, and no chance of shipping a preview that looks different from
 * the export.
 */

export const CARD_SIZE = 1080;

export type ShareCardProps = {
    template: ShareTemplate;
    title: string;
    subtitle: string;
    fields: ShareField[];
    routeSegments?: GeoPoint[][];
    /**
     * How much of the route to draw, 0 to 1.
     *
     * Exists so the GIF export can render the same card at a series of progress
     * values and get an animation out of it. Ordinary rendering leaves it at 1
     * and pays nothing for the feature being there.
     */
    routeProgress?: number;
    radar?: ShareRadar | null;
    recordLine?: string | null;
    streakLine?: string | null;
    handle?: string | null;
    /** Rendered size. The card always draws in a 1080 viewBox. */
    size: number;
};

const FONT_BOLD = "DMSans_700Bold";
const FONT_SEMI = "DMSans_600SemiBold";
const FONT_REGULAR = "DMSans_400Regular";

type Palette = {
    background: string;
    surface: string;
    border: string;
    text: string;
    muted: string;
    accent: string;
    accentSoft: string;
    danger: string;
};

function getPalette(light: boolean): Palette {
    // Locked to fixed values rather than the live theme: a shared card is seen
    // by people who are not using the app, and it should look the same whether
    // the sender happened to be in dark or light mode.
    const dark = getColors("dark");

    if (light) {
        return {
            background: "#F5F7FB",
            surface: "#FFFFFF",
            border: "#DCE3EC",
            text: "#0B1220",
            muted: "#5B6472",
            accent: "#1D4ED8",
            accentSoft: "rgba(29, 78, 216, 0.10)",
            danger: "#DC2626",
        };
    }

    return {
        background: "#08090B",
        surface: "#121418",
        border: "#24262B",
        text: "#FFFFFF",
        muted: "#9CA3AF",
        accent: dark.accentSecondary,
        accentSoft: "rgba(59, 130, 246, 0.16)",
        danger: "#F87171",
    };
}

/** Fits a route into a box, matching RoutePreview's projection exactly. */
function projectRoute(
    segments: GeoPoint[][],
    box: { x: number; y: number; width: number; height: number },
    padding: number
): string[] {
    const usable = segments.filter((segment) => segment.length > 1);
    if (usable.length === 0) {
        return [];
    }

    const world = usable.map((segment) =>
        segment.map((point) => project(point, 14))
    );
    const flat = world.flat();
    const minX = Math.min(...flat.map((point) => point.x));
    const maxX = Math.max(...flat.map((point) => point.x));
    const minY = Math.min(...flat.map((point) => point.y));
    const maxY = Math.max(...flat.map((point) => point.y));

    const extentX = Math.max(maxX - minX, 1e-6);
    const extentY = Math.max(maxY - minY, 1e-6);
    const scale = Math.min(
        (box.width - padding * 2) / extentX,
        (box.height - padding * 2) / extentY
    );
    const offsetX = box.x + (box.width - extentX * scale) / 2;
    const offsetY = box.y + (box.height - extentY * scale) / 2;

    return world.map((segment) =>
        segment
            .map((point) => {
                const x = (point.x - minX) * scale + offsetX;
                const y = (point.y - minY) * scale + offsetY;
                return `${x.toFixed(1)},${y.toFixed(1)}`;
            })
            .join(" ")
    );
}

/**
 * The first `progress` of a projected route, by point count.
 *
 * Counting points rather than distance, which is what the map's draw-on reveal
 * does too: the animation only has to look like a line being drawn, and a route
 * is already sampled densely enough that the two are indistinguishable.
 *
 * The whole route is projected first and only then trimmed, so the framing does
 * not creep as the line grows -- trimming before projecting would refit the
 * visible part to the box on every frame and slide the finished route around
 * underneath it.
 */
function trimRoute(segments: string[], progress: number): string[] {
    if (progress >= 1) {
        return segments;
    }

    const parsed = segments.map((segment) => segment.split(" "));
    const total = parsed.reduce((sum, segment) => sum + segment.length, 0);
    let allowed = Math.max(2, Math.round(total * Math.max(0, progress)));
    const trimmed: string[] = [];

    for (const segment of parsed) {
        if (allowed <= 0) {
            break;
        }

        const take = Math.min(segment.length, allowed);
        if (take > 1) {
            trimmed.push(segment.slice(0, take).join(" "));
        }
        allowed -= take;
    }

    return trimmed;
}

const ShareCard = forwardRef<Svg, ShareCardProps>(function ShareCard(
    {
        template,
        title,
        subtitle,
        fields,
        routeSegments = [],
        routeProgress = 1,
        radar = null,
        recordLine,
        streakLine,
        handle,
        size,
    },
    ref
) {
    const palette = useMemo(
        () => getPalette(Boolean(template.light)),
        [template.light]
    );

    const routePoints = useMemo(() => {
        if (template.layout !== "route") {
            return [];
        }

        // Without the card there is no title block or stat row to clear, so
        // the route takes everything below the stats.
        const box = template.transparent
            ? { x: 80, y: 300, width: CARD_SIZE - 160, height: 720 }
            : { x: 80, y: 240, width: CARD_SIZE - 160, height: 420 };
        const projected = projectRoute(routeSegments, box, 40);

        return trimRoute(projected, routeProgress);
    }, [routeProgress, routeSegments, template.layout, template.transparent]);

    // A transparent template exports the drawing and nothing else: no card, no
    // wordmark, no footer. Painting any of that would defeat the point, since
    // the user is dropping this onto a photo or a story background of their own.
    const chrome = !template.transparent;

    const headline = fields.find((field) => field.emphasis) ?? fields[0] ?? null;
    const supporting = fields.filter((field) => field !== headline);

    return (
        <Svg
            ref={ref}
            width={size}
            height={size}
            viewBox={`0 0 ${CARD_SIZE} ${CARD_SIZE}`}
        >
            <Defs>
                <LinearGradient id="cardGlow" x1="0" y1="0" x2="1" y2="1">
                    <Stop offset="0" stopColor={palette.accent} stopOpacity="0.22" />
                    <Stop offset="0.55" stopColor={palette.accent} stopOpacity="0.04" />
                    <Stop offset="1" stopColor={palette.accent} stopOpacity="0" />
                </LinearGradient>
            </Defs>

            {chrome ? (
                <>
                    <Rect
                        x={0}
                        y={0}
                        width={CARD_SIZE}
                        height={CARD_SIZE}
                        fill={palette.background}
                    />
                    {template.noGlow ? null : (
                        <Rect
                            x={0}
                            y={0}
                            width={CARD_SIZE}
                            height={CARD_SIZE}
                            fill="url(#cardGlow)"
                        />
                    )}
                </>
            ) : null}

            {chrome ? (
                <>
                    {/* Header: wordmark and template kicker. */}
                    <SvgText
                        x={80}
                        y={116}
                        fill={palette.text}
                        fontSize={40}
                        fontFamily={FONT_BOLD}
                        letterSpacing={6}
                    >
                        AURAX
                    </SvgText>
                    <SvgText
                        x={CARD_SIZE - 80}
                        y={116}
                        fill={palette.accent}
                        fontSize={26}
                        fontFamily={FONT_SEMI}
                        letterSpacing={4}
                        textAnchor="end"
                    >
                        {template.kicker}
                    </SvgText>
                    <Line
                        x1={80}
                        y1={150}
                        x2={CARD_SIZE - 80}
                        y2={150}
                        stroke={palette.border}
                        strokeWidth={2}
                    />

                    <SvgText
                        x={80}
                        y={218}
                        fill={palette.text}
                        fontSize={54}
                        fontFamily={FONT_BOLD}
                    >
                        {truncate(title, 26)}
                    </SvgText>
                    <SvgText
                        x={80}
                        y={266}
                        fill={palette.muted}
                        fontSize={28}
                        fontFamily={FONT_REGULAR}
                    >
                        {truncate(subtitle, 44)}
                    </SvgText>
                </>
            ) : null}

            {template.layout === "bold" ? (
                <BoldLayout
                    palette={palette}
                    headline={headline}
                    supporting={supporting}
                />
            ) : null}

            {template.layout === "minimal" ? (
                <MinimalLayout palette={palette} fields={fields} />
            ) : null}

            {template.layout === "grid" ? (
                <GridLayout palette={palette} fields={fields} />
            ) : null}

            {template.layout === "record" ? (
                <RecordLayout
                    palette={palette}
                    recordLine={recordLine ?? null}
                    fields={fields}
                />
            ) : null}

            {template.layout === "streak" ? (
                <StreakLayout
                    palette={palette}
                    streakLine={streakLine ?? null}
                    fields={fields}
                />
            ) : null}

            {template.layout === "route" ? (
                <RouteLayout
                    palette={palette}
                    routePoints={routePoints}
                    fields={fields}
                    chrome={chrome}
                />
            ) : null}

            {template.layout === "radar" ? (
                <RadarLayout palette={palette} radar={radar} chrome={chrome} />
            ) : null}

            {chrome ? (
                <>
                    <Line
                        x1={80}
                        y1={CARD_SIZE - 130}
                        x2={CARD_SIZE - 80}
                        y2={CARD_SIZE - 130}
                        stroke={palette.border}
                        strokeWidth={2}
                    />
                    <SvgText
                        x={80}
                        y={CARD_SIZE - 76}
                        fill={palette.muted}
                        fontSize={26}
                        fontFamily={FONT_REGULAR}
                    >
                        aurax.fit
                    </SvgText>
                    {handle ? (
                        <SvgText
                            x={CARD_SIZE - 80}
                            y={CARD_SIZE - 76}
                            fill={palette.muted}
                            fontSize={26}
                            fontFamily={FONT_REGULAR}
                            textAnchor="end"
                        >
                            @{truncate(handle, 20)}
                        </SvgText>
                    ) : null}
                </>
            ) : null}
        </Svg>
    );
});

export default ShareCard;

function truncate(value: string, max: number) {
    const trimmed = value.trim();
    return trimmed.length > max ? `${trimmed.slice(0, max - 1)}…` : trimmed;
}

function BoldLayout({
    palette,
    headline,
    supporting,
}: {
    palette: Palette;
    headline: ShareField | null;
    supporting: ShareField[];
}) {
    const visible = supporting.slice(0, 3);
    const columnWidth = (CARD_SIZE - 160) / Math.max(1, visible.length);

    return (
        <G>
            {headline ? (
                <>
                    <SvgText
                        x={80}
                        y={560}
                        fill={palette.text}
                        fontSize={196}
                        fontFamily={FONT_BOLD}
                    >
                        {headline.value}
                    </SvgText>
                    <SvgText
                        x={80}
                        y={630}
                        fill={palette.accent}
                        fontSize={38}
                        fontFamily={FONT_SEMI}
                        letterSpacing={4}
                    >
                        {`${headline.label.toUpperCase()}${headline.unit ? ` · ${headline.unit.toUpperCase()}` : ""}`}
                    </SvgText>
                </>
            ) : null}

            {visible.map((field, index) => (
                <G key={field.id}>
                    <SvgText
                        x={80 + columnWidth * index}
                        y={800}
                        fill={palette.text}
                        fontSize={64}
                        fontFamily={FONT_BOLD}
                    >
                        {field.value}
                    </SvgText>
                    <SvgText
                        x={80 + columnWidth * index}
                        y={846}
                        fill={palette.muted}
                        fontSize={24}
                        fontFamily={FONT_SEMI}
                        letterSpacing={2}
                    >
                        {field.label.toUpperCase()}
                    </SvgText>
                </G>
            ))}
        </G>
    );
}

function MinimalLayout({
    palette,
    fields,
}: {
    palette: Palette;
    fields: ShareField[];
}) {
    const visible = fields.slice(0, 4);

    return (
        <G>
            {visible.map((field, index) => (
                <G key={field.id}>
                    <SvgText
                        x={80}
                        y={420 + index * 108}
                        fill={palette.muted}
                        fontSize={28}
                        fontFamily={FONT_REGULAR}
                    >
                        {field.label}
                    </SvgText>
                    <SvgText
                        x={CARD_SIZE - 80}
                        y={420 + index * 108}
                        fill={palette.text}
                        fontSize={52}
                        fontFamily={FONT_BOLD}
                        textAnchor="end"
                    >
                        {field.unit ? `${field.value} ${field.unit}` : field.value}
                    </SvgText>
                    <Line
                        x1={80}
                        y1={452 + index * 108}
                        x2={CARD_SIZE - 80}
                        y2={452 + index * 108}
                        stroke={palette.border}
                        strokeWidth={2}
                    />
                </G>
            ))}
        </G>
    );
}

function GridLayout({
    palette,
    fields,
}: {
    palette: Palette;
    fields: ShareField[];
}) {
    const visible = fields.slice(0, 6);
    const columns = 2;
    const tileWidth = (CARD_SIZE - 160 - 32) / columns;
    const tileHeight = 176;

    return (
        <G>
            {visible.map((field, index) => {
                const column = index % columns;
                const row = Math.floor(index / columns);
                const x = 80 + column * (tileWidth + 32);
                const y = 340 + row * (tileHeight + 28);

                return (
                    <G key={field.id}>
                        <Rect
                            x={x}
                            y={y}
                            width={tileWidth}
                            height={tileHeight}
                            rx={28}
                            fill={palette.surface}
                            stroke={palette.border}
                            strokeWidth={2}
                        />
                        <SvgText
                            x={x + 32}
                            y={y + 74}
                            fill={palette.muted}
                            fontSize={24}
                            fontFamily={FONT_SEMI}
                            letterSpacing={2}
                        >
                            {field.label.toUpperCase()}
                        </SvgText>
                        <SvgText
                            x={x + 32}
                            y={y + 138}
                            fill={palette.text}
                            fontSize={56}
                            fontFamily={FONT_BOLD}
                        >
                            {field.value}
                        </SvgText>
                        {field.unit ? (
                            <SvgText
                                x={x + tileWidth - 32}
                                y={y + 138}
                                fill={palette.accent}
                                fontSize={28}
                                fontFamily={FONT_SEMI}
                                textAnchor="end"
                            >
                                {field.unit}
                            </SvgText>
                        ) : null}
                    </G>
                );
            })}
        </G>
    );
}

function RecordLayout({
    palette,
    recordLine,
    fields,
}: {
    palette: Palette;
    recordLine: string | null;
    fields: ShareField[];
}) {
    const visible = fields.slice(0, 3);
    const columnWidth = (CARD_SIZE - 160) / Math.max(1, visible.length);

    return (
        <G>
            <Rect
                x={80}
                y={340}
                width={CARD_SIZE - 160}
                height={300}
                rx={36}
                fill={palette.accentSoft}
                stroke={palette.accent}
                strokeWidth={3}
            />
            <SvgText
                x={CARD_SIZE / 2}
                y={442}
                fill={palette.accent}
                fontSize={38}
                fontFamily={FONT_BOLD}
                letterSpacing={8}
                textAnchor="middle"
            >
                NEW PR
            </SvgText>
            <SvgText
                x={CARD_SIZE / 2}
                y={540}
                fill={palette.text}
                fontSize={64}
                fontFamily={FONT_BOLD}
                textAnchor="middle"
            >
                {truncate(recordLine ?? "Personal record", 24)}
            </SvgText>
            <SvgText
                x={CARD_SIZE / 2}
                y={596}
                fill={palette.muted}
                fontSize={28}
                fontFamily={FONT_REGULAR}
                textAnchor="middle"
            >
                Heaviest set recorded on Aurax
            </SvgText>

            {visible.map((field, index) => (
                <G key={field.id}>
                    <SvgText
                        x={80 + columnWidth * index}
                        y={790}
                        fill={palette.text}
                        fontSize={60}
                        fontFamily={FONT_BOLD}
                    >
                        {field.value}
                    </SvgText>
                    <SvgText
                        x={80 + columnWidth * index}
                        y={838}
                        fill={palette.muted}
                        fontSize={24}
                        fontFamily={FONT_SEMI}
                        letterSpacing={2}
                    >
                        {field.label.toUpperCase()}
                    </SvgText>
                </G>
            ))}
        </G>
    );
}

function StreakLayout({
    palette,
    streakLine,
    fields,
}: {
    palette: Palette;
    streakLine: string | null;
    fields: ShareField[];
}) {
    const visible = fields.slice(0, 3);
    const columnWidth = (CARD_SIZE - 160) / Math.max(1, visible.length);
    // Seven dots for the training week. Filled from the left by the streak
    // length, capped at the week, so the row never claims more than it knows.
    const streakDays = Number.parseInt(streakLine ?? "0", 10);
    const filled = Number.isFinite(streakDays)
        ? Math.max(0, Math.min(7, streakDays))
        : 0;

    return (
        <G>
            <SvgText
                x={80}
                y={520}
                fill={palette.text}
                fontSize={190}
                fontFamily={FONT_BOLD}
            >
                {Number.isFinite(streakDays) ? String(streakDays) : "—"}
            </SvgText>
            <SvgText
                x={80}
                y={588}
                fill={palette.accent}
                fontSize={38}
                fontFamily={FONT_SEMI}
                letterSpacing={5}
            >
                DAY STREAK
            </SvgText>

            {Array.from({ length: 7 }).map((_, index) => (
                <Circle
                    key={`streak-dot-${index}`}
                    cx={104 + index * 68}
                    cy={676}
                    r={22}
                    fill={index < filled ? palette.accent : "transparent"}
                    stroke={palette.border}
                    strokeWidth={3}
                />
            ))}

            {visible.map((field, index) => (
                <G key={field.id}>
                    <SvgText
                        x={80 + columnWidth * index}
                        y={820}
                        fill={palette.text}
                        fontSize={58}
                        fontFamily={FONT_BOLD}
                    >
                        {field.value}
                    </SvgText>
                    <SvgText
                        x={80 + columnWidth * index}
                        y={866}
                        fill={palette.muted}
                        fontSize={24}
                        fontFamily={FONT_SEMI}
                        letterSpacing={2}
                    >
                        {field.label.toUpperCase()}
                    </SvgText>
                </G>
            ))}
        </G>
    );
}

function RouteLayout({
    palette,
    routePoints,
    fields,
    chrome,
}: {
    palette: Palette;
    routePoints: string[];
    fields: ShareField[];
    chrome: boolean;
}) {
    if (!chrome) {
        return <RouteStickerLayout palette={palette} routePoints={routePoints} fields={fields} />;
    }

    const visible = fields.slice(0, 4);
    const columnWidth = (CARD_SIZE - 160) / Math.max(1, visible.length);

    return (
        <G>
            <Rect
                x={80}
                y={310}
                width={CARD_SIZE - 160}
                height={420}
                rx={36}
                fill={palette.surface}
                stroke={palette.border}
                strokeWidth={2}
            />

            {routePoints.length > 0 ? (
                routePoints.map((segment, index) => (
                    <Polyline
                        key={`route-${index}`}
                        points={segment}
                        fill="none"
                        stroke={palette.accent}
                        strokeWidth={10}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    />
                ))
            ) : (
                // No recorded route means no drawing. A decorative squiggle here
                // would be a picture of a run that never happened.
                <SvgText
                    x={CARD_SIZE / 2}
                    y={530}
                    fill={palette.muted}
                    fontSize={30}
                    fontFamily={FONT_REGULAR}
                    textAnchor="middle"
                >
                    No route recorded
                </SvgText>
            )}

            {visible.map((field, index) => (
                <G key={field.id}>
                    <SvgText
                        x={80 + columnWidth * index}
                        y={840}
                        fill={palette.text}
                        fontSize={56}
                        fontFamily={FONT_BOLD}
                    >
                        {field.value}
                    </SvgText>
                    <SvgText
                        x={80 + columnWidth * index}
                        y={886}
                        fill={palette.muted}
                        fontSize={24}
                        fontFamily={FONT_SEMI}
                        letterSpacing={2}
                    >
                        {field.label.toUpperCase()}
                    </SvgText>
                </G>
            ))}
        </G>
    );
}

/**
 * The route as a sticker: stats across the top, the line below, and nothing
 * else. Exported on a transparent background so it can be laid over a photo.
 */
function RouteStickerLayout({
    palette,
    routePoints,
    fields,
}: {
    palette: Palette;
    routePoints: string[];
    fields: ShareField[];
}) {
    const visible = fields.slice(0, 3);
    const columnWidth = (CARD_SIZE - 160) / Math.max(1, visible.length);

    return (
        <G>
            {visible.map((field, index) => {
                const x = 80 + columnWidth * index + columnWidth / 2;

                return (
                    <G key={field.id}>
                        <SvgText
                            x={x}
                            y={110}
                            fill={palette.muted}
                            fontSize={26}
                            fontFamily={FONT_SEMI}
                            letterSpacing={2}
                            textAnchor="middle"
                        >
                            {field.label.toUpperCase()}
                        </SvgText>
                        <SvgText
                            x={x}
                            y={186}
                            fill={palette.text}
                            fontSize={64}
                            fontFamily={FONT_BOLD}
                            textAnchor="middle"
                        >
                            {field.unit ? `${field.value} ${field.unit}` : field.value}
                        </SvgText>
                    </G>
                );
            })}

            {routePoints.length > 0 ? (
                routePoints.map((segment, index) => (
                    <Polyline
                        key={`route-${index}`}
                        points={segment}
                        fill="none"
                        stroke={palette.accent}
                        strokeWidth={12}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    />
                ))
            ) : (
                <SvgText
                    x={CARD_SIZE / 2}
                    y={660}
                    fill={palette.muted}
                    fontSize={30}
                    fontFamily={FONT_REGULAR}
                    textAnchor="middle"
                >
                    No route recorded
                </SvgText>
            )}
        </G>
    );
}

/**
 * The detail web graph, drawn the way the profile screen draws it.
 *
 * Scoring and geometry come from profileRadarGeometry rather than being
 * reimplemented here, so the shared web and the one the user was looking at
 * when they tapped share cannot drift apart. Over-target axes keep their red:
 * reading overshoot off the web is the whole point of the graph, and the web is
 * the one place that signal was asked to stay.
 */
function RadarLayout({
    palette,
    radar,
    chrome,
}: {
    palette: Palette;
    radar: ShareRadar | null;
    chrome: boolean;
}) {
    // Three axes is the least that reads as a web rather than a triangle of
    // lines, and a graph nobody can interpret is not worth exporting.
    if (!radar || radar.metrics.length < 3) {
        return null;
    }

    const metrics = radar.metrics;
    const total = metrics.length;
    const center = CARD_SIZE / 2;
    // Room for the labels, which sit outside the outermost ring. With the card
    // chrome present the web also drops clear of the title block.
    const radius = chrome ? 286 : 348;
    const labelRadius = radius + 54;
    const offsetY = chrome ? 96 : 0;
    const isWorkout = radar.visualization === "workout-radar";
    const goalRingRatio = isWorkout
        ? WORKOUT_TARGET_RING_RATIO
        : NUTRITION_GOAL_RING_RATIO;
    // An all-zero web is drawn as an empty grid rather than a dot at the
    // centre, which reads as a broken chart rather than an empty week.
    const hasData = metrics.some((metric) => clampPercent(metric.value) > 0);
    const highestValue = Math.max(
        ...metrics.map((metric) => clampPercent(metric.value)),
        0
    );

    const points = metrics.map((metric, index) => {
        if (isWorkout) {
            const value = clampPercent(metric.value);
            const target = getWorkoutMetricTarget(metric);
            const ratio = hasData
                ? getWorkoutRadarVisualRatio(value, target, highestValue)
                : 0;

            return {
                ...getChartPoint(index, total, radius * ratio, center),
                isOver: target !== null && value > target,
            };
        }

        const score = hasData ? getNutritionBalanceScore(metric) : 0;

        return {
            ...getChartPoint(index, total, radius * getNutritionVisualRatio(score), center),
            isOver: isOverNutritionLimit(metric),
        };
    });

    const toPolygon = (list: { x: number; y: number }[]) =>
        list.map((point) => `${point.x},${point.y}`).join(" ");

    const ringPoints = (ratio: number) =>
        toPolygon(
            metrics.map((_, index) =>
                getChartPoint(index, total, radius * ratio, center)
            )
        );

    return (
        <G transform={`translate(0, ${offsetY})`}>
            {RADAR_RING_RATIOS.map((ratio) => (
                <Polygon
                    key={`ring-${ratio}`}
                    points={ringPoints(ratio)}
                    fill="none"
                    stroke={palette.border}
                    strokeWidth={2}
                />
            ))}

            {metrics.map((_, index) => {
                const edge = getChartPoint(index, total, radius, center);
                return (
                    <Line
                        key={`axis-${index}`}
                        x1={center}
                        y1={center}
                        x2={edge.x}
                        y2={edge.y}
                        stroke={palette.border}
                        strokeWidth={2}
                    />
                );
            })}

            {/* The goal ring, dashed so it reads as a target rather than data. */}
            <Polygon
                points={ringPoints(goalRingRatio)}
                fill="none"
                stroke={palette.accent}
                strokeWidth={3}
                strokeDasharray="14 12"
                strokeOpacity={0.75}
            />

            {hasData ? (
                <Polygon
                    points={toPolygon(points)}
                    fill={palette.accent}
                    fillOpacity={0.28}
                    stroke={palette.accent}
                    strokeWidth={5}
                    strokeLinejoin="round"
                />
            ) : null}

            {hasData
                ? points.map((point, index) => (
                    <Circle
                        key={`point-${index}`}
                        cx={point.x}
                        cy={point.y}
                        r={point.isOver ? 12 : 9}
                        fill={point.isOver ? palette.danger : palette.accent}
                    />
                ))
                : null}

            {metrics.map((metric, index) => {
                const text = getChartLabelText(metric.label);
                const label = getChartLabelPlacement(
                    index,
                    total,
                    labelRadius,
                    center,
                    CARD_SIZE,
                    text,
                    30
                );

                return (
                    <SvgText
                        key={`label-${index}`}
                        x={label.x}
                        y={label.y}
                        fill={points[index]?.isOver ? palette.danger : palette.text}
                        fontSize={30}
                        fontFamily={points[index]?.isOver ? FONT_BOLD : FONT_SEMI}
                        textAnchor={label.textAnchor}
                    >
                        {text}
                    </SvgText>
                );
            })}
        </G>
    );
}
