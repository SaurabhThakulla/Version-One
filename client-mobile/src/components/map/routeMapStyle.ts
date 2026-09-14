import type {
    FilterSpecification,
    StyleSpecification,
} from "@maplibre/maplibre-react-native";

/**
 * The basemap: dark teal ground, pale roads, green parkland, tan trails.
 *
 * Hand-written rather than pointed at a hosted style because nothing free looks
 * like this. The reference is Strava's dark map, and the thing that makes it
 * work is that it is dark without being monochrome: parkland, water and trails
 * each keep a hue, so a route through a city reads as a route through somewhere
 * rather than a line on a grid. A flat black basemap loses all of that.
 *
 * The tiles are OpenFreeMap's, which is the part that has to stay: it serves
 * OpenStreetMap data, and OSM is the only road network reliably correct outside
 * the major western markets. Only the painting is ours.
 *
 * Layer order is paint order, bottom first.
 */

const OPENFREEMAP_TILES = "https://tiles.openfreemap.org/planet";
const OPENFREEMAP_GLYPHS =
    "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf";

/** The one font OpenFreeMap serves glyphs for. Anything else renders blank. */
const FONT_STACK = ["Noto Sans Regular"];

/* -------------------- palette -------------------- */

/**
 * Everything not otherwise painted. Desaturated enough to sit behind.
 *
 * Exported because the raster fallback screens its tiles onto this same colour,
 * which is what keeps the two maps looking like one map.
 */
export const GROUND = "#38524E";
/** Built-up land, a shade down from open ground so towns read as denser. */
const URBAN = "#334B48";
/** Parks, woods, grass -- the one green allowed to be properly green. */
const GREEN = "#145E4D";
/** Wetland and scrub: green, but muddier, so it is not mistaken for parkland. */
const SCRUB = "#22564B";
const SAND = "#6B6A4E";
const WATER = "#2A6F9E";
const WATERWAY = "#2E7DBF";
const BUILDING = "#2C4340";
/**
 * Roads. One pale colour at three weights -- importance is width and
 * brightness, never hue, so nothing on the network competes with the route.
 */
const ROAD = "#C6D0CE";
/**
 * Trails and tracks.
 *
 * Tan rather than pale, because an unpaved path is genuinely different
 * information from a street. Kept muted: the route line is a brighter orange
 * (see ROUTE_COLOR) and has to win against this without effort.
 */
const TRAIL = "#A9762F";
const LABEL = "#FFFFFF";
const LABEL_HALO = "#1B2E2C";
/** Park names, tinted so they read as the green they belong to. */
const LABEL_PARK = "#4FD08C";

/**
 * Roads of the given classes, lines only.
 *
 * The geometry test is not redundant: `transportation` also carries pier and
 * taxiway polygons, which a line layer renders as their outlines.
 */
const roadFilter = (classes: string[]): FilterSpecification => [
    "all",
    ["match", ["geometry-type"], ["LineString", "MultiLineString"], true, false],
    ["match", ["get", "class"], classes, true, false],
];

const landcoverFilter = (classes: string[]): FilterSpecification => [
    "match",
    ["get", "class"],
    classes,
    true,
    false,
];

export const ROUTE_MAP_STYLE: StyleSpecification = {
    version: 8,
    glyphs: OPENFREEMAP_GLYPHS,
    sources: {
        openmaptiles: {
            type: "vector",
            url: OPENFREEMAP_TILES,
        },
    },
    layers: [
        {
            id: "ground",
            type: "background",
            paint: { "background-color": GROUND },
        },

        /* -------------------- land -------------------- */

        {
            id: "landuse-urban",
            type: "fill",
            source: "openmaptiles",
            "source-layer": "landuse",
            filter: landcoverFilter([
                "residential",
                "commercial",
                "industrial",
                "retail",
                "railway",
            ]),
            paint: { "fill-color": URBAN },
        },
        {
            id: "landcover-green",
            type: "fill",
            source: "openmaptiles",
            "source-layer": "landcover",
            filter: landcoverFilter(["wood", "forest", "grass", "farmland"]),
            paint: { "fill-color": GREEN, "fill-opacity": 0.85 },
        },
        {
            id: "landcover-scrub",
            type: "fill",
            source: "openmaptiles",
            "source-layer": "landcover",
            filter: landcoverFilter(["wetland"]),
            paint: { "fill-color": SCRUB, "fill-opacity": 0.8 },
        },
        {
            id: "landcover-sand",
            type: "fill",
            source: "openmaptiles",
            "source-layer": "landcover",
            filter: landcoverFilter(["sand"]),
            paint: { "fill-color": SAND, "fill-opacity": 0.6 },
        },
        {
            // No filter: everything in this layer is already a park.
            id: "park",
            type: "fill",
            source: "openmaptiles",
            "source-layer": "park",
            paint: { "fill-color": GREEN, "fill-opacity": 0.9 },
        },

        /* -------------------- water -------------------- */

        {
            id: "water",
            type: "fill",
            source: "openmaptiles",
            "source-layer": "water",
            paint: { "fill-color": WATER },
        },
        {
            id: "waterway",
            type: "line",
            source: "openmaptiles",
            "source-layer": "waterway",
            paint: {
                "line-color": WATERWAY,
                "line-width": [
                    "interpolate",
                    ["linear"],
                    ["zoom"],
                    8,
                    0.6,
                    14,
                    1.8,
                    18,
                    5,
                ],
            },
        },

        /* -------------------- buildings -------------------- */

        {
            id: "building",
            type: "fill",
            source: "openmaptiles",
            "source-layer": "building",
            // Footprints only mean something once individually distinguishable;
            // below this they merge into a haze.
            minzoom: 14,
            paint: { "fill-color": BUILDING },
        },

        /* -------------------- roads -------------------- */

        {
            id: "road-minor",
            type: "line",
            source: "openmaptiles",
            "source-layer": "transportation",
            filter: roadFilter(["minor", "service"]),
            // Below this the residential grid is denser than it is legible.
            minzoom: 12,
            layout: { "line-cap": "round", "line-join": "round" },
            paint: {
                "line-color": ROAD,
                "line-opacity": 0.55,
                "line-width": [
                    "interpolate",
                    ["exponential", 1.4],
                    ["zoom"],
                    12,
                    0.4,
                    16,
                    1.6,
                    20,
                    6,
                ],
            },
        },
        {
            id: "road-trail",
            type: "line",
            source: "openmaptiles",
            "source-layer": "transportation",
            filter: roadFilter(["path", "track"]),
            minzoom: 12,
            layout: { "line-cap": "butt", "line-join": "round" },
            paint: {
                "line-color": TRAIL,
                "line-opacity": 0.85,
                "line-width": [
                    "interpolate",
                    ["exponential", 1.4],
                    ["zoom"],
                    12,
                    0.6,
                    16,
                    1.4,
                    20,
                    4,
                ],
                // Dashed so an unpaved path is distinguishable from a lane at a
                // glance, not only by colour.
                "line-dasharray": [2, 1.6],
            },
        },
        {
            id: "road-secondary",
            type: "line",
            source: "openmaptiles",
            "source-layer": "transportation",
            filter: roadFilter(["secondary", "tertiary"]),
            layout: { "line-cap": "round", "line-join": "round" },
            paint: {
                "line-color": ROAD,
                "line-opacity": 0.78,
                "line-width": [
                    "interpolate",
                    ["exponential", 1.4],
                    ["zoom"],
                    8,
                    0.5,
                    12,
                    1.2,
                    16,
                    3.5,
                    20,
                    12,
                ],
            },
        },
        {
            id: "road-major",
            type: "line",
            source: "openmaptiles",
            "source-layer": "transportation",
            filter: roadFilter(["motorway", "trunk", "primary"]),
            layout: { "line-cap": "round", "line-join": "round" },
            paint: {
                "line-color": ROAD,
                "line-opacity": 0.95,
                "line-width": [
                    "interpolate",
                    ["exponential", 1.4],
                    ["zoom"],
                    6,
                    0.6,
                    12,
                    2,
                    16,
                    5,
                    20,
                    18,
                ],
            },
        },

        /* -------------------- labels -------------------- */

        {
            id: "road-label",
            type: "symbol",
            source: "openmaptiles",
            "source-layer": "transportation_name",
            // Street names are orientation, not decoration: useful once you can
            // see individual streets, noise before that.
            minzoom: 14,
            layout: {
                "symbol-placement": "line",
                "symbol-spacing": 350,
                "text-field": ["coalesce", ["get", "name_en"], ["get", "name"]],
                "text-font": FONT_STACK,
                "text-size": 10,
                "text-max-angle": 30,
                "text-rotation-alignment": "map",
                "text-pitch-alignment": "viewport",
            },
            paint: {
                "text-color": LABEL,
                "text-opacity": 0.75,
                // The halo is what keeps a label readable where it crosses the
                // road it belongs to.
                "text-halo-color": LABEL_HALO,
                "text-halo-width": 1.2,
            },
        },
        {
            id: "park-label",
            type: "symbol",
            source: "openmaptiles",
            "source-layer": "park",
            minzoom: 12,
            layout: {
                "text-field": ["coalesce", ["get", "name_en"], ["get", "name"]],
                "text-font": FONT_STACK,
                "text-size": 11,
                "text-max-width": 9,
            },
            paint: {
                "text-color": LABEL_PARK,
                "text-halo-color": LABEL_HALO,
                "text-halo-width": 1.2,
            },
        },
        {
            id: "place-label",
            type: "symbol",
            source: "openmaptiles",
            "source-layer": "place",
            // Countries and continents are noise at the zoom an activity is
            // framed at; towns and suburbs are what locate a route.
            filter: [
                "match",
                ["get", "class"],
                ["city", "town", "village", "suburb", "neighbourhood"],
                true,
                false,
            ],
            layout: {
                "text-field": ["coalesce", ["get", "name_en"], ["get", "name"]],
                "text-font": FONT_STACK,
                "text-size": [
                    "interpolate",
                    ["linear"],
                    ["zoom"],
                    8,
                    11,
                    14,
                    15,
                ],
                "text-max-width": 8,
            },
            paint: {
                "text-color": LABEL,
                "text-halo-color": LABEL_HALO,
                "text-halo-width": 1.4,
            },
        },
    ],
};
