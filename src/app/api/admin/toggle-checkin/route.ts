import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { adminRoute } from "@/lib/server/admin-auth";
import { logActivity } from "@/lib/server/activity-log";
import { dashboardAttendee } from "@/lib/server/dashboard-attendee";
import { hasValidTicket, type Attendee } from "@/lib/types";

export const runtime = "nodejs";

// Manual override for edge cases (attendee lost their QR, staff verifies
// identity by hand, or an accidental scan needs undoing).
// Super admins only; other admins check people in with the scanner.
export const POST = adminRoute(async (req: NextRequest, _context, session) => {
  const { id, checkedIn } = await req.json();
  if (!id || typeof id !== "string" || typeof checkedIn !== "boolean") {
    return NextResponse.json({ error: "missing id/checkedIn" }, { status: 400 });
  }

  const supabase = supabaseAdmin();
  if (checkedIn) {
    // The same rule as the scanner: no valid ticket, no entry.
    const { data: current } = await supabase.from("attendees").select("payment_status").eq("id", id).maybeSingle();
    if (!current) return NextResponse.json({ error: "This registration no longer exists." }, { status: 404 });
    if (!hasValidTicket(current as Pick<Attendee, "payment_status">)) {
      return NextResponse.json({ error: "They don't have a paid ticket, so they can't be checked in." }, { status: 409 });
    }
  }

  const update = checkedIn
    ? {
        checked_in: true,
        checked_in_at: new Date().toISOString(),
        checked_in_station: "Manual (Admin)",
      }
    : { checked_in: false, checked_in_at: null, checked_in_station: null };

  const { data: attendee, error } = await supabase
    .from("attendees")
    .update(update)
    .eq("id", id)
    .select()
    .single();

  if (error || !attendee) {
    console.error("Toggle check-in error", error);
    return NextResponse.json({ error: "database error" }, { status: 500 });
  }

  await logActivity(
    session,
    {
      area: "check_in",
      action: checkedIn ? "checkin.manual" : "checkin.undone",
      summary: checkedIn ? `checked in ${attendee.full_name} by hand` : `undid ${attendee.full_name}'s check-in`,
      target: { type: "attendee", id },
    },
    req
  );
  return NextResponse.json({ ok: true, attendee: dashboardAttendee(attendee, session.role) });
}, { superAdmin: true });
