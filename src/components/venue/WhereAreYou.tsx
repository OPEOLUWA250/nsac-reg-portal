"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { faDoorOpen, faLocationDot, faXmark } from "@fortawesome/free-solid-svg-icons";
import FaIcon from "@/components/FaIcon";
import { buttonClass, cx, inputClass } from "@/components/ui";
import { BOOTH_FILL } from "@/components/venue/VenueMap";
import { searchPlaces } from "@/components/venue/WayfinderPanel";
import type { Place } from "@/lib/venue/places";

// "Where are you now?", over the map while the visitor sets their position.
// No start is assumed: the page asks by itself the first time someone chooses
// where to go. The exact way is to tap the spot on the map; the quick ways are
// the number on the booth beside you, the entrance, or the place you were last
// heading to (you're probably standing there now).

export default function WhereAreYou({
  places,
  last,
  onChoose,
  onClose,
  onHeight,
}: {
  places: Place[];
  /** The previous destination, offered as "At W-S4". */
  last: Place | null;
  onChoose: (id: string) => void;
  onClose: () => void;
  /** The card's height when it opens, so the map keeps clear of it. */
  onHeight: (px: number) => void;
}) {
  const [q, setQ] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  const matches = useMemo(() => (q.trim() ? searchPlaces(places, q, "all").slice(0, 3) : []), [places, q]);

  useLayoutEffect(() => {
    if (ref.current) onHeight(ref.current.offsetHeight + 12);
    // Measured once: results appearing while typing shouldn't move the map.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      ref={ref}
      role="region"
      aria-label="Where are you now?"
      className="absolute left-3 top-3 z-10 w-[calc(100%-5.5rem)] max-w-sm rounded-lg border border-line border-t-4 border-t-gold bg-surface p-3 transition-[opacity,translate] duration-200 starting:-translate-y-1 starting:opacity-0"
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Close"
        className="absolute right-1 top-1 inline-flex h-11 w-11 items-center justify-center rounded-md text-ink-3 transition-colors duration-150 hover:bg-subtle hover:text-ink"
      >
        <FaIcon icon={faXmark} />
      </button>
      <p className="pr-10 font-display text-base font-bold text-blue">Where are you now?</p>
      <p className="pr-10 text-sm text-ink-2">Tap the map where you&apos;re standing.</p>

      <label htmlFor="venue-near" className="sr-only">
        Or type the number of the booth next to you
      </label>
      <input
        id="venue-near"
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && matches[0]) {
            e.preventDefault();
            onChoose(matches[0].id);
          }
        }}
        placeholder="Or type the booth next to you"
        autoComplete="off"
        spellCheck={false}
        enterKeyHint="go"
        className={inputClass(false, "mt-2")}
      />
      {q.trim() !== "" && (
        <ul aria-label="Matches" className="mt-1.5 divide-y divide-line rounded-md border border-line">
          {matches.length ? (
            matches.map((x) => (
              <li key={x.id}>
                <button
                  type="button"
                  onClick={() => onChoose(x.id)}
                  className="flex min-h-11 w-full items-center gap-2.5 px-2.5 py-1.5 text-left text-sm transition-colors duration-150 hover:bg-subtle"
                >
                  <span
                    className={cx(
                      "w-12 shrink-0 rounded-sm py-0.5 text-center text-xs font-bold tabular-nums",
                      x.kind === "booth" ? "text-[var(--map-booth-ink)]" : "bg-subtle text-ink"
                    )}
                    style={x.kind === "booth" ? { background: BOOTH_FILL[x.size!] } : undefined}
                  >
                    {x.code}
                  </span>
                  <span className="min-w-0 truncate font-semibold text-ink">{x.name}</span>
                </button>
              </li>
            ))
          ) : (
            <li className="px-2.5 py-2 text-sm text-ink-3">No booth or room with that number. Check the sign on the stand.</li>
          )}
        </ul>
      )}

      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" onClick={() => onChoose("entrance")} className={buttonClass("outline", "sm")}>
          <FaIcon icon={faDoorOpen} />
          At the entrance
        </button>
        {last && (
          <button type="button" onClick={() => onChoose(last.id)} className={buttonClass("outline", "sm", "max-w-full")}>
            <FaIcon icon={faLocationDot} />
            <span className="truncate">At {last.kind === "booth" ? last.code : last.name}</span>
            <span className="sr-only">, where you were heading</span>
          </button>
        )}
      </div>
    </div>
  );
}
