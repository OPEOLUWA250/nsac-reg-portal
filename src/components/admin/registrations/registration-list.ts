import { isPaymentReversed, type Attendee } from "@/lib/types";

// What the dashboard shows: the counts at the top, and who matches the
// search and filters, in what order.

export type Sort = "newest" | "oldest" | "number" | "name";

export interface Filters {
  search: string;
  payment: "all" | "paid" | "walk_in" | "pending" | "reversed"; // reversed: refunded or disputed
  ticket: string; // "all" | ticket id
  role: string; // "all" | role
  checkin: "all" | "in" | "out";
  letter: boolean; // only people needing an invitation letter
}

function matchesPayment(a: Attendee, wanted: Filters["payment"]): boolean {
  if (wanted === "all") return true;
  if (wanted === "walk_in") return a.source === "walk_in";
  if (wanted === "reversed") return isPaymentReversed(a);
  return a.payment_status === wanted;
}

export const NO_FILTERS: Filters = { search: "", payment: "all", ticket: "all", role: "all", checkin: "all", letter: false };

export const isFiltered = (filters: Filters) => JSON.stringify(filters) !== JSON.stringify(NO_FILTERS);

export function registrationStats(list: Attendee[]) {
  const paid = list.filter((a) => a.payment_status === "paid");
  const revenueCents = paid.reduce((sum, a) => sum + (a.amount_cents ?? 0), 0);
  const dayAgo = Date.now() - 24 * 3600_000;
  return {
    total: list.length,
    newToday: list.filter((a) => new Date(a.created_at).getTime() > dayAgo).length,
    paid: paid.length,
    revenueCents,
    currency: paid[0]?.currency ?? "eur",
    pending: list.filter((a) => a.payment_status === "pending").length,
    walkIns: list.filter((a) => a.source === "walk_in").length,
    reversed: list.filter(isPaymentReversed).length,
    perTicket: list.reduce<Record<string, number>>((acc, a) => {
      if (a.ticket_type) acc[a.ticket_type] = (acc[a.ticket_type] ?? 0) + 1;
      return acc;
    }, {}),
    checkedIn: list.filter((a) => a.checked_in).length,
    letters: list.filter((a) => a.needs_invitation_letter).length,
    lettersNoPassport: list.filter((a) => a.needs_invitation_letter && !a.passport_path).length,
  };
}

export type RegistrationStats = ReturnType<typeof registrationStats>;

/** The people matching the filters, sorted. */
export function filterRegistrations(attendees: Attendee[], filters: Filters, sort: Sort): Attendee[] {
  const q = filters.search.trim().toLowerCase();
  const list = attendees.filter((a) => {
    if (!matchesPayment(a, filters.payment)) return false;
    if (filters.ticket !== "all" && a.ticket_type !== filters.ticket) return false;
    if (filters.role !== "all" && a.role !== filters.role) return false;
    if (filters.checkin === "in" && !a.checked_in) return false;
    if (filters.checkin === "out" && a.checked_in) return false;
    if (filters.letter && !a.needs_invitation_letter) return false;
    // "134" or "#134" finds registration 134 (and anything else containing 134).
    const number = /^#?\d+$/.test(q) ? Number(q.replace("#", "")) : null;
    if (q && !(number !== null && a.registration_number === number)) {
      const haystack = [a.full_name, a.email, a.organization, a.job_title, a.phone, a.nationality, a.id.slice(0, 8)]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });
  return list.sort((x, y) => {
    if (sort === "name") return x.full_name.localeCompare(y.full_name);
    // 1, 2, 3..., then those still awaiting payment (no number yet).
    if (sort === "number") return (x.registration_number ?? Infinity) - (y.registration_number ?? Infinity) || x.created_at.localeCompare(y.created_at);
    const diff = new Date(x.created_at).getTime() - new Date(y.created_at).getTime();
    return sort === "oldest" ? diff : -diff;
  });
}
