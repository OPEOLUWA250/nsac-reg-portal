"use client";

import { faArrowUpRightFromSquare, faChevronDown, faLocationCrosshairs, faXmark } from "@fortawesome/free-solid-svg-icons";
import FaIcon from "@/components/FaIcon";
import { Card, buttonClass, cx } from "@/components/ui";
import { BOOTH_FILL } from "@/components/venue/VenueMap";
import { BOOTH_SIZE_LABEL, ZONES } from "@/lib/venue/data";
import type { Place } from "@/lib/venue/places";

// Who is at a sold booth: shown in the panel when it's the destination. Any
// booth you're going to also gets a short card over the map (BoothPeek).

export const EXHIBITOR_CARD_ID = "venue-exhibitor";

const ROOM_NAME = Object.fromEntries(ZONES.map((z) => [z.id, z.name])) as Record<string, string>;

/** "https://www.sahelorbital.com/en" -> "sahelorbital.com". */
export function siteName(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

function BoothBadge({ place: x }: { place: Place }) {
  return (
    <span className="rounded-sm px-2 py-0.5 text-xs font-bold tabular-nums text-[var(--map-booth-ink)]" style={{ background: BOOTH_FILL[x.size!] }}>
      {x.code}
    </span>
  );
}

function WebsiteLink({ url, className }: { url: string; className?: string }) {
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className={className}>
      <FaIcon icon={faArrowUpRightFromSquare} className="h-3.5 w-3.5" />
      {siteName(url)}
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}

export default function ExhibitorCard({ place: x }: { place: Place }) {
  return (
    <Card id={EXHIBITOR_CARD_ID} aria-labelledby="venue-exhibitor-name" className="scroll-mt-20 space-y-3 border-t-4 border-t-gold p-4">
      <div className="flex flex-wrap items-center gap-2 text-sm text-ink-3">
        <BoothBadge place={x} />
        <span>
          {BOOTH_SIZE_LABEL[x.size!]} booth · {ROOM_NAME[x.room!]}
        </span>
      </div>
      <div className="space-y-0.5">
        <h2 id="venue-exhibitor-name" className="font-display text-xl font-bold leading-tight text-blue">
          {x.name}
        </h2>
        {x.sector && <p className="text-sm font-semibold text-ink-2">{x.sector}</p>}
      </div>
      {x.description && <p className="text-sm text-ink-2">{x.description}</p>}
      {x.website && <WebsiteLink url={x.website} className={buttonClass("outline", "sm", "max-w-full")} />}
    </Card>
  );
}

/**
 * The card over the map for the booth you're going to, at every screen size:
 * the company and a way to its full card for a sold booth, otherwise the
 * booth's size, room and whether it's reserved or free. Below that, where the
 * route starts, with a way to change it: people often tap the booth first.
 */
export function BoothPeek({
  place: x,
  from,
  onSetStart,
  onClose,
}: {
  place: Place;
  /** Where the route starts, e.g. "Main entrance door"; "" while not set. */
  from: string;
  onSetStart: () => void;
  onClose: () => void;
}) {
  const more = !!(x.assigned && (x.description || x.website));
  const where = `${BOOTH_SIZE_LABEL[x.size!]} booth · ${ROOM_NAME[x.room!]}`;
  const line = x.assigned ? (x.sector ?? where) : `${where} · ${x.status === "reserved" ? "Reserved" : "Not yet assigned"}`;
  return (
    <div
      role="region"
      aria-label={`Booth ${x.code}`}
      className={cx(
        "absolute left-3 top-3 z-10 w-[calc(100%-5.5rem)] max-w-sm rounded-lg border border-line border-t-4 bg-surface p-3 pr-11 transition-[opacity,translate] duration-200 starting:-translate-y-1 starting:opacity-0",
        x.assigned ? "border-t-gold" : "border-t-line-strong"
      )}
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Hide booth card"
        className="absolute right-1 top-1 inline-flex h-11 w-11 items-center justify-center rounded-md text-ink-3 transition-colors duration-150 hover:bg-subtle hover:text-ink"
      >
        <FaIcon icon={faXmark} />
      </button>
      <div className="flex items-center gap-2">
        <BoothBadge place={x} />
        <p className="min-w-0 truncate font-display text-base font-bold text-blue">{x.assigned ? x.name : `Booth ${x.code}`}</p>
      </div>
      <div className="mt-0.5 flex min-h-9 items-center gap-3 text-sm">
        <span className="min-w-0 truncate text-ink-3">{line}</span>
        {more && (
          <button
            type="button"
            onClick={() =>
              document
                .getElementById(EXHIBITOR_CARD_ID)
                ?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" })
            }
            className="inline-flex min-h-9 shrink-0 items-center gap-1.5 font-semibold text-blue underline underline-offset-2"
          >
            More<span className="sr-only"> about {x.name}</span>
            <FaIcon icon={faChevronDown} className="h-3 w-3" />
          </button>
        )}
      </div>
      <div className="flex min-h-9 items-center gap-3 border-t border-line pt-1 text-sm">
        <span className="min-w-0 truncate text-ink-3">
          {from ? (
            <>
              From <span className="font-semibold text-ink">{from}</span>
            </>
          ) : (
            "Where are you now?"
          )}
        </span>
        <button
          type="button"
          onClick={onSetStart}
          className="inline-flex min-h-9 shrink-0 items-center gap-1.5 font-semibold text-blue underline underline-offset-2"
        >
          <FaIcon icon={faLocationCrosshairs} className="h-3.5 w-3.5" />
          {from ? "Change" : "Set it"}
          <span className="sr-only"> where you are starting from</span>
        </button>
      </div>
    </div>
  );
}
