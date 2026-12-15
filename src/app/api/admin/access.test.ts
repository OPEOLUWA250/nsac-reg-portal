import { readdirSync } from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { expect, it, vi } from "vitest";

// What an ordinary admin can call, across every admin API route. A new route
// without { superAdmin: true } fails this test until it's added on purpose.

vi.mock("server-only", () => ({}));
vi.mock("@/lib/server/admin-auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/server/admin-auth")>();
  const ordinaryAdmin = { user: { id: "a" }, email: "admin@example.com", role: "admin", mustChangePassword: false, signedInAt: 0 };
  const guard = actual.createAdminRoute(async () => ordinaryAdmin as never);
  // The real role check, with a handler that only says it was reached.
  return { ...actual, adminRoute: (_handler: unknown, options?: { superAdmin?: boolean }) => guard(() => new Response("reached"), options) };
});

const OPEN_TO_EVERY_ADMIN = [
  "GET activity", // notifications
  "GET attendees",
  "GET media-accreditation",
  "GET receipt",
  "GET tickets", // ticket names on the dashboard
  "POST activity-log", // records their CSV downloads
];

it("lets ordinary admins see registrations and media applications, and change nothing", async () => {
  const files = (readdirSync(__dirname, { recursive: true }) as string[]).map((f) => f.split(path.sep).join("/")).filter((f) => f.endsWith("route.ts"));
  expect(files.length).toBeGreaterThan(15);
  const open: string[] = [];
  for (const file of files) {
    const route = (await import(/* @vite-ignore */ path.join(__dirname, file))) as Record<string, (req: NextRequest, context: object) => Promise<Response>>;
    for (const method of ["GET", "POST", "PUT", "PATCH", "DELETE"]) {
      if (!route[method]) continue;
      const res = await route[method](new NextRequest("https://example.com/api/admin", { method }), {});
      if (res.status !== 403) open.push(`${method} ${file.replace("/route.ts", "")}`);
    }
  }
  expect(open.sort()).toEqual(OPEN_TO_EVERY_ADMIN);
}, 60_000);
