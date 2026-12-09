// The public floor plan (/venue) is hidden on the live site for now: no
// "Floor Plan" link in the header or menu, and the page answers "not found".
// Nothing is removed: booths can still be assigned in the admin, and the page
// still works on localhost (npm run dev) for building and testing.
//
// To publish it again: set VENUE_PUBLISHED to true and push.
export const VENUE_PUBLISHED = false;

/** Whether /venue, and the links to it, are shown on this copy of the site. */
export const VENUE_VISIBLE = VENUE_PUBLISHED || process.env.NODE_ENV === "development";
