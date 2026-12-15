import { NextRequest, NextResponse } from "next/server";
import { adminAuthClient } from "@/lib/server/admin-auth";
import { findInvitation, NO_INVITATION } from "@/lib/server/admin-invitation";
import { adminActivityCookie } from "@/lib/server/admin-idle";
import { clientIp, withinLimit } from "@/lib/server/rate-limit";
import { logActivity } from "@/lib/server/activity-log";
import { passwordProblem } from "@/lib/admin-password";
import { supabaseAdmin } from "@/lib/supabase-admin";

export const runtime = "nodejs";

// POST /api/auth/welcome { id, token, password }
// A new admin sets their password from the link in their invitation email
// (src/lib/server/admin-invitation.ts), and is signed in. The link stops
// working in the same step.
export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) ?? {};
  const password = typeof body.password === "string" ? body.password : "";
  const problem = passwordProblem(password);
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });

  try {
    if (!(await withinLimit("welcome-ip", clientIp(req), 10, 15 * 60))) {
      return NextResponse.json({ error: "Too many attempts. Wait 15 minutes and try again." }, { status: 429 });
    }
    const invitation = await findInvitation(body.id, body.token);
    if (!invitation) {
      return NextResponse.json(
        { error: "This link has expired or was already used. If you've set a password, sign in with it. Otherwise ask the person who added you for a new password." },
        { status: 410 }
      );
    }
    const { id, email, role } = invitation;

    const { error } = await supabaseAdmin().auth.admin.updateUserById(id, {
      password,
      app_metadata: { must_change_password: false, ...NO_INVITATION },
    });
    if (error) {
      console.warn(`Setting the first password failed for ${email}: ${error.message}`);
      return error.code === "weak_password"
        ? NextResponse.json({ error: "That password is too easy to guess. Choose another." }, { status: 400 })
        : NextResponse.json({ error: "Couldn't save the password. Try again." }, { status: 500 });
    }
    await logActivity({ email, role }, { area: "sign_in", action: "invitation.accepted", summary: "set their password from the invitation email" }, req);

    // Their password is saved either way: if this fails they sign in themselves.
    const signedIn = await signIn(email, password);
    const response = NextResponse.json({ ok: true, signedIn });
    if (signedIn) response.cookies.set(adminActivityCookie(Date.now()));
    return response;
  } catch (err) {
    console.error(`Invitation failed: ${err instanceof Error ? err.message : String(err)}`);
    return NextResponse.json({ error: "Couldn't save the password. Try again." }, { status: 500 });
  }
}

async function signIn(email: string, password: string): Promise<boolean> {
  try {
    const client = await adminAuthClient();
    const result = await client?.auth.signInWithPassword({ email, password });
    return Boolean(result && !result.error);
  } catch {
    return false;
  }
}
