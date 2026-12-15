import { beforeEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { INVITATION_DAYS, newInvitation } from "@/lib/server/admin-invitation";
import { POST } from "./route";

const mocks = vi.hoisted(() => ({ get: vi.fn(), update: vi.fn(), signIn: vi.fn(), role: vi.fn(), limit: vi.fn(), log: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/server/activity-log", () => ({ logActivity: mocks.log }));
vi.mock("@/lib/server/admin-auth", () => ({ adminAuthClient: async () => ({ auth: { signInWithPassword: mocks.signIn } }) }));
vi.mock("@/lib/server/rate-limit", () => ({ clientIp: () => "203.0.113.1", withinLimit: mocks.limit }));
vi.mock("@/lib/server/admin-roles", () => ({ resolveAdminRole: mocks.role }));
vi.mock("@/lib/supabase-admin", () => ({ supabaseAdmin: () => ({ auth: { admin: { getUserById: mocks.get, updateUserById: mocks.update } } }) }));

const id = "12345678-1234-4234-8234-123456789abc";
const password = "a sentence to remember";
const { token, metadata } = newInvitation();
const account = (app_metadata: object) => ({ data: { user: { id, email: "new@example.com", app_metadata } }, error: null });
const post = (body: unknown) => POST(new NextRequest("https://example.com/api/auth/welcome", { method: "POST", body: JSON.stringify(body) }));

beforeEach(() => {
  mocks.get.mockReset().mockResolvedValue(account({ must_change_password: true, ...metadata }));
  mocks.update.mockReset().mockResolvedValue({ data: {}, error: null });
  mocks.signIn.mockReset().mockResolvedValue({ data: {}, error: null });
  mocks.role.mockReset().mockResolvedValue("admin");
  mocks.limit.mockResolvedValue(true);
});

it("sets the password, uses up the link and signs them in", async () => {
  const res = await post({ id, token, password });
  expect(await res.json()).toEqual({ ok: true, signedIn: true });
  expect(mocks.update).toHaveBeenCalledWith(id, { password, app_metadata: { must_change_password: false, admin_invitation: null } });
  expect(mocks.signIn).toHaveBeenCalledWith({ email: "new@example.com", password });
  expect(res.headers.get("set-cookie")).toMatch(/^nsac_admin_activity=/);
});

it("keeps the saved password when signing in fails", async () => {
  mocks.signIn.mockRejectedValue(new Error("offline"));
  const res = await post({ id, token, password });
  expect(await res.json()).toEqual({ ok: true, signedIn: false });
  expect(res.headers.get("set-cookie")).toBeNull();
});

const expired = newInvitation(Date.now() - (INVITATION_DAYS * 24 + 1) * 60 * 60_000);
it.each([
  ["someone else's token", { must_change_password: true, ...newInvitation().metadata }, token],
  ["an expired link", { must_change_password: true, ...expired.metadata }, expired.token],
  ["a used link", { must_change_password: false }, token],
  ["a link after a password was set", { must_change_password: false, ...metadata }, token],
  ["an account that was never invited", { must_change_password: true }, token],
  ["a malformed token", { must_change_password: true, ...metadata }, "short"],
])("refuses %s", async (_case, app_metadata, given) => {
  mocks.get.mockResolvedValue(account(app_metadata));
  expect((await post({ id, token: given, password })).status).toBe(410);
  expect(mocks.update).not.toHaveBeenCalled();
});

it("refuses someone who is no longer an admin, short passwords and too many tries", async () => {
  expect((await post({ id, token, password: "short" })).status).toBe(400);
  mocks.role.mockResolvedValue(null);
  expect((await post({ id, token, password })).status).toBe(410);
  mocks.limit.mockResolvedValue(false);
  expect((await post({ id, token, password })).status).toBe(429);
  expect(mocks.update).not.toHaveBeenCalled();
});
