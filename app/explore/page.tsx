"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Bus,
  Camera,
  ExternalLink,
  Fuel,
  HeartPulse,
  Landmark,
  Loader2,
  LocateFixed,
  MapPin,
  Navigation,
  Search,
  ShoppingBag,
  Sparkles,
  Trees,
  Utensils,
} from "lucide-react";

import { api } from "@/lib/api";
import { useAuth } from "@/components/AuthProvider";

type Place = {
  id: string;
  name: string;
  type: string;
  category: string;
  lat: number;
  lon: number;
  distance: number;
  address: string;
};

type Coords = {
  lat: number;
  lon: number;
  label: string;
};

const CATEGORIES = [
  { key: "main", label: "All main places", Icon: Sparkles },
  { key: "attractions", label: "Attractions", Icon: Camera },
  { key: "food", label: "Food", Icon: Utensils },
  { key: "health", label: "Health", Icon: HeartPulse },
  { key: "shopping", label: "Shopping", Icon: ShoppingBag },
  { key: "transport", label: "Transport", Icon: Bus },
  { key: "worship", label: "Worship", Icon: Landmark },
  { key: "parks", label: "Parks", Icon: Trees },
  { key: "essentials", label: "ATM & Fuel", Icon: Fuel },
] as const;

const RADIUS_OPTIONS = [
  { value: 1000, label: "1 km" },
  { value: 2000, label: "2 km" },
  { value: 3000, label: "3 km" },
  { value: 5000, label: "5 km" },
  { value: 10000, label: "10 km" },
];

const iconFor = (category: string) =>
  CATEGORIES.find((c) => c.key === category)?.Icon || MapPin;

const formatDistance = (meters: number) =>
  meters < 1000
    ? `${Math.max(10, Math.round(meters / 10) * 10)} m`
    : `${(meters / 1000).toFixed(1)} km`;

export default function ExplorePage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  const [coords, setCoords] = useState<Coords | null>(null);
  const [locating, setLocating] = useState(true);
  const [geoError, setGeoError] = useState("");

  const [category, setCategory] = useState<string>("main");
  const [radius, setRadius] = useState(3000);

  const [places, setPlaces] = useState<Place[]>([]);
  const [fetching, setFetching] = useState(false);
  const [error, setError] = useState("");

  const [selected, setSelected] = useState<Place | null>(null);

  const [search, setSearch] = useState("");
  const [searching, setSearching] = useState(false);

  const mapRef = useRef<HTMLDivElement>(null);

  // AUTH
  useEffect(() => {
    if (!loading && !user) router.replace("/login");
  }, [loading, user, router]);

  // GET THE USER'S LOCATION FROM THE BROWSER
  const locate = useCallback(() => {
    setGeoError("");
    setLocating(true);

    if (!("geolocation" in navigator)) {
      setGeoError("Your browser does not support location. Search a place below.");
      setLocating(false);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setCoords({
          lat: position.coords.latitude,
          lon: position.coords.longitude,
          label: "Your location",
        });
        setSelected(null);
        setLocating(false);
      },
      (err) => {
        setGeoError(
          err.code === 1
            ? "Location permission is blocked. Allow location in the browser, or search a place below."
            : "Could not detect your location. Search a place below."
        );
        setLocating(false);
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
    );
  }, []);

  useEffect(() => {
    if (user) locate();
  }, [user, locate]);

  // SEARCH ANOTHER PLACE BY NAME
  const searchPlace = async (event: React.FormEvent) => {
    event.preventDefault();

    const text = search.trim();

    if (!text || searching) return;

    setSearching(true);
    setError("");
    setGeoError("");

    try {
      const data = await api(`/api/explore?q=${encodeURIComponent(text)}`);

      setCoords({ lat: data.lat, lon: data.lon, label: data.label });
      setSelected(null);
    } catch (err: any) {
      setError(err.message || "Could not find that place");
    } finally {
      setSearching(false);
    }
  };

  // LOAD NEARBY PLACES
  useEffect(() => {
    if (!coords) return;

    let cancelled = false;

    const load = async () => {
      setFetching(true);
      setError("");

      try {
        const data = await api(
          `/api/explore?lat=${coords.lat}&lon=${coords.lon}&category=${category}&radius=${radius}`
        );

        if (!cancelled) {
          setPlaces(data.places || []);
          setSelected(null);
        }
      } catch (err: any) {
        if (!cancelled) {
          setPlaces([]);
          setError(err.message || "Unable to load nearby places");
        }
      } finally {
        if (!cancelled) setFetching(false);
      }
    };

    load();

    return () => {
      cancelled = true;
    };
  }, [coords, category, radius]);

  // MAP (free OpenStreetMap embed): shows the selected place, or the whole area
  const mapSrc = useMemo(() => {
    if (!coords) return "";

    const focus = selected ?? coords;

    const latSpan = selected ? 0.004 : (radius / 111320) * 1.15;
    const lonSpan = latSpan / Math.max(Math.cos((focus.lat * Math.PI) / 180), 0.2);

    const bbox = [
      focus.lon - lonSpan,
      focus.lat - latSpan,
      focus.lon + lonSpan,
      focus.lat + latSpan,
    ].join(",");

    return `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${focus.lat}%2C${focus.lon}`;
  }, [coords, selected, radius]);

  const showOnMap = (place: Place) => {
    setSelected(place);
    mapRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  if (loading || !user) {
    return (
      <div className="grid h-screen place-items-center">
        <Loader2 className="animate-spin" />
      </div>
    );
  }

  const focusForLink = selected ?? coords;

  return (
    <div className="mx-auto min-h-screen w-full max-w-5xl px-3 py-4 sm:px-6 sm:py-8">
      {/* HEADER */}
      <div className="flex items-center gap-3">
        <Link
          href="/"
          className="flex shrink-0 items-center gap-1 rounded-lg border border-gray-300 px-3 py-1.5 text-sm hover:bg-gray-100 dark:border-zinc-700 dark:hover:bg-zinc-900"
        >
          <ArrowLeft className="h-4 w-4" />
          <span className="hidden sm:inline">Back to chat</span>
        </Link>

        <div className="min-w-0  flex-1">
          <h1 className="flex items-center gap-2 text-xl font-bold sm:text-2xl">
            <MapPin className="h-6 w-6 shrink-0 text-indigo-500" />
            <span className="truncate">Explore nearby</span>
          </h1>

          <p className="truncate text-xs text-gray-500 dark:text-zinc-400 sm:text-sm">
            {coords ? `Main places around ${coords.label}` : "Find the main places around you"}
          </p>
        </div>
      </div>

      {/* LOCATION CONTROLS */}
      <div className="mt-5 flex flex-col gap-2 sm:flex-row">
        <form onSubmit={searchPlace} className="flex min-w-0 flex-1 items-center gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-gray-300 px-3 dark:border-zinc-700">
            <Search className="h-4 w-4 shrink-0 opacity-50" />

            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search a city or place (e.g. Puri)"
              className="min-w-0 flex-1 bg-transparent py-2.5 text-sm outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={searching || !search.trim()}
            className="shrink-0 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white disabled:opacity-50"
          >
            {searching ? "Searching…" : "Search"}
          </button>
        </form>

        <button
          onClick={locate}
          disabled={locating}
          className="flex shrink-0 items-center justify-center gap-2 rounded-xl border border-gray-300 px-4 py-2.5 text-sm hover:bg-gray-100 disabled:opacity-50 dark:border-zinc-700 dark:hover:bg-zinc-900"
        >
          {locating ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <LocateFixed className="h-4 w-4" />
          )}
          Use my location
        </button>
      </div>

      {geoError && (
        <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">
          {geoError}
        </p>
      )}

      {locating && !coords && (
        <div className="mt-10 flex flex-col items-center gap-2 text-sm text-gray-500">
          <Loader2 className="h-6 w-6 animate-spin" />
          Finding your location… allow location access when the browser asks.
        </div>
      )}

      {coords && (
        <>
          {/* CATEGORY + RADIUS */}
          <div className="mt-5 flex flex-wrap items-center gap-2">
            {CATEGORIES.map(({ key, label, Icon }) => (
              <button
                key={key}
                onClick={() => setCategory(key)}
                className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition ${
                  category === key
                    ? "border-indigo-600 bg-indigo-600 text-white"
                    : "border-gray-300 hover:bg-gray-100 dark:border-zinc-700 dark:hover:bg-zinc-900"
                }`}
              >
                <Icon className="h-4 w-4" />
                {label}
              </button>
            ))}

            <select
              value={radius}
              onChange={(e) => setRadius(Number(e.target.value))}
              className="ml-auto rounded-full border border-gray-300 bg-transparent px-3 py-1.5 text-sm outline-none dark:border-zinc-700 dark:bg-zinc-950"
              title="Search distance"
            >
              {RADIUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  Within {option.label}
                </option>
              ))}
            </select>
          </div>

          {/* MAP */}
          <div ref={mapRef} className="mt-5">
            <iframe
              key={mapSrc}
              title="Map"
              src={mapSrc}
              loading="lazy"
              className="h-72 w-full rounded-2xl border border-gray-200 sm:h-96 dark:border-zinc-800"
            />

            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-gray-500">
              <span className="min-w-0 truncate">
                {selected ? `Showing: ${selected.name}` : "Showing the area around you"}
              </span>

              {focusForLink && (
                <a
                  href={`https://www.openstreetmap.org/?mlat=${focusForLink.lat}&mlon=${focusForLink.lon}#map=16/${focusForLink.lat}/${focusForLink.lon}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex shrink-0 items-center gap-1 text-indigo-500 hover:underline"
                >
                  Open full map <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
          </div>

          {/* RESULTS */}
          {error && (
            <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600 dark:bg-red-500/10 dark:text-red-300">
              {error}
            </p>
          )}

          <h2 className="mb-3 mt-6 text-sm font-semibold text-gray-500">
            {fetching ? "Looking for places…" : `${places.length} place${places.length === 1 ? "" : "s"} nearby`}
          </h2>

          {fetching ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {Array.from({ length: 6 }).map((_, index) => (
                <div
                  key={index}
                  className="h-28 animate-pulse rounded-xl bg-gray-100 dark:bg-zinc-900"
                />
              ))}
            </div>
          ) : places.length === 0 && !error ? (
            <p className="rounded-xl border border-dashed border-gray-300 p-6 text-center text-sm text-gray-500 dark:border-zinc-700">
              No places found here. Try a bigger distance or another category.
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {places.map((place) => {
                const Icon = iconFor(place.category);
                const active = selected?.id === place.id;

                return (
                  <div
                    key={place.id}
                    className={`min-w-0 rounded-xl border p-3 ${
                      active
                        ? "border-indigo-500 bg-indigo-50 dark:bg-indigo-500/10"
                        : "border-gray-200 dark:border-zinc-800"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-indigo-100 text-indigo-600 dark:bg-indigo-500/20 dark:text-indigo-300">
                        <Icon className="h-5 w-5" />
                      </div>

                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold sm:text-base">
                          {place.name}
                        </p>

                        <p className="truncate text-xs text-gray-500 dark:text-zinc-400">
                          {place.type} · {formatDistance(place.distance)}
                        </p>

                        {place.address && (
                          <p className="truncate text-xs text-gray-500 dark:text-zinc-400">
                            {place.address}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="mt-3 flex gap-2">
                      <button
                        onClick={() => showOnMap(place)}
                        className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-gray-300 px-3 py-1.5 text-sm hover:bg-gray-100 dark:border-zinc-700 dark:hover:bg-zinc-900"
                      >
                        <MapPin className="h-4 w-4" />
                        Show on map
                      </button>

                      <a
                        href={`https://www.google.com/maps/dir/?api=1&destination=${place.lat},${place.lon}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-sm text-white hover:bg-indigo-700"
                      >
                        <Navigation className="h-4 w-4" />
                        Directions
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <p className="mt-8 text-center text-xs text-gray-500">
            Places and map data © OpenStreetMap contributors
          </p>
        </>
      )}
    </div>
  );
}