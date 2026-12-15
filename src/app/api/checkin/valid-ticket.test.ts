import { beforeEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { fakeTable, type Row } from "@/test-support/fake-table";

// No valid ticket, no entry: at the scanner, and by hand in the dashboard.
const mocks = vi.hoisted(() => ({ rows: [] as Row[] }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase-admin", () => ({ supabaseAdmin: () => ({ from: () => fakeTable(mocks.rows) }) }));
vi.mock("@/lib/server/activity-log", () => ({ logActivity: vi.fn() }));
vi.mock("@/lib/server/admin-auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/server/admin-auth")>();
  const session = { user: { id: "s" }, email: "super@example.com", role: "super_admin", mustChangePassword: false, signedInAt: 0 };
  return { ...actual, adminRoute: actual.createAdminRoute(async () => session as never) };
});
import { POST as scan } from "./confirm/route";
import { POST as byHand } from "../admin/toggle-checkin/route";

const post = (handler: typeof scan, body: object) =>
  handler(new NextRequest("https://example.com/api", { method: "POST", body: JSON.stringify(body) }), {});

beforeEach(() => {
  mocks.rows.length = 0;
  mocks.rows.push({ id: "a1", full_name: "Ada", unique_code: "c0de", checked_in: false, payment_status: "paid" });
});

it.each(["pending", "refunded", "disputed", null])("keeps out someone whose payment is %s", async (payment_status) => {
  mocks.rows[0].payment_status = payment_status;
  expect((await post(scan, { token: "c0de" })).status).toBe(409);
  expect((await post(byHand, { id: "a1", checkedIn: true })).status).toBe(409);
  expect(mocks.rows[0].checked_in).toBe(false);
});

it.each(["paid", "not_required"])("lets in someone whose payment is %s", async (payment_status) => {
  mocks.rows[0].payment_status = payment_status;
  expect((await post(scan, { token: "c0de" })).status).toBe(200);
  expect(mocks.rows[0].checked_in).toBe(true);
});

it("can always undo a check-in, and never returns the entry code", async () => {
  Object.assign(mocks.rows[0], { checked_in: true, payment_status: "refunded" });
  const response = await post(byHand, { id: "a1", checkedIn: false });
  expect(response.status).toBe(200);
  expect(await response.text()).not.toContain("c0de");
  expect(mocks.rows[0].checked_in).toBe(false);
});
