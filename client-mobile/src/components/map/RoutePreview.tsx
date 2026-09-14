import React, { useMemo } from "react";
import { View } from "react-native";
import Svg, { Circle, Polyline } from "react-native-svg";

import type { GeoPoint } from "../../services/activity/activityMath";
import { project } from "./mapProjection";

export type RoutePreviewProps = {
    segments: GeoPoint[][];
    width: number;
    height: number;
    strokeColor: string;
    /** Drawn under the route so it stays legible on any background. */
    casingColor?: string;
    strokeWidth?: number;
    padding?: number;
    showEndpoints?: boolean;
    startColor?: string;
    endColor?: string;
};

/**
 * A route drawn to fit a box, with no base map.
 *
 * Used wherever a full map would be too heavy or too slow: history cards, share
 * cards, and the completion screen's hero. Because it only ever draws the
 * recorded points, an empty route renders as nothing rather than as a
 * placeholder squiggle standing in for a run that was never recorded.
 */
export default function RoutePreview({
    segments,
    width,
    height,
    strokeColor,
    casingColor,
    strokeWidth = 3,
    padding = 10,
    showEndpoints = false,
    startColor,
    endColor,
}: RoutePreviewProps) {
    const projected = useMemo(() => {
        const usable = segments.filter((segment) => segment.length > 0);
        const points = usable.flat();

        if (points.length < 2) {
            return null;
        }

        // Any zoom works: the result is scaled to the box afterwards, so this
        // only needs to be a consistent, distortion-correct projection.
        const worldSegments = usable.map((segment) =>
            segment.map((point) => project(point, 14))
        );
        const worldPoints = worldSegments.flat();

        const minX = Math.min(...worldPoints.map((point) => point.x));
        const maxX = Math.max(...worldPoints.map((point) => point.x));
        const minY = Math.min(...worldPoints.map((point) => point.y));
        const maxY = Math.max(...worldPoints.map((point) => point.y));

        const extentX = Math.max(maxX - minX, 1e-6);
        const extentY = Math.max(maxY - minY, 1e-6);
        // One scale for both axes, so a north-south route is not stretched into
        // looking like a loop.
        const scale = Math.min(
            (width - padding * 2) / extentX,
            (height - padding * 2) / extentY
        );

        const offsetX = (width - extentX * scale) / 2;
        const offsetY = (height - extentY * scale) / 2;

        const toBox = (point: { x: number; y: number }) => ({
            x: (point.x - minX) * scale + offsetX,
            y: (point.y - minY) * scale + offsetY,
        });

        const boxSegments = worldSegments
            .filter((segment) => segment.length > 1)
            .map((segment) =>
                segment
                    .map((point) => {
                        const boxed = toBox(point);
                        return `${boxed.x.toFixed(1)},${boxed.y.toFixed(1)}`;
                    })
                    .join(" ")
            );

        const first = worldPoints[0]!;
        const last = worldPoints[worldPoints.length - 1]!;

        return {
            boxSegments,
            start: toBox(first),
            end: toBox(last),
        };
    }, [height, padding, segments, width]);

    if (!projected) {
        return <View style={{ width, height }} />;
    }

    return (
        <Svg width={width} height={height}>
            {projected.boxSegments.map((segment, index) => (
                <React.Fragment key={`preview-segment-${index}`}>
                    {casingColor ? (
                        <Polyline
                            points={segment}
                            fill="none"
                            stroke={casingColor}
                            strokeWidth={strokeWidth + 2.5}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            opacity={0.5}
                        />
                    ) : null}
                    <Polyline
                        points={segment}
                        fill="none"
                        stroke={strokeColor}
                        strokeWidth={strokeWidth}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    />
                </React.Fragment>
            ))}

            {showEndpoints ? (
                <>
                    <Circle
                        cx={projected.start.x}
                        cy={projected.start.y}
                        r={strokeWidth + 1}
                        fill={startColor ?? strokeColor}
                    />
                    <Circle
                        cx={projected.end.x}
                        cy={projected.end.y}
                        r={strokeWidth + 1}
                        fill={endColor ?? strokeColor}
                    />
                </>
            ) : null}
        </Svg>
    );
}
