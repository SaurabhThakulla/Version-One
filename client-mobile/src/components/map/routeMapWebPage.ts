import {
    FINISH_MARKER_COLOR,
    PACE_RAMP,
    ROUTE_CASING_COLOR,
    ROUTE_CASING_WIDTH,
    ROUTE_COLOR,
    ROUTE_WIDTH,
    START_MARKER_COLOR,
    getMapStyle,
} from "./mapTheme";
import { GROUND } from "./routeMapStyle";

/**
 * The page RouteMapWeb loads.
 *
 * MapLibre GL JS drawing the same style object the native map draws, which is
 * the whole point of the exercise: Expo Go has no MapLibre native module, but it
 * does have a WebView, and the web renderer reads the identical style spec. So
 * the sandbox gets the real basemap -- teal ground, green parkland, tan trails,
 * pale roads -- instead of a recoloured photograph of a light one.
 *
 * Kept as a template string in its own module because it is a different
 * language: mixing 200 lines of browser JavaScript into a React component makes
 * both harder to read, and neither editor nor type-checker can help inside the
 * string either way.
 *
 * Everything the page needs is baked in at build time. It talks to React Native
 * through two channels and no others:
 *
 *   RN -> page   window.routeMap.<method>(...), via injectJavaScript
 *   page -> RN   window.ReactNativeWebView.postMessage(JSON string)
 */

/** How long the draw-on reveal takes. Matches the native map. */
const DRAW_DURATION_MS = 1500;

/** Zoom used when there is a position but no route to frame. */
const LOCATION_ZOOM = 15.5;

/**
 * MapLibre GL JS, pinned.
 *
 * From a CDN rather than bundled: this page only ever renders in Expo Go, where
 * the network is already required for tiles, and a megabyte of vendored
 * JavaScript in the repo would be carried by every real build that never runs
 * it. Pinned rather than floating so a published breaking change cannot alter
 * how the app draws without a commit saying so. The 5.x line and not 6.x: the
 * v6 package publishes no browser bundle at dist/maplibre-gl.js, so a script
 * tag pointed at it 404s and the map comes up blank.
 */
const MAPLIBRE_VERSION = "5.24.0";
const MAPLIBRE_JS = `https://unpkg.com/maplibre-gl@${MAPLIBRE_VERSION}/dist/maplibre-gl.js`;
const MAPLIBRE_CSS = `https://unpkg.com/maplibre-gl@${MAPLIBRE_VERSION}/dist/maplibre-gl.css`;

/** Breathing room around a fitted route, in pixels, on every side. */
const FIT_PADDING = 48;

export const ROUTE_MAP_WEB_PAGE = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover" />
<link rel="stylesheet" href="${MAPLIBRE_CSS}" />
<style>
  html, body, #map { margin: 0; padding: 0; height: 100%; width: 100%; }
  body { background: ${GROUND}; overflow: hidden; }
  /* The route and its chrome are drawn by MapLibre; the app draws the rest of
     the controls in React Native over the top, so the web attribution is the
     only piece of MapLibre's own UI kept. */
  .maplibregl-ctrl-attrib { font-size: 9px; }
  .marker { display: flex; align-items: center; justify-content: center; }
  .endpoint {
    width: 22px; height: 22px; border-radius: 11px;
    border: 2px solid #FFFFFF; box-sizing: border-box;
    color: #FFFFFF; font: 700 10px/1 system-ui, sans-serif;
  }
  .split {
    min-width: 20px; height: 20px; padding: 0 4px; border-radius: 10px;
    background: #FFFFFF; border: 2px solid ${ROUTE_COLOR}; box-sizing: border-box;
    color: #1A1A1A; font: 700 10px/1 system-ui, sans-serif;
  }
  .draw-head {
    width: 12px; height: 12px; border-radius: 6px;
    background: ${ROUTE_COLOR}; border: 2px solid #FFFFFF; box-sizing: border-box;
  }
  .puck-halo {
    width: 26px; height: 26px; border-radius: 13px;
    background: rgba(37, 99, 235, 0.22);
  }
  .puck {
    width: 14px; height: 14px; border-radius: 7px;
    background: #2563EB; border: 2.5px solid #FFFFFF; box-sizing: border-box;
  }
</style>
</head>
<body>
<div id="map"></div>
<script src="${MAPLIBRE_JS}"></script>
<script>
(function () {
    var DRAW_DURATION_MS = ${DRAW_DURATION_MS};
    var LOCATION_ZOOM = ${LOCATION_ZOOM};
    var FIT_PADDING = ${FIT_PADDING};
    var PACE_RAMP = ${JSON.stringify(PACE_RAMP)};

    function send(message) {
        if (window.ReactNativeWebView) {
            window.ReactNativeWebView.postMessage(JSON.stringify(message));
        }
    }

    // Anything thrown in here is invisible otherwise -- a WebView has no console
    // the app can see -- and a silently blank map is the worst possible failure
    // for a screen whose entire job is showing a map.
    window.onerror = function (message) {
        send({ type: "error", message: String(message) });
    };

    if (!window.maplibregl) {
        send({ type: "error", message: "maplibre-gl failed to load" });
        return;
    }

    var map = new maplibregl.Map({
        container: "map",
        style: ${JSON.stringify(getMapStyle())},
        center: [0, 0],
        zoom: 1,
        attributionControl: { compact: true },
        // Rotation and pitch are off for the same reason as the native map: a
        // route read against north is easier to match to the world.
        dragRotate: false,
        pitchWithRotate: false,
        touchZoomRotate: true,
        // The app's own recentre button replaces these, and its own gesture
        // rules decide when the map may move at all.
        keyboard: false,
    });
    map.touchZoomRotate.disableRotation();

    var state = {
        segments: [],
        paceStops: [],
        splitMarkers: [],
        currentPoint: null,
        startPoint: null,
        endPoint: null,
        drawProgress: 1,
        interactive: true,
    };
    var markers = { start: null, end: null, current: null, drawHead: null, splits: [] };
    var ready = false;

    /* -------------------- geometry -------------------- */

    function lineFeatures(segments) {
        var features = [];
        for (var i = 0; i < segments.length; i++) {
            if (segments[i].length > 1) {
                features.push({
                    type: "Feature",
                    properties: {},
                    geometry: { type: "LineString", coordinates: segments[i] },
                });
            }
        }
        return { type: "FeatureCollection", features: features };
    }

    /**
     * The first \`progress\` of the route by point count.
     *
     * Deliberately not by distance: the reveal only has to look like it is being
     * drawn, and counting points costs nothing on a route with thousands of them.
     */
    function prefix(segments, progress) {
        var total = 0;
        var i;
        for (i = 0; i < segments.length; i++) {
            total += segments[i].length;
        }

        var allowed = Math.max(2, Math.round(total * progress));
        var out = [];
        for (i = 0; i < segments.length && allowed > 0; i++) {
            var take = Math.min(segments[i].length, allowed);
            if (take > 1) {
                out.push(segments[i].slice(0, take));
            }
            allowed -= take;
        }
        return out;
    }

    function bounds(segments, extra) {
        var b = null;
        function extend(point) {
            if (!b) {
                b = new maplibregl.LngLatBounds(point, point);
            } else {
                b.extend(point);
            }
        }

        for (var i = 0; i < segments.length; i++) {
            for (var j = 0; j < segments[i].length; j++) {
                extend(segments[i][j]);
            }
        }
        if (extra) {
            extend(extra);
        }
        return b;
    }

    /* -------------------- markers -------------------- */

    function marker(html, point, anchor) {
        var element = document.createElement("div");
        element.className = "marker";
        element.innerHTML = html;
        return new maplibregl.Marker({ element: element, anchor: anchor || "center" })
            .setLngLat(point)
            .addTo(map);
    }

    function setMarker(key, html, point) {
        if (!point) {
            if (markers[key]) {
                markers[key].remove();
                markers[key] = null;
            }
            return;
        }

        if (markers[key]) {
            markers[key].setLngLat(point);
        } else {
            markers[key] = marker(html, point);
        }
    }

    function renderMarkers() {
        setMarker(
            "start",
            '<div class="endpoint" style="background:${START_MARKER_COLOR}">\\u25B6</div>',
            state.startPoint
        );
        setMarker(
            "end",
            '<div class="endpoint" style="background:${FINISH_MARKER_COLOR}">\\u2691</div>',
            state.endPoint
        );
        setMarker(
            "current",
            '<div class="puck-halo marker"><div class="puck"></div></div>',
            state.currentPoint
        );

        // Only while the reveal is running, and only at its leading end.
        var drawn = state.drawProgress < 1 ? prefix(state.segments, state.drawProgress) : [];
        var head = null;
        if (drawn.length) {
            var last = drawn[drawn.length - 1];
            head = last[last.length - 1];
        }
        setMarker("drawHead", '<div class="draw-head"></div>', head);

        // Split pins stay hidden until the reveal finishes, or they would stand
        // on a stretch of route that is not drawn yet.
        for (var i = 0; i < markers.splits.length; i++) {
            markers.splits[i].remove();
        }
        markers.splits = [];

        if (state.drawProgress >= 1) {
            for (var j = 0; j < state.splitMarkers.length; j++) {
                var split = state.splitMarkers[j];
                markers.splits.push(
                    marker(
                        '<div class="split">' + split.label + "</div>",
                        split.lngLat
                    )
                );
            }
        }
    }

    /* -------------------- layers -------------------- */

    function paceGradient(stops) {
        if (!stops || stops.length < 2) {
            return null;
        }

        var expression = ["interpolate", ["linear"], ["line-progress"]];
        for (var i = 0; i < stops.length; i++) {
            var index = Math.round(
                Math.max(0, Math.min(1, stops[i].intensity)) * (PACE_RAMP.length - 1)
            );
            expression.push(stops[i].offset, PACE_RAMP[index]);
        }
        return expression;
    }

    function addLayers() {
        map.addSource("activity-route", {
            type: "geojson",
            data: lineFeatures([]),
            // Required by line-gradient, and harmless without it.
            lineMetrics: true,
        });

        map.addLayer({
            id: "activity-route-casing",
            type: "line",
            source: "activity-route",
            layout: { "line-cap": "round", "line-join": "round" },
            paint: {
                "line-color": "${ROUTE_CASING_COLOR}",
                "line-width": ${ROUTE_CASING_WIDTH},
                "line-opacity": 0.9,
            },
        });

        map.addLayer({
            id: "activity-route-line",
            type: "line",
            source: "activity-route",
            layout: { "line-cap": "round", "line-join": "round" },
            paint: {
                "line-color": "${ROUTE_COLOR}",
                "line-width": ${ROUTE_WIDTH},
            },
        });
    }

    function renderRoute() {
        if (!ready) {
            return;
        }

        var drawn =
            state.drawProgress >= 1
                ? state.segments
                : prefix(state.segments, state.drawProgress);

        map.getSource("activity-route").setData(lineFeatures(drawn));

        var gradient = paceGradient(state.paceStops);
        if (gradient) {
            map.setPaintProperty("activity-route-line", "line-gradient", gradient);
        } else {
            map.setPaintProperty("activity-route-line", "line-gradient", null);
            map.setPaintProperty("activity-route-line", "line-color", "${ROUTE_COLOR}");
        }

        renderMarkers();
    }

    /* -------------------- draw-on animation -------------------- */

    var drawFrame = null;

    function runDraw() {
        if (drawFrame) {
            cancelAnimationFrame(drawFrame);
            drawFrame = null;
        }

        var startedAt = Date.now();
        state.drawProgress = 0;

        // Driven from elapsed time rather than a frame counter so the reveal
        // takes the same wall-clock time on a slow device as on a fast one.
        function step() {
            var elapsed = Date.now() - startedAt;
            state.drawProgress = Math.min(1, elapsed / DRAW_DURATION_MS);
            renderRoute();

            if (state.drawProgress < 1) {
                drawFrame = requestAnimationFrame(step);
            } else {
                drawFrame = null;
            }
        }

        drawFrame = requestAnimationFrame(step);
    }

    /* -------------------- the RN-facing API -------------------- */

    window.routeMap = {
        setState: function (next) {
            var wasEmpty = state.segments.length === 0;
            Object.keys(next).forEach(function (key) {
                state[key] = next[key];
            });

            if (typeof next.interactive === "boolean") {
                var toggle = next.interactive ? "enable" : "disable";
                map.dragPan[toggle]();
                map.touchZoomRotate[toggle]();
                map.doubleClickZoom[toggle]();
                map.scrollZoom[toggle]();
            }

            if (next.animateDraw && wasEmpty && state.segments.length) {
                runDraw();
            } else {
                renderRoute();
            }
        },

        fitRoute: function (box) {
            var target = box || bounds(state.segments, state.currentPoint);
            if (target) {
                map.fitBounds(target, { padding: FIT_PADDING, duration: 600 });
            }
        },

        follow: function (point) {
            map.easeTo({ center: point, duration: 400, easing: function (t) { return t; } });
        },

        flyTo: function (point) {
            map.flyTo({ center: point, zoom: LOCATION_ZOOM, duration: 600 });
        },
    };

    /* -------------------- lifecycle -------------------- */

    map.on("load", function () {
        addLayers();
        ready = true;
        renderRoute();
        send({ type: "ready" });
    });

    // Fires as the gesture begins, which is the point: waiting for moveend left
    // a window where a GPS fix landing mid-drag still counted as "not user
    // controlled" and flew the camera back under the user's thumb.
    map.on("movestart", function (event) {
        if (event.originalEvent) {
            send({ type: "userInteraction" });
        }
    });

    map.on("error", function (event) {
        send({ type: "error", message: String((event && event.error) || "map error") });
    });
})();
</script>
</body>
</html>`;
