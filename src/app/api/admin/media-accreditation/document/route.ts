import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { adminRoute } from "@/lib/server/admin-auth";
import { describeError } from "@/lib/describe-error";
import { logActivity } from "@/lib/server/activity-log";

export const runtime = "nodejs";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const GET = adminRoute(async (req: NextRequest, _context, session) => {
  const id = req.nextUrl.searchParams.get("id") ?? "";
  const type = req.nextUrl.searchParams.get("type");
  if (!UUID_RE.test(id) || (type !== "press-card" && type !== "passport")) {
    return NextResponse.json({ error: "Missing or invalid document." }, { status: 400 });
  }

  try {
    const { data: application, error: readError } = await supabaseAdmin()
      .from("media_accreditations")
      .select("name, press_card_path, passport_path")
      .eq("id", id)
      .maybeSingle();
    if (readError) throw readError;
    const path = type === "press-card" ? application?.press_card_path : application?.passport_path;
    if (typeof path !== "string" || !path.startsWith(`${id}/`)) {
      return NextResponse.json({ error: "Document not found." }, { status: 404 });
    }

    const { data, error } = await supabaseAdmin()
      .storage
      .from("media-accreditation")
      .createSignedUrl(path, 300, { download: path.split("/").pop() });
    if (error || !data) throw error ?? new Error("No signed document link returned");
    await logActivity(
      session,
      {
        area: "media",
        action: type === "passport" ? "media.passport_opened" : "media.press_card_opened",
        summary: `opened ${application?.name ?? "someone"}'s ${type === "passport" ? "passport" : "press card"} (media accreditation)`,
        target: { type: "media_accreditation", id },
      },
      req
    );
    return NextResponse.redirect(data.signedUrl, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (err) {
    console.error(`Create media accreditation document link failed for ${id}: ${describeError(err)}`);
    return NextResponse.json({ error: "Couldn't open the document. Try again." }, { status: 500 });
  }
}, { superAdmin: true });
