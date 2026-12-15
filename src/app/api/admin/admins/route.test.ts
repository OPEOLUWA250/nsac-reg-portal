import { beforeEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import type { AdminSession } from "@/lib/server/admin-auth";
import { PATCH, POST } from "./route";

const mocks = vi.hoisted(() => ({ create: vi.fn(), update: vi.fn(), send: vi.fn(), log: vi.fn(), row: vi.fn() }));
const session = { user: { id: "s" }, email: "owner@example.com", role: "super_admin", mustChangePassword: false } as AdminSession;
vi.mock("server-only", () => ({}));
vi.mock("@/lib/server/activity-log", () => ({ logActivity: mocks.log }));
vi.mock("@/lib/ticket-image", () => ({ brandLogoPng: async () => null }));
vi.mock("@/lib/email", () => ({ sendAdminInvitationEmail: mocks.send }));
vi.mock("@/lib/server/admin-auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/server/admin-auth")>();
  return { ...actual, adminRoute: actual.createAdminRoute(async () => session) };
});
vi.mock("@/lib/supabase-admin", () => ({
  supabaseAdmin: () => ({
    auth: { admin: { createUser: mocks.create, updateUserById: mocks.update } },
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: mocks.row }) }),
      insert: async () => ({ error: null }),
    }),
  }),
}));

const id = "12345678-1234-4234-8234-123456789abc";
const call = (handler: typeof POST, method: string, body: unknown) =>
  handler(new NextRequest("https://preview.example.com/api/admin/admins", { method, body: JSON.stringify(body) }), {});
const add = () => call(POST, "POST", { email: "New@Example.com", role: "admin", password: "temporary-password" });

beforeEach(() => {
  vi.stubEnv("PUBLIC_BASE_URL", "https://register.example.com");
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  mocks.row.mockResolvedValue({ data: null, error: null });
  mocks.create.mockReset().mockResolvedValue({ data: { user: { id } }, error: null });
  mocks.update.mockReset().mockResolvedValue({ data: {}, error: null });
  mocks.send.mockReset().mockResolvedValue(undefined);
  mocks.log.mockReset();
});

it("emails a new admin a link to set their password, and stores only its hash", async () => {
  expect(await (await add()).json()).toEqual({ ok: true, id, emailed: true });
  expect(mocks.send).toHaveBeenCalledOnce();
  const email = mocks.send.mock.calls[0][0];
  expect(email).toMatchObject({ toEmail: "new@example.com", role: "admin", invitedBy: "owner@example.com", signInUrl: "https://register.example.com/admin/login" });
  const token = new URL(email.passwordUrl).searchParams.get("token")!;
  expect(email.passwordUrl).toBe(`https://register.example.com/admin/welcome?id=${id}&token=${token}`);
  // Neither the link's token nor the temporary password travels where it shouldn't.
  const metadata = mocks.create.mock.calls[0][0].app_metadata;
  expect(metadata).toMatchObject({ must_change_password: true, admin_invitation: { hash: expect.stringMatching(/^[0-9a-f]{64}$/) } });
  expect(JSON.stringify(metadata)).not.toContain(token);
  expect(JSON.stringify(email)).not.toContain("temporary-password");
  expect(JSON.stringify(mocks.log.mock.calls)).not.toContain(token);
});

it("still adds them when the email fails, and says so", async () => {
  mocks.send.mockRejectedValue(new Error("mailbox unavailable"));
  expect(await (await add()).json()).toEqual({ ok: true, id, emailed: false });
  expect(mocks.update).toHaveBeenCalledWith(id, { app_metadata: { admin_invitation: null } });
});

it("emails nobody when an existing admin gets a new temporary password", async () => {
  mocks.row.mockResolvedValue({ data: { id, email: "existing@example.com", role: "admin" }, error: null });
  expect((await call(PATCH, "PATCH", { id, password: "another-temporary-one" })).status).toBe(200);
  // An older invitation link can't be used to change it back.
  expect(mocks.update).toHaveBeenCalledWith(id, { password: "another-temporary-one", app_metadata: { must_change_password: true, admin_invitation: null } });
  expect(mocks.send).not.toHaveBeenCalled();
});

it("emails nobody who is already an admin", async () => {
  mocks.row.mockResolvedValue({ data: { id }, error: null });
  expect((await add()).status).toBe(400);
  expect(mocks.send).not.toHaveBeenCalled();
});
