import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { adminRoute } from "@/lib/server/admin-auth";
import { describeError } from "@/lib/describe-error";
import { logActivity } from "@/lib/server/activity-log";

export const runtime = "nodejs";

const STATUSES = ["pending", "reviewing", "approved", "rejected"] as const;
const STATUS_WORD: Record<(typeof STATUSES)[number], string> = {
  pending: "pending review",
  reviewing: "in review",
  approved: "approved",
  rejected: "rejected",
};

const SUPER_ADMIN_FIELDS = ["passport_number", "passport_path", "press_card_path"];

const NOT_SET_UP =
  "Media accreditation isn't set up yet: run the media accreditation setup SQL in the Supabase SQL Editor.";

function isNotSetUp(error: { code?: string } | null): boolean {
  return ["PGRST205", "42P01"].includes(error?.code ?? "");
}

// Every admin can see the applications. Passport numbers and where the
// documents are stored only go to super admins.
export const GET = adminRoute(async (_req: NextRequest, _context, session) => {
  try {
    const { data, error } = await supabaseAdmin()
      .from("media_accreditations")
      .select("*")
      .order("created_at", { ascending: false });
    if (isNotSetUp(error)) return NextResponse.json({ error: NOT_SET_UP }, { status: 503 });
    if (error) throw error;
    const applications = (data ?? []).map((row) => {
      if (session.role === "super_admin") return row;
      const visible = { ...row };
      for (const key of SUPER_ADMIN_FIELDS) delete visible[key];
      return visible;
    });
    return NextResponse.json({ applications });
  } catch (err) {
    console.error(`List media accreditation applications failed: ${describeError(err)}`);
    return NextResponse.json({ error: "Couldn't load media accreditation applications." }, { status: 500 });
  }
});

// Super admins only.
export const PATCH = adminRoute(async (req: NextRequest, _context, session) => {
  let body: Record<string, unknown> | null = null;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const id = typeof body?.id === "string" ? body.id : "";
  const status = typeof body?.status === "string" ? body.status : "";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    return NextResponse.json({ error: "Missing or invalid application id." }, { status: 400 });
  }
  if (!(STATUSES as readonly string[]).includes(status)) {
    return NextResponse.json({ error: "Choose a valid review status." }, { status: 400 });
  }

  try {
    const { data, error } = await supabaseAdmin()
      .from("media_accreditations")
      .update({ status, updated_at: new Date().toISOString() })
      .eq("id", id)
      .select("id, name, status, updated_at")
      .maybeSingle();
    if (error) throw error;
    if (!data) return NextResponse.json({ error: "This application no longer exists." }, { status: 404 });
    await logActivity(
      session,
      {
        area: "media",
        action: "media.status_changed",
        summary: `marked ${data.name}'s media accreditation ${STATUS_WORD[status as (typeof STATUSES)[number]]}`,
        target: { type: "media_accreditation", id },
        details: { status },
      },
      req
    );
    return NextResponse.json({ application: { id: data.id, status: data.status, updated_at: data.updated_at } });
  } catch (err) {
    console.error(`Update media accreditation application ${id} failed: ${describeError(err)}`);
    return NextResponse.json({ error: "Couldn't update the application. Try again." }, { status: 500 });
  }
}, { superAdmin: true });
