import { expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET, PATCH } from "./route";

const mocks = vi.hoisted(() => ({ session: vi.fn(), from: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/server/activity-log", () => ({ logActivity: vi.fn() }));
vi.mock("@/lib/server/admin-auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/server/admin-auth")>();
  return { ...actual, adminRoute: actual.createAdminRoute(mocks.session) };
});
const row = { id: "1", name: "Ada Obi", status: "pending", passport_number: "A123", passport_path: "1/passport.jpg", press_card_path: "1/card.jpg" };
vi.mock("@/lib/supabase-admin", () => ({
  supabaseAdmin: () => ({ from: mocks.from.mockReturnValue({ select: () => ({ order: async () => ({ data: [row], error: null }) }) }) }),
}));

const as = (role: string) => mocks.session.mockResolvedValue({ user: { id: "a" }, email: "a@example.com", role, mustChangePassword: false });
const list = async () => (await GET(new NextRequest("https://example.com/api/admin/media-accreditation"), {})).json();

it("shows ordinary admins the applications without passport details or documents", async () => {
  as("admin");
  expect(await list()).toEqual({ applications: [{ id: "1", name: "Ada Obi", status: "pending" }] });
  as("super_admin");
  expect(await list()).toEqual({ applications: [row] });
});

it("leaves reviewing to super admins", async () => {
  as("admin");
  mocks.from.mockClear();
  const res = await PATCH(new NextRequest("https://example.com/api/admin/media-accreditation", { method: "PATCH", body: "{}" }), {});
  expect(res.status).toBe(403);
  expect(mocks.from).not.toHaveBeenCalled();
});
