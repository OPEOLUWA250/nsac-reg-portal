import { beforeEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import type { AdminSession } from "@/lib/server/admin-auth";
import { DELETE, GET, PUT } from "./route";

const mocks = vi.hoisted(() => ({ session: vi.fn(), list: vi.fn(), save: vi.fn(), clear: vi.fn(), announce: vi.fn(), log: vi.fn() }));
vi.mock("@/lib/server/activity-log", () => ({ logActivity: mocks.log }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/server/admin-auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/server/admin-auth")>();
  return { ...actual, adminRoute: actual.createAdminRoute(mocks.session) };
});
vi.mock("@/lib/server/booth-assignments", () => ({
  listBoothAssignments: mocks.list,
  saveBoothAssignment: mocks.save,
  clearBoothAssignment: mocks.clear,
  refreshPublicMap: mocks.announce,
  isNotSetUp: (err: { code?: string }) => err?.code === "PGRST205",
}));

const admin = { user: { id: "a" }, email: "admin@example.com", role: "super_admin", mustChangePassword: false } as AdminSession;

const call = (handler: typeof PUT, method: string, body?: unknown) =>
  handler(new NextRequest("https://example.com/api/admin/booths", { method, body: body === undefined ? undefined : JSON.stringify(body) }), {});

beforeEach(() => {
  mocks.announce.mockReset();
  mocks.session.mockResolvedValue(admin);
  mocks.save.mockImplementation(async (input: object, by: string) => ({ ...input, updatedAt: "2026-10-26T12:00:00Z", updatedBy: by }));
});

it("needs a super admin", async () => {
  mocks.session.mockResolvedValue(null);
  expect((await call(GET, "GET")).status).toBe(401);
  expect((await call(PUT, "PUT", { boothCode: "W-S4", companyName: "Acme" })).status).toBe(401);
  mocks.session.mockResolvedValue({ ...admin, role: "admin" });
  expect((await call(GET, "GET")).status).toBe(403);
  expect((await call(PUT, "PUT", { boothCode: "W-S4", companyName: "Acme" })).status).toBe(403);
  expect((await call(DELETE, "DELETE", { boothCode: "W-S4" })).status).toBe(403);
  expect(mocks.save).not.toHaveBeenCalled();
  expect(mocks.clear).not.toHaveBeenCalled();
});

it("lets a super admin assign a booth, saved under their email", async () => {
  const res = await call(PUT, "PUT", { boothCode: "ws4", companyName: "Sahel Orbital", website: "sahelorbital.com" });
  expect(res.status).toBe(200);
  expect(mocks.save).toHaveBeenCalledWith(
    { boothCode: "W-S4", status: "sold", companyName: "Sahel Orbital", sector: null, website: "https://sahelorbital.com/", description: null },
    "admin@example.com"
  );
  expect(await res.json()).toMatchObject({ assignment: { boothCode: "W-S4", updatedBy: "admin@example.com" } });
  // The shared copies of the venue map are made again, so it shows straight away.
  expect(mocks.announce).toHaveBeenCalledOnce();
  // And it's in the activity log.
  expect(mocks.log).toHaveBeenCalledWith(admin, expect.objectContaining({ summary: "assigned booth W-S4 to Sahel Orbital" }), expect.anything());
});

it("explains what's wrong instead of saving", async () => {
  const res = await call(PUT, "PUT", { boothCode: "W-S99", companyName: "" });
  expect(res.status).toBe(400);
  expect(await res.json()).toMatchObject({ fields: { boothCode: expect.any(String), companyName: expect.any(String) } });
  expect(mocks.save).not.toHaveBeenCalled();
  expect(mocks.announce).not.toHaveBeenCalled();
});

it("frees a booth", async () => {
  mocks.clear.mockResolvedValue(true);
  const res = await call(DELETE, "DELETE", { boothCode: "e-l2" });
  expect(res.status).toBe(200);
  expect(mocks.clear).toHaveBeenCalledWith("E-L2");
  expect(mocks.announce).toHaveBeenCalledOnce();
});

it("says when the table hasn't been set up", async () => {
  mocks.list.mockRejectedValue({ code: "PGRST205", message: "missing" });
  const res = await call(GET, "GET");
  expect(res.status).toBe(503);
  expect((await res.json()).error).toMatch(/setup SQL/);
});
