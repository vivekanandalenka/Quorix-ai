import { handle, requireUser, HttpError } from "@/lib/auth";

export const maxDuration = 60;

type CategoryKey =
  | "attractions"
  | "food"
  | "health"
  | "shopping"
  | "transport"
  | "worship"
  | "parks"
  | "essentials";

type Requested = CategoryKey | "main";

const ALL_CATEGORIES: Requested[] = [
  "main",
  "attractions",
  "food",
  "health",
  "shopping",
  "transport",
  "worship",
  "parks",
  "essentials",
];

// OpenStreetMap tag filters for every category
const FILTERS: Record<CategoryKey, string[]> = {
  attractions: [
    '["tourism"~"^(attraction|museum|viewpoint|zoo|theme_park|gallery|aquarium)$"]',
    '["historic"~"^(monument|castle|fort|memorial|ruins|archaeological_site)$"]',
  ],
  food: ['["amenity"~"^(restaurant|cafe|fast_food|food_court)$"]'],
  health: ['["amenity"~"^(hospital|clinic|pharmacy)$"]'],
  shopping: [
    '["shop"~"^(mall|supermarket|department_store)$"]',
    '["amenity"="marketplace"]',
  ],
  transport: [
    '["railway"="station"]',
    '["amenity"="bus_station"]',
    '["aeroway"="aerodrome"]',
  ],
  worship: ['["amenity"="place_of_worship"]'],
  parks: ['["leisure"~"^(park|garden|nature_reserve)$"]'],
  essentials: ['["amenity"~"^(atm|bank|fuel|police|post_office)$"]'],
};

// "All main places" = the important categories (hospital only, no clinics/pharmacies)
const MAIN_FILTERS: string[] = [
  ...FILTERS.attractions,
  '["amenity"="hospital"]',
  ...FILTERS.shopping,
  ...FILTERS.transport,
  ...FILTERS.worship,
  ...FILTERS.parks,
];

const pretty = (value: string) =>
  value.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());

// Decide the category and a readable type label from OSM tags
function describe(
  tags: Record<string, string>
): { category: CategoryKey; label: string } | null {
  if (
    tags.tourism &&
    /^(attraction|museum|viewpoint|zoo|theme_park|gallery|aquarium)$/.test(tags.tourism)
  ) {
    return { category: "attractions", label: pretty(tags.tourism) };
  }

  if (
    tags.historic &&
    /^(monument|castle|fort|memorial|ruins|archaeological_site)$/.test(tags.historic)
  ) {
    return { category: "attractions", label: `Historic ${tags.historic.replace(/_/g, " ")}` };
  }

  if (tags.amenity === "place_of_worship") {
    return {
      category: "worship",
      label: tags.religion ? `${pretty(tags.religion)} place of worship` : "Place of worship",
    };
  }

  if (tags.amenity && /^(hospital|clinic|pharmacy)$/.test(tags.amenity)) {
    return { category: "health", label: pretty(tags.amenity) };
  }

  if (tags.shop && /^(mall|supermarket|department_store)$/.test(tags.shop)) {
    return { category: "shopping", label: pretty(tags.shop) };
  }

  if (tags.amenity === "marketplace") {
    return { category: "shopping", label: "Marketplace" };
  }

  if (tags.railway === "station") {
    return { category: "transport", label: "Railway station" };
  }

  if (tags.amenity === "bus_station") {
    return { category: "transport", label: "Bus station" };
  }

  if (tags.aeroway === "aerodrome") {
    return { category: "transport", label: "Airport" };
  }

  if (tags.leisure && /^(park|garden|nature_reserve)$/.test(tags.leisure)) {
    return { category: "parks", label: pretty(tags.leisure) };
  }

  if (tags.amenity && /^(restaurant|cafe|fast_food|food_court)$/.test(tags.amenity)) {
    return { category: "food", label: pretty(tags.amenity) };
  }

  if (tags.amenity && /^(atm|bank|fuel|police|post_office)$/.test(tags.amenity)) {
    return { category: "essentials", label: pretty(tags.amenity) };
  }

  return null;
}

// Distance between two coordinates in meters
function distanceMeters(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;

  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;

  return 2 * R * Math.asin(Math.sqrt(a));
}

type FoundPlace = {
  id: string;
  name: string;
  type: string;
  category: CategoryKey;
  lat: number;
  lon: number;
  distance: number;
  address: string;
};

// Adds a place unless the same name already exists within about 100 m
function addPlace(list: FoundPlace[], seen: Set<string>, place: FoundPlace) {
  const key = `${place.name.toLowerCase()}|${place.lat.toFixed(3)}|${place.lon.toFixed(3)}`;

  if (seen.has(key)) return;

  seen.add(key);
  list.push(place);
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// ---------------------------------------------------------------------------
// SOURCE 1: Overpass API (free, best data). Several public servers are tried.
// ---------------------------------------------------------------------------
const OVERPASS_ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
  "https://overpass.openstreetmap.fr/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
];

// Overpass sends errors as XML/HTML, so we read the text first and
// only parse JSON when the answer really is JSON.
async function overpass(query: string) {
  const errors: string[] = [];
  const deadline = Date.now() + 35000;

  for (const url of OVERPASS_ENDPOINTS) {
    const remaining = deadline - Date.now();

    if (remaining < 4000) {
      errors.push("time limit reached");
      break;
    }

    const host = new URL(url).hostname;

    try {
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
          Accept: "application/json",
          "User-Agent": "QuorixAI/1.0 (student project)",
        },
        body: new URLSearchParams({ data: query }).toString(),
        signal: AbortSignal.timeout(Math.min(remaining, 15000)),
      });

      const text = (await res.text()).trim();

      if (res.ok && text.startsWith("{")) {
        const json = JSON.parse(text);
        const hasElements = Array.isArray(json.elements) && json.elements.length > 0;

        // the server answered with a runtime error (timeout / out of memory)
        if (
          !hasElements &&
          typeof json.remark === "string" &&
          /error|timed out|out of memory/i.test(json.remark)
        ) {
          errors.push(`${host}: ${json.remark.slice(0, 100)}`);
          continue;
        }

        return json;
      }

      const runtime = /runtime error:[^<]*/i.exec(text)?.[0];

      const readable =
        runtime ||
        text.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 100);

      errors.push(`${host}: ${res.status} ${readable}`.trim());
    } catch (error: any) {
      errors.push(`${host}: ${error?.message || "network error"}`);
    }
  }

  throw new Error(errors.join(" | "));
}

async function fromOverpass(
  lat: number,
  lon: number,
  radius: number,
  requested: Requested
): Promise<FoundPlace[]> {
  const filters = requested === "main" ? MAIN_FILTERS : FILTERS[requested];

  // light query: nodes + ways only, small timeout and memory limit
  const clauses = filters
    .flatMap((f) => [
      `node${f}["name"](around:${radius},${lat},${lon});`,
      `way${f}["name"](around:${radius},${lat},${lon});`,
    ])
    .join("");

  const query = `[out:json][timeout:20][maxsize:67108864];(${clauses});out center 600;`;

  const json = await overpass(query);
  const elements: any[] = Array.isArray(json?.elements) ? json.elements : [];

  const seen = new Set<string>();
  const found: FoundPlace[] = [];

  for (const el of elements) {
    const tags: Record<string, string> = el.tags || {};
    const name = tags["name:en"] || tags.name;
    const plat = el.lat ?? el.center?.lat;
    const plon = el.lon ?? el.center?.lon;

    if (!name || typeof plat !== "number" || typeof plon !== "number") continue;

    const info = describe(tags);

    if (!info) continue;
    if (requested !== "main" && info.category !== requested) continue;

    addPlace(found, seen, {
      id: `${el.type}/${el.id}`,
      name,
      type: info.label,
      category: info.category,
      lat: plat,
      lon: plon,
      distance: Math.round(distanceMeters(lat, lon, plat, plon)),
      address:
        tags["addr:full"] ||
        [tags["addr:street"], tags["addr:city"]].filter(Boolean).join(", ") ||
        "",
    });
  }

  return found;
}

// ---------------------------------------------------------------------------
// SOURCE 2 (backup): Nominatim search inside the area. Used only when every
// Overpass server fails. Slower (one request per keyword) but still free.
// ---------------------------------------------------------------------------
const NOMINATIM_TERMS: Record<CategoryKey, string[]> = {
  attractions: ["tourist attraction", "museum", "monument"],
  food: ["restaurant", "cafe"],
  health: ["hospital", "pharmacy"],
  shopping: ["shopping mall", "supermarket"],
  transport: ["railway station", "bus station", "airport"],
  worship: ["temple", "mosque", "church"],
  parks: ["park", "garden"],
  essentials: ["atm", "petrol station"],
};

const NOMINATIM_MAIN_TERMS: [CategoryKey, string][] = [
  ["attractions", "tourist attraction"],
  ["health", "hospital"],
  ["shopping", "shopping mall"],
  ["transport", "railway station"],
  ["transport", "bus station"],
  ["transport", "airport"],
  ["worship", "temple"],
  ["parks", "park"],
];

async function fromNominatim(
  lat: number,
  lon: number,
  radius: number,
  requested: Requested
): Promise<FoundPlace[]> {
  const terms: [CategoryKey, string][] =
    requested === "main"
      ? NOMINATIM_MAIN_TERMS
      : NOMINATIM_TERMS[requested].map((term) => [requested, term] as [CategoryKey, string]);

  const latSpan = radius / 111320;
  const lonSpan = latSpan / Math.max(Math.cos((lat * Math.PI) / 180), 0.2);

  // viewbox = left,top,right,bottom
  const viewbox = [lon - lonSpan, lat + latSpan, lon + lonSpan, lat - latSpan].join(",");

  const seen = new Set<string>();
  const found: FoundPlace[] = [];
  let failures = 0;
  let lastError = "";

  for (let i = 0; i < terms.length; i++) {
    const [category, term] = terms[i];

    // Nominatim allows about 1 request per second
    if (i > 0) await sleep(1100);

    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=20&bounded=1&viewbox=${viewbox}&q=${encodeURIComponent(term)}`,
        {
          headers: {
            "User-Agent": "QuorixAI/1.0 (student project)",
            "Accept-Language": "en",
          },
          signal: AbortSignal.timeout(12000),
        }
      );

      if (!res.ok) throw new Error(`status ${res.status}`);

      const rows = await res.json();

      if (!Array.isArray(rows)) continue;

      for (const row of rows) {
        const plat = Number(row.lat);
        const plon = Number(row.lon);
        const parts = String(row.display_name || "").split(",").map((s) => s.trim());
        const name = String(row.name || parts[0] || "").trim();

        if (!name || !Number.isFinite(plat) || !Number.isFinite(plon)) continue;

        const distance = Math.round(distanceMeters(lat, lon, plat, plon));

        // the viewbox is a square, so drop the corners outside the circle
        if (distance > radius) continue;

        addPlace(found, seen, {
          id: `nominatim/${row.place_id}`,
          name,
          type: pretty(String(row.type || term)),
          category,
          lat: plat,
          lon: plon,
          distance,
          address: parts.slice(1, 3).join(", "),
        });
      }
    } catch (error: any) {
      failures++;
      lastError = error?.message || "network error";
    }
  }

  if (failures === terms.length) {
    throw new Error(`nominatim.openstreetmap.org: ${lastError}`);
  }

  return found;
}

// Small in-memory cache (10 minutes) so repeated searches are fast
const cache = new Map<string, { time: number; data: any }>();
const CACHE_MS = 10 * 60 * 1000;

export const GET = handle(async (req) => {
  await requireUser(req);

  const params = new URL(req.url).searchParams;

  // MODE 1: find coordinates for a typed place name (free Nominatim geocoder)
  const q = params.get("q");

  if (q !== null) {
    const text = q.trim();

    if (!text || text.length > 120) {
      throw new HttpError(400, "Please type a valid place name");
    }

    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(text)}`,
      {
        headers: { "User-Agent": "QuorixAI/1.0 (student project)" },
        signal: AbortSignal.timeout(15000),
      }
    );

    if (!res.ok) {
      throw new HttpError(502, "Place search is not available right now");
    }

    const results = await res.json();

    if (!Array.isArray(results) || results.length === 0) {
      throw new HttpError(404, `Could not find "${text}"`);
    }

    const top = results[0];

    return {
      lat: Number(top.lat),
      lon: Number(top.lon),
      label: String(top.display_name || text).split(",").slice(0, 2).join(",").trim(),
    };
  }

  // MODE 2: places around a coordinate
  const latRaw = params.get("lat");
  const lonRaw = params.get("lon");

  const lat = latRaw === null ? NaN : Number(latRaw);
  const lon = lonRaw === null ? NaN : Number(lonRaw);

  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    Math.abs(lat) > 90 ||
    Math.abs(lon) > 180
  ) {
    throw new HttpError(400, "Invalid location");
  }

  const requested = (params.get("category") || "main") as Requested;

  if (!ALL_CATEGORIES.includes(requested)) {
    throw new HttpError(400, "Invalid category");
  }

  const radius = Math.min(Math.max(Number(params.get("radius")) || 3000, 500), 10000);

  const cacheKey = `${lat.toFixed(3)}|${lon.toFixed(3)}|${requested}|${radius}`;
  const hit = cache.get(cacheKey);

  if (hit && Date.now() - hit.time < CACHE_MS) {
    return hit.data;
  }

  // Try Overpass first, then the Nominatim backup
  let found: FoundPlace[];

  try {
    found = await fromOverpass(lat, lon, radius, requested);
  } catch (overpassError: any) {
    console.error("Overpass failed, trying the backup:", overpassError?.message);

    try {
      found = await fromNominatim(lat, lon, radius, requested);
    } catch (backupError: any) {
      console.error("Backup failed:", backupError?.message);

      throw new HttpError(
        502,
        `The places service could not answer. Overpass: ${overpassError?.message}. Backup: ${backupError?.message}. Please try again in a moment.`
      );
    }
  }

  found.sort((a, b) => a.distance - b.distance);

  let places: FoundPlace[];

  if (requested === "main") {
    // keep a balanced mix: nearest 8 of each category
    const perCategory: Record<string, number> = {};

    places = found
      .filter((place) => {
        perCategory[place.category] = (perCategory[place.category] || 0) + 1;
        return perCategory[place.category] <= 8;
      })
      .slice(0, 48);
  } else {
    places = found.slice(0, 40);
  }

  const data = { places, count: places.length };

  if (cache.size > 100) {
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }

  cache.set(cacheKey, { time: Date.now(), data });

  return data;
});