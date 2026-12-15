import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { adminRoute } from "@/lib/server/admin-auth";
import { describeError } from "@/lib/describe-error";
import { sendCategoryChangeNotice } from "@/lib/attendee-service";
import { ATTENDEE_ROLES, isAttendeeRole, type Attendee } from "@/lib/types";
import { logActivity } from "@/lib/server/activity-log";
import { dashboardAttendee } from "@/lib/server/dashboard-attendee";
import { roleLabel } from "@/lib/role-style";

export const runtime = "nodejs";

// Every admin can see the list (and download it from the dashboard).
export const GET = adminRoute(async (_req: NextRequest, _context, session) => {
  const supabase = supabaseAdmin();
  const { data: attendees, error } = await supabase
    .from("attendees")
    .select("*")
    .order("full_name", { ascending: true });

  if (error) {
    console.error("List attendees error", error);
    return NextResponse.json({ error: "database error" }, { status: 500 });
  }

  return NextResponse.json(
    { attendees: (attendees as Attendee[]).map((a) => dashboardAttendee(a, session.role)) },
    { headers: { "Cache-Control": "private, no-store" } }
  );
});

// PATCH /api/admin/attendees  { id, role, notify }
// Changes someone's registration category, e.g. makes them a VIP (VIP
// isn't offered on the public form). With `notify`, emails them their new
// category when their ticket is valid. Their QR code doesn't change, and
// the badge shows the new category.
// Super admins only, like every change to a registration.
export const PATCH = adminRoute(async (req: NextRequest, _context, session) => {
  const isSuper = session.role === "super_admin";
  const body = await req.json().catch(() => null);
  const id = typeof body?.id === "string" ? body.id : "";
  const role = typeof body?.role === "string" ? body.role.trim().toLowerCase() : "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    return NextResponse.json({ error: "Missing registration id." }, { status: 400 });
  }
  if (!isAttendeeRole(role)) {
    return NextResponse.json({ error: `Unknown category. Use one of: ${ATTENDEE_ROLES.join(", ")}.` }, { status: 400 });
  }
  const superOnly = NextResponse.json({ error: "Only super admins can make someone a VIP or remove VIP." }, { status: 403 });
  if (role === "vip" && !isSuper) return superOnly;

  try {
    // Only the request that actually changes the role goes on to email, so
    // two admins clicking at once don't send two emails. Other admins
    // can't change a VIP's category either.
    let query = supabaseAdmin().from("attendees").update({ role }).eq("id", id).neq("role", role);
    if (!isSuper) query = query.neq("role", "vip");
    const { data: updated, error } = await query.select().maybeSingle();
    if (error) throw error;

    if (!updated) {
      const { data: current, error: readError } = await supabaseAdmin().from("attendees").select("*").eq("id", id).maybeSingle();
      if (readError) throw readError;
      if (!current) return NextResponse.json({ error: "This registration no longer exists." }, { status: 404 });
      if (current.role === "vip" && role !== "vip" && !isSuper) return superOnly;
      return NextResponse.json({ attendee: dashboardAttendee(current, session.role), changed: false, emailed: false });
    }

    const attendee = updated as Attendee;
    const emailed = body?.notify === true ? await sendCategoryChangeNotice(attendee) : false;
    await logActivity(
      session,
      {
        area: "registrations",
        action: "attendee.category_changed",
        summary: `changed ${attendee.full_name}'s category to ${roleLabel(role)}${emailed ? ", and emailed them" : ""}`,
        target: { type: "attendee", id },
        details: { role, emailed },
      },
      req
    );
    return NextResponse.json({ attendee: dashboardAttendee(attendee, session.role), changed: true, emailed });
  } catch (err) {
    console.error(`Change category failed for ${id}: ${describeError(err)}`);
    return NextResponse.json({ error: "Couldn't change the category. Try again." }, { status: 500 });
  }
}, { superAdmin: true });

// DELETE /api/admin/attendees?id=<uuid>          one registration
// DELETE /api/admin/attendees?all=1&confirm=DELETE every registration
// Super admins only. Also deletes their passport files. Stripe payments are
// not refunded (do that in the Stripe dashboard). This can't be undone.
export const DELETE = adminRoute(async (req: NextRequest, _context, session) => {
  const id = req.nextUrl.searchParams.get("id");
  const all = req.nextUrl.searchParams.get("all") === "1";
  if (all && req.nextUrl.searchParams.get("confirm") !== "DELETE") {
    return NextResponse.json({ error: "Type DELETE to confirm deleting every registration." }, { status: 400 });
  }
  if (!all && !(id && /^[0-9a-f-]{36}$/i.test(id))) {
    return NextResponse.json({ error: "Missing registration id." }, { status: 400 });
  }

  const supabase = supabaseAdmin();
  try {
    let query = supabase.from("attendees").select("id, full_name, email, passport_path");
    if (!all) query = query.eq("id", id!);
    const { data: rows, error } = await query;
    if (error) throw error;

    const passports = (rows ?? []).map((r) => r.passport_path).filter((p): p is string => Boolean(p));
    if (passports.length) {
      const { error: storageError } = await supabase.storage.from("passports").remove(passports);
      if (storageError) console.error(`Couldn't delete passport files: ${storageError.message}`);
    }

    const ids = (rows ?? []).map((r) => r.id);
    if (ids.length) {
      const { error: deleteError } = await supabase.from("attendees").delete().in("id", ids);
      if (deleteError) throw deleteError;
      const one = rows?.length === 1 && !all ? rows[0] : null;
      await logActivity(
        session,
        {
          area: "registrations",
          action: all ? "attendee.deleted_all" : "attendee.deleted",
          summary: one ? `deleted ${one.full_name}'s registration (${one.email})` : `deleted every registration (${ids.length})`,
          target: one ? { type: "attendee", id: one.id } : undefined,
          details: { count: ids.length },
        },
        req
      );
    }
    return NextResponse.json({ deleted: ids.length });
  } catch (err) {
    console.error(`Delete registrations failed: ${describeError(err)}`);
    return NextResponse.json({ error: "Couldn't delete. Try again." }, { status: 500 });
  }
}, { superAdmin: true });
