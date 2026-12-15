import "server-only";
import type { Attendee } from "@/lib/types";
import type { AdminRole } from "@/lib/server/admin-roles";

/**
 * A registration as the dashboard receives it. It never includes unique_code:
 * that is what the entry QR code holds, so with it anyone could make a working
 * copy of someone's ticket. Ordinary admins also don't get the Stripe checkout
 * id, which opens the ticket itself (/api/ticket).
 */
export function dashboardAttendee(attendee: Attendee, role: AdminRole): Omit<Attendee, "unique_code"> {
  const shown: Partial<Attendee> & { raw_payload?: unknown } = { ...attendee };
  delete shown.unique_code;
  delete shown.raw_payload;
  if (role !== "super_admin") shown.stripe_session_id = null;
  return shown as Omit<Attendee, "unique_code">;
}
