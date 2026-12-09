"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { faWifi } from "@fortawesome/free-solid-svg-icons";
import FaIcon from "@/components/FaIcon";
import { cx } from "@/components/ui";
import VenueMap from "@/components/venue/VenueMap";
import { BoothPeek } from "@/components/venue/ExhibitorCard";
import VenueTour from "@/components/venue/VenueTour";
import WhereAreYou from "@/components/venue/WhereAreYou";
import WayfinderPanel, { PIN, type Filter, type RouteSummary } from "@/components/venue/WayfinderPanel";
import { BOOTHS, ENTRANCE, METRES_PER_UNIT, WALK_SPEED_MPS, type Point } from "@/lib/venue/data";
import { boothState, buildPlaces, type ExhibitorMap, type Place } from "@/lib/venue/places";
import { cellCenter, dist, hasGrid, pathLength, route, setGrid, snap, type Grid } from "@/lib/venue/pathfinding";
import { buildSteps, type RouteEnd } from "@/lib/venue/directions";
import { parseVenueQuery, venueQuery } from "@/lib/venue/params";
import { useOfflineVenue, useOnline } from "@/components/venue/useOfflineVenue";
import { useLiveExhibitors } from "@/components/venue/useLiveExhibitors";

// The venue wayfinder: where you are, where you're going, the route on the
// map and the steps. The URL follows along (?from=…&to=…) so a route can be
// shared; QR stickers open it with ?from= already set. Where you are is never
// assumed: the first time someone chooses where to go without saying, the map
// asks ("Where are you now?").

const DARK_QUERY = "(prefers-color-scheme: dark)";
const subscribeDark = (cb: () => void) => {
  const mq = window.matchMedia(DARK_QUERY);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};
// Height of the booth card over the map, plus its margin.
const PEEK_INSET = 142;

// "How to use the venue guide" opens by itself on a visitor's first visit, once per browser.
const TOUR_SEEN = "nsac-venue-tour-seen";
const tourSeen = () => {
  try {
    return !!localStorage.getItem(TOUR_SEEN);
  } catch {
    return true; // storage blocked: don't risk showing it on every visit
  }
};
const markTourSeen = () => {
  try {
    localStorage.setItem(TOUR_SEEN, "1");
  } catch {
    // storage blocked: nothing to remember it in
  }
};

export default function VenueWayfinder({
  exhibitors,
  initialFrom,
  initialTo,
  renderedAt,
}: {
  exhibitors: ExhibitorMap;
  /** null: not set yet (the page asks). */
  initialFrom: string | null;
  initialTo: string | null;
  /** When the server drew this page: offline, how old the saved map is. */
  renderedAt: string;
}) {
  useOfflineVenue();
  const online = useOnline();
  const { exhibitors: live, changedAt } = useLiveExhibitors(exhibitors);
  const places = useMemo(() => buildPlaces(live), [live]);
  const byId = useMemo(() => new Map(places.map((p) => [p.id, p])), [places]);

  const [fromId, setFromId] = useState<string | null>(initialFrom);
  const [pin, setPin] = useState<Point | null>(null);
  const [toId, setToId] = useState<string | null>(initialTo);
  const [picking, setPicking] = useState(false);
  // The map asks where you are by itself once; after a "no thanks" it waits to be asked.
  const asked = useRef(false);
  // The destination before this one: "At W-S4" when asked where you are.
  const [lastTo, setLastTo] = useState<string | null>(null);
  const [askInset, setAskInset] = useState(0);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [fitKey, setFitKey] = useState(0);
  const [walkKey, setWalkKey] = useState(0);
  const [activeStep, setActiveStep] = useState<number | null>(null);
  // "How to use the venue guide", and the example booth it showed (removed again when it closes).
  const [touring, setTouring] = useState(false);
  const tourExample = useRef<string | null>(null);
  const tourStart = useRef(false);
  // The exhibitor card over the map (phones) that was closed, until the destination changes.
  const [peekHidden, setPeekHidden] = useState<string | null>(null);

  // Light or dark: the phone's setting until someone presses the map's button.
  const [theme, setTheme] = useState<"light" | "dark" | null>(null);
  const systemDark = useSyncExternalStore(subscribeDark, () => window.matchMedia(DARK_QUERY).matches, () => false);
  const dark = theme ? theme === "dark" : systemDark;

  const fromPlace: Place | null = fromId && fromId !== PIN ? (byId.get(fromId) ?? null) : null;
  const from: (RouteEnd & { anchor: Point }) | null =
    fromId === PIN && pin ? { id: PIN, kind: "entrance", code: "", name: "the spot you picked", anchor: pin } : fromPlace;
  const to = toId ? (byId.get(toId) ?? null) : null;

  const { pts, summary } = useMemo((): { pts: Point[] | null; summary: RouteSummary } => {
    if (!to) return { pts: null, summary: { status: "none", metres: 0, minutes: 0, steps: [] } };
    if (!from) return { pts: null, summary: { status: "nostart", metres: 0, minutes: 0, steps: [] } };
    if (from.id === to.id || dist(from.anchor, to.anchor) < 1.5) return { pts: null, summary: { status: "same", metres: 0, minutes: 0, steps: [] } };
    const pts = route(from.anchor, to.anchor);
    if (!pts) return { pts: null, summary: { status: "unreachable", metres: 0, minutes: 0, steps: [] } };
    const metres = pathLength(pts) * METRES_PER_UNIT;
    return {
      pts,
      summary: { status: "ok", metres, minutes: Math.max(1, Math.round(metres / WALK_SPEED_MPS / 60)), steps: buildSteps(pts, from, to, places) },
    };
    // from is rebuilt each render; its id and anchor are what matter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from?.id, from?.anchor[0], from?.anchor[1], to, places]);

  // Every change of start or destination: stop any walk preview, zoom to the new route.
  const changed = useCallback(() => {
    setWalkKey(0);
    setActiveStep(null);
    setFitKey((k) => k + 1);
  }, []);

  // The address the page was opened with, read once: the address-bar effect
  // below rewrites it, and in development React runs effects twice.
  const opened = useRef<URLSearchParams | null>(null);
  const openedWith = () => (opened.current ??= new URLSearchParams(window.location.search));

  // Someone already using the page (searching, choosing, setting where they
  // are) isn't interrupted by the first-visit guide.
  const busy = useRef(false);

  // "How to use the venue guide" opens once the page has settled: on a first
  // visit, or from a link with ?tour=1. Not on a shared route (?to=W-S4):
  // that visitor came for the route. (Not for automated browsers either.)
  useEffect(() => {
    if (navigator.webdriver) return;
    const q = openedWith();
    const linked = q.get("tour") === "1";
    if (!linked && (q.get("to") || tourSeen())) return;
    const t = setTimeout(() => {
      if (!linked && busy.current) return;
      markTourSeen();
      setPicking(false);
      setTouring(true);
    }, 1200);
    return () => clearTimeout(t);
  }, []);

  // The start and destination in the address (a sticker's ?from=Q3, a shared
  // ?to=W-S4): the page itself is the same for everyone.
  useEffect(() => {
    const { from, to } = parseVenueQuery(Object.fromEntries(openedWith()), places);
    if (from === initialFrom && to === initialTo) return;
    const t = setTimeout(() => {
      setFromId(from);
      setToId(to);
      // A shared route without a start: ask where they are.
      if (to && !from) {
        asked.current = true;
        setPicking(true);
      }
      changed();
    }, 0);
    return () => clearTimeout(t);
    // Once, on load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep the address bar in step, without adding history entries.
  const first = useRef(true);
  useEffect(() => {
    const qs = venueQuery(fromPlace, to);
    if (first.current && qs === window.location.search) return void (first.current = false);
    first.current = false;
    window.history.replaceState(null, "", `${window.location.pathname}${qs}`);
  }, [fromPlace, to]);

  // Build the walking grid in the background, ready for the first route.
  useEffect(() => {
    if (hasGrid() || typeof Worker === "undefined") return;
    const worker = new Worker(new URL("../../lib/venue/grid.worker.ts", import.meta.url));
    worker.onmessage = (e: MessageEvent<Grid>) => {
      setGrid(e.data);
      worker.terminate();
      // One throwaway route while the page is idle warms up the route code, so
      // the first real one is quick too.
      const warm = () => route(ENTRANCE.anchor, BOOTHS[BOOTHS.length - 1].anchor);
      if ("requestIdleCallback" in window) requestIdleCallback(warm, { timeout: 2000 });
      else setTimeout(warm, 200);
    };
    worker.onerror = () => worker.terminate(); // the first route builds it instead
    return () => worker.terminate();
  }, []);

  // Escape leaves "Pick on map".
  useEffect(() => {
    if (!picking) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setPicking(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [picking]);

  const mapRef = useRef<HTMLElement>(null);
  // On phones the map is above the list: bring it into view.
  const showMap = () => {
    if (window.matchMedia("(max-width: 767px)").matches) {
      mapRef.current?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
    }
  };
  const chooseTo = (id: string) => {
    const p = byId.get(id);
    if (!p) return;
    busy.current = true;
    if (toId && toId !== id && toId !== tourExample.current) setLastTo(toId);
    setToId(id);
    // Somewhere to go but no start: ask, rather than guess the entrance.
    if (!fromId && !asked.current) {
      asked.current = true;
      setPicking(true);
    }
    changed();
  };
  /** Where you are, from the "Where are you now?" card or the list. */
  const chooseFrom = (id: string) => {
    setFromId(id);
    if (id !== PIN) setPin(null);
    setPicking(false);
    changed();
  };
  const togglePicking = () => {
    busy.current = true;
    if (!picking) showMap();
    setPicking((x) => !x);
  };
  const openTour = () => {
    markTourSeen();
    setPicking(false);
    setTouring(true);
  };

  // The tour's route steps need a route: if none is chosen, it borrows a booth
  // (an exhibitor's if there is one), and the entrance if no start is set, and
  // gives them back when it closes.
  const tourEnsureRoute = () => {
    if (!fromId) {
      tourStart.current = true;
      setFromId("entrance");
    }
    if (!toId) {
      const example = places.find((x) => x.kind === "booth" && x.assigned) ?? byId.get("W-S4");
      if (example) {
        tourExample.current = example.id;
        setToId(example.id);
      }
    }
    changed();
  };
  const tourClose = () => {
    setTouring(false);
    if (tourExample.current && toId === tourExample.current) setToId(null);
    if (tourStart.current && fromId === "entrance") setFromId(null);
    if (tourExample.current || tourStart.current) changed();
    tourExample.current = null;
    tourStart.current = false;
  };
  const chooseFromList = (id: string) => {
    chooseTo(id);
    showMap();
  };

  const peek = to?.kind === "booth" && !picking && peekHidden !== to.id ? to : null;

  const fromLabel = !from
    ? "— not set yet"
    : fromId === PIN
      ? "Spot you picked on the map"
      : from.kind === "booth" && fromPlace
        ? `${from.code} · ${boothState(fromPlace)}`
        : from.name;

  // The same, short enough for the booth card on a phone.
  const cardFrom = !from
    ? ""
    : fromId === PIN
      ? "your spot"
      : from.kind === "qr" && fromPlace
        ? fromPlace.name.replace(/^QR point, /, "")
        : fromLabel;
  const last = lastTo && lastTo !== toId && lastTo !== fromId ? (byId.get(lastTo) ?? null) : null;

  return (
    // Nothing may widen the page sideways on a phone (the map pans inside its own box).
    <main id="main" className="venue min-w-0 flex-1 overflow-x-clip bg-canvas text-ink" data-theme={theme ?? undefined}>
      {!online && <OfflineNotice renderedAt={renderedAt} />}
      <div className="flex flex-col md:grid md:h-[calc(100dvh-4rem)] md:grid-cols-[minmax(20rem,25rem)_1fr]">
        <aside aria-label="Venue guide" className="order-2 min-w-0 px-4 py-6 sm:px-6 md:order-none md:overflow-y-auto md:border-r md:border-line md:px-5">
          <WayfinderPanel
            places={places}
            fromValue={fromId === PIN ? PIN : (from?.id ?? "")}
            fromLabel={fromLabel}
            fromSet={!!from}
            hasPin={!!pin}
            onFromChange={chooseFrom}
            picking={picking}
            onTogglePicking={togglePicking}
            query={query}
            onQuery={(q) => {
              busy.current = true;
              setQuery(q);
            }}
            filter={filter}
            onFilter={setFilter}
            to={to}
            onChooseTo={chooseFromList}
            summary={summary}
            activeStep={activeStep}
            // Swapping makes the destination the start; a QR point, the entrance or a picked spot can't be a destination.
            canSwap={!!to && !!fromPlace && fromPlace.kind !== "qr" && fromPlace.kind !== "entrance"}
            onWalk={() => setWalkKey((k) => k + 1)}
            walked={walkKey > 0}
            onSwap={() => {
              if (!to || !fromPlace) return;
              setFromId(to.id);
              setToId(fromPlace.id);
              changed();
            }}
            onShowRoute={() => setFitKey((k) => k + 1)}
            onHelp={openTour}
          />
        </aside>
        <section ref={mapRef} aria-label="Venue map" data-tour="map" className="relative order-1 h-[58svh] min-h-[21rem] min-w-0 overflow-hidden scroll-mt-16 md:order-none md:h-auto md:min-h-0">
          {peek && (
            <BoothPeek key={peek.id} place={peek} from={cardFrom} onSetStart={() => setPicking(true)} onClose={() => setPeekHidden(peek.id)} />
          )}
          {picking && !touring && (
            <WhereAreYou places={places} last={last} onChoose={chooseFrom} onClose={() => setPicking(false)} onHeight={setAskInset} />
          )}
          {changedAt && <UpdatedNotice key={changedAt} />}
          <VenueMap
            places={places}
            fromPt={from?.anchor ?? null}
            to={to}
            pts={pts}
            steps={summary.steps}
            picking={picking}
            fitKey={fitKey}
            walkKey={walkKey}
            onWalk={() => setWalkKey((k) => k + 1)}
            onTogglePicking={togglePicking}
            onHelp={openTour}
            dark={dark}
            onToggleTheme={() => setTheme(dark ? "light" : "dark")}
            onActiveStep={setActiveStep}
            insetTop={peek ? PEEK_INSET : picking && !touring ? askInset : 0}
            onTapPlace={chooseTo}
            onPick={(pt) => {
              // Stand on the nearest walkable spot, not inside a booth or a wall.
              setPin(cellCenter(snap(pt)));
              chooseFrom(PIN);
            }}
          />
        </section>
      </div>
      {touring && <VenueTour ensureRoute={tourEnsureRoute} playWalk={() => setWalkKey((k) => k + 1)} onClose={tourClose} />}
    </main>
  );
}

// "Booths updated" for a few seconds after an admin's change reaches the map.
function UpdatedNotice() {
  const [shown, setShown] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setShown(false), 4000);
    return () => clearTimeout(t);
  }, []);
  return (
    <p
      role="status"
      className={cx(
        "pointer-events-none absolute bottom-3 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-md bg-blue px-4 py-2 text-sm font-semibold text-white transition-opacity duration-300 starting:opacity-0 md:bottom-16",
        !shown && "opacity-0"
      )}
    >
      Booths updated
    </p>
  );
}

// A thin strip over the page: directions still work, names may be out of date.
function OfflineNotice({ renderedAt }: { renderedAt: string }) {
  const saved = new Date(renderedAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  return (
    <p role="status" className="flex items-center justify-center gap-2 bg-gold px-4 py-2 text-center text-sm font-semibold text-black md:fixed md:bottom-3 md:left-1/2 md:z-30 md:-translate-x-1/2 md:rounded-md">
      <FaIcon icon={faWifi} className="h-3.5 w-3.5 shrink-0" />
      You&apos;re offline. Showing the map saved {saved}; directions still work.
    </p>
  );
}
