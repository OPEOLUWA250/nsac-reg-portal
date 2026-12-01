import { beforeEach, describe, expect, it, vi } from "vitest";
import ExcelJS from "exceljs";
import { NextRequest } from "next/server";
import type { AdminSession } from "@/lib/server/admin-auth";
import { GET } from "./route";

const mocks = vi.hoisted(() => ({ session: vi.fn(), list: vi.fn(), log: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/server/activity-log", () => ({ logActivity: mocks.log }));
vi.mock("@/lib/server/admin-auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/server/admin-auth")>();
  return { ...actual, adminRoute: actual.createAdminRoute(mocks.session) };
});
vi.mock("@/lib/supabase-admin", () => ({
  supabaseAdmin: () => ({
    from: () => ({
      select: () => ({ order: mocks.list }),
    }),
  }),
}));

const superAdmin = {
  user: { id: "admin-id" },
  email: "admin@example.com",
  role: "super_admin",
  mustChangePassword: false,
} as AdminSession;

const application = {
  id: "12345678-1234-4234-8234-123456789abc",
  email: "press@example.com",
  name: '=HYPERLINK("https://example.com")',
  job_title: "Reporter",
  organization: "Example News",
  organization_website: "https://example.com",
  professional_address: "1 News Street",
  city: "Dakar",
  country: "Senegal",
  residence_country: "Ghana",
  nationality: "Ghana",
  passport_number: "P123456",
  attended_before: false,
  attendance_year: null,
  covered_space_industry: true,
  published_work_links: "https://example.com/story",
  plans_to_interview: true,
  press_card_path: "private/press-card.pdf",
  passport_path: "private/passport.pdf",
  status: "pending",
  created_at: "2026-10-01T10:00:00.000Z",
  updated_at: "2026-10-02T10:00:00.000Z",
};

function request() {
  return GET(new NextRequest("https://example.com/api/admin/media-accreditation/export"), {});
}

beforeEach(() => {
  mocks.session.mockReset().mockResolvedValue(superAdmin);
  mocks.list.mockReset().mockResolvedValue({ data: [application], error: null });
  mocks.log.mockReset().mockResolvedValue(undefined);
});

describe("media accreditation Excel export", () => {
  it("exports application details as plain cells without exposing document paths", async () => {
    const response = await request();

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("spreadsheetml.sheet");
    expect(response.headers.get("content-disposition")).toMatch(/attachment; filename="nsac-2027-media-accreditation-\d{4}-\d{2}-\d{2}\.xlsx"/);

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(await response.arrayBuffer());
    const sheet = workbook.getWorksheet("Media accreditation");
    expect(sheet).toBeDefined();
    expect(sheet!.getRow(1).getCell(3).text).toBe("Name");
    expect(sheet!.getRow(2).getCell(3).value).toBe(application.name);
    expect(typeof sheet!.getRow(2).getCell(3).value).toBe("string");
    expect(sheet!.getRow(2).getCell(12).text).toBe("P123456");
    expect(sheet!.getRow(2).getCell(18).text).toBe("Yes");
    expect(sheet!.getRow(2).getCell(19).text).toBe("Yes");
    expect(sheet!.getRow(2).values).not.toContain("private/press-card.pdf");
    expect(mocks.log).toHaveBeenCalledWith(
      superAdmin,
      expect.objectContaining({ action: "media.exported", details: { count: 1 } }),
      expect.anything()
    );
  });

  it("restricts the export to super admins and reports missing setup", async () => {
    mocks.session.mockResolvedValue({ ...superAdmin, role: "admin" });
    expect((await request()).status).toBe(403);
    expect(mocks.list).not.toHaveBeenCalled();

    mocks.session.mockResolvedValue(superAdmin);
    mocks.list.mockResolvedValue({ data: null, error: { code: "PGRST205" } });
    const response = await request();
    expect(response.status).toBe(503);
    expect((await response.json()).error).toMatch(/setup SQL/);
  });
});
