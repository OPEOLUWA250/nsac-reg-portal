import "server-only";
import crypto from "node:crypto";
import type { User } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { resolveAdminRole, type AdminRole } from "@/lib/server/admin-roles";

// The "Set my password" link emailed to a new admin:
// /admin/welcome?id=<user id>&token=<random>. Only a hash of the token is
// kept, in the account's app_metadata (which only the server can write).
//
// It works for INVITATION_DAYS, until a password is set any way (this link,
// a temporary password, "Forgot your password?"), or until a super admin
// gives them a new temporary password. Opening the link doesn't use it up,
// since mail scanners open links too: only saving a password does.

export const INVITATION_DAYS = 7;
const KEY = "admin_invitation";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TOKEN = /^[\w-]{43}$/;

interface Stored {
  hash: string;
  expires_at: string;
}

const hash = (token: string) => crypto.createHash("sha256").update(token).digest("hex");

/** A new link's token, and what to store on the account for it. */
export function newInvitation(now = Date.now()): { token: string; expiresAt: string; metadata: Record<string, Stored> } {
  const token = crypto.randomBytes(32).toString("base64url");
  const expiresAt = new Date(now + INVITATION_DAYS * 24 * 60 * 60_000).toISOString();
  return { token, expiresAt, metadata: { [KEY]: { hash: hash(token), expires_at: expiresAt } } };
}

/** Merge into app_metadata so a link already sent stops working (Supabase drops keys set to null). */
export const NO_INVITATION = { [KEY]: null };

export function invitationUrl(baseUrl: string, userId: string, token: string): string {
  return `${baseUrl}/admin/welcome?id=${userId}&token=${token}`;
}

function stored(user: Pick<User, "app_metadata"> | null | undefined): Stored | null {
  const value = user?.app_metadata?.[KEY] as Partial<Stored> | null | undefined;
  return typeof value?.hash === "string" && typeof value.expires_at === "string" ? (value as Stored) : null;
}

/** For the Admins page: is an invitation still waiting for them? */
export function invitationState(user: Pick<User, "app_metadata"> | undefined, now = Date.now()): "sent" | "expired" | null {
  const invitation = stored(user);
  if (!invitation || user?.app_metadata?.must_change_password !== true) return null;
  return Date.parse(invitation.expires_at) > now ? "sent" : "expired";
}

/** Who a link is for, or null when it isn't one of ours, has expired, or was used. */
export async function findInvitation(id: unknown, token: unknown): Promise<{ id: string; email: string; role: AdminRole } | null> {
  if (typeof id !== "string" || !UUID.test(id) || typeof token !== "string" || !TOKEN.test(token)) return null;
  const { data, error } = await supabaseAdmin().auth.admin.getUserById(id);
  if (error || !data.user?.email) return null;
  const invitation = stored(data.user);
  if (!invitation || invitationState(data.user) !== "sent") return null;
  const given = Buffer.from(hash(token));
  const expected = Buffer.from(invitation.hash);
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) return null;
  // Still an admin: their access may have been removed since.
  const role = await resolveAdminRole(data.user);
  return role ? { id, email: data.user.email.toLowerCase(), role } : null;
}
