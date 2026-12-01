import ExcelJS from "exceljs";
import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { adminRoute } from "@/lib/server/admin-auth";
import { describeError } from "@/lib/describe-error";
import { logActivity } from "@/lib/server/activity-log";

export const runtime = "nodejs";

const NOT_SET_UP =
  "Media accreditation isn't set up yet: run the media accreditation setup SQL in the Supabase SQL Editor.";

function isNotSetUp(error: { code?: string } | null): boolean {
  return ["PGRST205", "42P01"].includes(error?.code ?? "");
}

const HEADERS = [
  "Application ID",
  "Email",
  "Name",
  "Job title",
  "Affiliated organisation",
  "Organisation website",
  "Professional address",
  "City",
  "Country",
  "Country of residence",
  "Nationality",
  "Passport number",
  "Attended before",
  "Attendance year",
  "Covered African space industry",
  "Published work links",
  "Plans to interview speakers/delegates",
  "Press card uploaded",
  "Passport uploaded",
  "Review status",
  "Submitted at",
  "Last updated",
];

export const GET = adminRoute(async (req: NextRequest, _context, session) => {
  try {
    const { data, error } = await supabaseAdmin()
      .from("media_accreditations")
      .select("id, email, name, job_title, organization, organization_website, professional_address, city, country, residence_country, nationality, passport_number, attended_before, attendance_year, covered_space_industry, published_work_links, plans_to_interview, press_card_path, passport_path, status, created_at, updated_at")
      .order("created_at", { ascending: false });
    if (isNotSetUp(error)) return NextResponse.json({ error: NOT_SET_UP }, { status: 503 });
    if (error) throw error;

    const applications = data ?? [];
    const workbook = new ExcelJS.Workbook();
    workbook.creator = "NSAC Registration Portal";
    workbook.created = new Date();
    const sheet = workbook.addWorksheet("Media accreditation");
    sheet.columns = HEADERS.map((header) => ({
      header,
      width: Math.min(36, Math.max(16, header.length + 2)),
    }));
    sheet.addRows(applications.map((app) => [
      app.id,
      app.email,
      app.name,
      app.job_title,
      app.organization,
      app.organization_website,
      app.professional_address,
      app.city,
      app.country,
      app.residence_country,
      app.nationality,
      app.passport_number,
      app.attended_before ? "Yes" : "No",
      app.attendance_year ?? "",
      app.covered_space_industry ? "Yes" : "No",
      app.published_work_links ?? "",
      app.plans_to_interview ? "Yes" : "No",
      app.press_card_path ? "Yes" : "No",
      app.passport_path ? "Yes" : "No",
      app.status,
      app.created_at,
      app.updated_at,
    ].map((value) => String(value ?? ""))));
    sheet.views = [{ state: "frozen", ySplit: 1 }];
    sheet.getRow(1).height = 30;
    sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
    sheet.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF173B63" } };
    sheet.getRow(1).alignment = { vertical: "middle", wrapText: true };

    const buffer = await workbook.xlsx.writeBuffer();
    const filename = `nsac-2027-media-accreditation-${new Date().toISOString().slice(0, 10)}.xlsx`;
    await logActivity(session, {
      area: "media",
      action: "media.exported",
      summary: `exported ${applications.length} media accreditation applications`,
      target: { type: "media_accreditation" },
      details: { count: applications.length },
    }, req);

    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    console.error(`Export media accreditation applications failed: ${describeError(err)}`);
    return NextResponse.json({ error: "Couldn't export media accreditation applications." }, { status: 500 });
  }
}, { superAdmin: true });
