# Venue wayfinder

The venue map at `/venue`: booths, rooms and registration desks for NSAC 2027
in Dakar, with walking directions. Built from the approved prototype
(`wayfinder-reference.html` in this folder) and the draft floor plan
(`Floorplan-2027.pdf`).

## Where things are

| What | File |
| --- | --- |
| Rooms, doors, booths, desks, AC units, tables, QR points | `src/lib/venue/data.ts` |
| Places list (adds exhibitor names to booths) | `src/lib/venue/places.ts` |
| Walking grid, A* route, smoothing | `src/lib/venue/pathfinding.ts` (grid built off the main thread by `grid.worker.ts`) |
| Turn-by-turn steps | `src/lib/venue/directions.ts` |
| `?from=` / `?to=` in the address | `src/lib/venue/params.ts` |
| Booth assignments (Supabase) and the admin editor | `src/lib/server/booth-assignments.ts`, `src/app/api/admin/booths/route.ts`, `src/components/admin/BoothsPanel.tsx` |
| The page | `src/app/venue/page.tsx`, `src/components/venue/*` |
| Printable QR stickers (staff) | `src/app/admin/venue-stickers/page.tsx`, at `/admin/venue-stickers` |
| "How to use the venue guide" tour | `src/components/venue/VenueTour.tsx` (steps point at elements with `data-tour`) |
| "Where are you now?" card | `src/components/venue/WhereAreYou.tsx` |

Tests: `npx vitest run src/lib/venue`.

**Hidden on the live site since 2026-12-09.** `VENUE_PUBLISHED` in
`src/lib/venue/visibility.ts` is `false`: no "Floor Plan" link, and `/venue`
answers "not found" (localhost still shows it). Booths can still be assigned in
the admin. To publish: set it to `true` and push.

## Links

- `/venue?from=Q3`: start at a QR point (what the stickers link to). QR points
  aren't drawn on the map: visitors set where they are with "Set where you
  are" on the map (or Pick on map), by dragging the person, or from the list.
- `/venue?tour=1`: opens "How to use the venue guide". It also opens by
  itself on a visitor's first visit (once per browser, remembered in
  localStorage as `nsac-venue-tour-seen`), except on a shared route (`?to=`)
  or if they start using the page first. The map's ? button and the button
  under the title open it any time.
- `/venue?to=W-S4`: a booth as the destination; the map asks where you are.
- `/venue?from=IN&to=W-S4`: from the main entrance.
- `/venue?from=Q1&to=E-L2`: both.

Codes ignore case and the hyphen (`ws4` works). Rooms and desks work by code
too (`NR`, `RG1`). Unknown codes are ignored.

## Where you are

Nothing is assumed: the start is empty until the visitor gives it. The first
time they choose a destination without one, the map shows "Where are you
now?": tap the spot on the map (exact), type the booth next to them, "At the
entrance", or "At W-S4" (the previous destination, where they probably are
now). If they close it, it isn't shown again by itself; the route card and
the booth card offer "Set where you are" / "Set it" instead.

## Assign a booth to an exhibitor

In the admin: **Venue booths** (`/admin/booths`). Any admin can do it.

1. Click the booth on the plan, or find it in the list (search by booth,
   company or room; filter Assigned or Free).
2. Choose the status:
   - **Sold**: confirmed. The company's name shows on the public map.
   - **Reserved**: on hold for a company. The public map shows the booth
     hatched and labelled "Reserved", without the name (the name never leaves
     the server), so unconfirmed deals aren't announced.
3. Fill in the company (required), and optionally the sector, website and
   "About the company" (up to 280 characters). Save.
4. The public map shows it on its next page load: on the booth, in search, in
   the Exhibitors A–Z list and in the directions ("Arrive at Sahel Orbital
   (W-S4) on your left"). The admin page records who changed it and when.

When a visitor picks a sold booth (on the map or in a list), the company's
card shows above the route: name, sector, booth and room, the "About" text and
a button to their website. Any booth they pick also gets a short card over
the top of the map (the route is fitted below it): the company with "More" for
a sold booth, otherwise its size, room and "Reserved" or "Not yet assigned".

Built for thousands of visitors at once on the free Vercel and Supabase
plans: the page and the public booth list (`/api/venue/booths`, reserved
booths without the company) are each one shared copy on Vercel's CDN, made
again every 10 minutes and straight after Save or "Free this booth". Anyone
opening the map sees a change at once; maps already open pick it up within
about 10 minutes, or when someone comes back to the tab (a "Booths updated"
note shows briefly), no reload needed. There is no live connection per
visitor: Supabase's free plan allows only 200 at a time, and Vercel counts
every request against a monthly allowance. See `src/lib/venue/live.ts`.

The table is read by the server only (service role). Don't add a public
read policy to `booth_assignments`: it would expose reserved companies.

Visitors find confirmed companies under **Exhibitors A–Z** on the venue map:
every sold booth, by company name, with a heading per letter.

"Free this booth" takes the company off the map. The QR sticker sheet is
linked from the same page.

Behind it is the `booth_assignments` table in Supabase (one row per assigned
booth, keyed by the code on the plan). It is created once with the setup SQL
from the build notes; until then the admin page says so, and the public map
shows every booth as "not yet assigned".

## Offline

Once a phone has opened `/venue` with signal, the map keeps working without
it, including a QR sticker scanned with no signal (`?from=Q3` is read from the
address bar). A gold strip says it's offline and when the saved map is from.
Routes and directions need no connection. Booth names are as of that save.

It's a small service worker, `public/venue-sw.js`, registered by the venue
page only (scope `/venue`), in production builds only:

- the page: network first (4 s timeout), the saved copy otherwise;
- its files (scripts, fonts, logos): saved after each visit, served from the
  save; each save replaces the last, so old builds don't pile up.

To throw every saved copy away (e.g. after a bad deploy), bump `VERSION` at
the top of `venue-sw.js`. Test it with `next build && next start`, then
DevTools → Network → Offline; development mode doesn't register it.

## Move a door

Each room in `ZONES` (`data.ts`) has `doors: [{ side, a, b }]`:

- `side`: the wall, `t` top, `b` bottom, `l` left or `r` right.
- `a`, `b`: where the gap starts and ends along that wall, in map units (x for
  top and bottom walls, y for left and right walls). 1 unit is about 0.3 m.

A doorway between two rooms needs a matching gap in both rooms' walls (for
example the Main Entrance top wall and the Registration Foyer bottom wall).
Run the tests afterwards: they check every booth is still reachable.

The door between the Main Entrance and the Registration Foyer, and the way in
from outside, are assumptions (central openings). Check them against the final
plan.

## Add toilets, catering, exits and other facilities

Add an entry to `FACILITIES` in `data.ts`:

```ts
{ id: "wc-west", code: "WC1", name: "Toilets (west)", category: "toilets", area: "West Room", anchor: [8, 60] },
```

`category` is one of `registration`, `toilets`, `catering`, `exit`, `prayer`,
`media`, `info` or `medical`; it picks the icon on the map. `anchor` is where
routes end. Without a `rect` the map shows the icon at the anchor; with one, it
draws the outline and nobody walks through it. Facilities appear in search,
under the Facilities filter and in the "You are at" list on their own.

## Known gaps in the draft plan

Kept as drawn, not silently fixed:

- The North Room label says 20 booths; the drawing has 22. The plan's legend
  totals don't add up. We use the 66 drawn: 24 × 4×3 m, 38 × 3×3 m, 4 × 6×6 m.
- The entrance booths are labelled Booth 1, Booth 1, Booth 2, Booth 3. We use
  M-1 to M-4.
- No toilets, catering, exits, prayer room or media area yet.
