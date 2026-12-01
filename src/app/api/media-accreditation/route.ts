import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { clientIp, withinLimit } from "@/lib/server/rate-limit";
import { describeError } from "@/lib/describe-error";
import {
  MEDIA_DOCUMENT_MAX_BYTES,
  MEDIA_DOCUMENT_MIME_TYPES,
  validateMediaAccreditation,
} from "@/lib/media-accreditation";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { verifyTurnstile } from "@/lib/turnstile";

export const runtime = "nodejs";

const BUCKET = "media-accreditation";
const MAX_REQUEST_BYTES = 4 * 1024 * 1024 + 32_000;
const EXTENSION: Record<(typeof MEDIA_DOCUMENT_MIME_TYPES)[number], string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

function isFile(value: FormDataEntryValue | null): value is File {
  return typeof File !== "undefined" && value instanceof File;
}

async function fileMatchesType(file: File): Promise<boolean> {
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  switch (file.type) {
    case "application/pdf":
      return String.fromCharCode(...bytes.slice(0, 5)) === "%PDF-";
    case "image/jpeg":
      return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    case "image/png":
      return bytes.length >= 8 && [137, 80, 78, 71, 13, 10, 26, 10].every((v, i) => bytes[i] === v);
    case "image/webp":
      return bytes.length >= 12 &&
        String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
        String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
    default:
      return false;
  }
}

async function uploadDocument(id: string, type: "press-card" | "passport", file: File): Promise<string> {
  const path = `${id}/${type}.${EXTENSION[file.type as keyof typeof EXTENSION]}`;
  const { error } = await supabaseAdmin().storage.from(BUCKET).upload(
    path,
    Buffer.from(await file.arrayBuffer()),
    { contentType: file.type, upsert: false }
  );
  if (error) throw error;
  return path;
}

export async function POST(req: NextRequest) {
  const contentLength = Number(req.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > MAX_REQUEST_BYTES) {
    return NextResponse.json({ error: "payload_too_large" }, { status: 413 });
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: "invalid_form" }, { status: 400 });
  }

  // Keep the response indistinguishable from a successful submission for
  // bots that fill in the off-screen honeypot.
  if (typeof form.get("website") === "string" && String(form.get("website")).trim()) {
    return NextResponse.json({ status: "received" }, { status: 201 });
  }

  const ip = clientIp(req);
  if (!(await verifyTurnstile(form.get("turnstileToken"), ip))) {
    return NextResponse.json({ error: "spam_check_failed" }, { status: 403 });
  }
  if (!(await withinLimit("media-accreditation", ip, 5, 10 * 60))) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }

  const result = validateMediaAccreditation({
    email: form.get("email"),
    name: form.get("name"),
    jobTitle: form.get("jobTitle"),
    organization: form.get("organization"),
    organizationWebsite: form.get("organizationWebsite"),
    professionalAddress: form.get("professionalAddress"),
    city: form.get("city"),
    country: form.get("country"),
    residenceCountry: form.get("residenceCountry"),
    nationality: form.get("nationality"),
    passportNumber: form.get("passportNumber"),
    attendedBefore: form.get("attendedBefore"),
    attendanceYear: form.get("attendanceYear"),
    coveredSpaceIndustry: form.get("coveredSpaceIndustry"),
    publishedWorkLinks: form.get("publishedWorkLinks"),
    plansToInterview: form.get("plansToInterview"),
  });
  if (!result.ok) {
    return NextResponse.json({ error: "validation", fields: result.errors }, { status: 400 });
  }

  const pressCard = form.get("pressCard");
  const passport = form.get("passport");
  const fileErrors: Record<string, string> = {};
  for (const [name, value] of [["pressCard", pressCard], ["passport", passport]] as const) {
    if (!isFile(value) || !value.size || !(MEDIA_DOCUMENT_MIME_TYPES as readonly string[]).includes(value.type)) {
      fileErrors[name] = "invalid_file";
    } else if (value.size > MEDIA_DOCUMENT_MAX_BYTES) {
      fileErrors[name] = "file_too_large";
    } else if (!(await fileMatchesType(value))) {
      fileErrors[name] = "invalid_file";
    }
  }
  if (Object.keys(fileErrors).length) {
    return NextResponse.json({ error: "validation", fields: fileErrors }, { status: 400 });
  }
  if (!isFile(pressCard) || !isFile(passport)) {
    return NextResponse.json({ error: "validation", fields: { pressCard: "invalid_file", passport: "invalid_file" } }, { status: 400 });
  }

  const id = randomUUID();
  const uploaded: string[] = [];
  try {
    const pressCardPath = await uploadDocument(id, "press-card", pressCard);
    uploaded.push(pressCardPath);
    const passportPath = await uploadDocument(id, "passport", passport);
    uploaded.push(passportPath);

    const { error } = await supabaseAdmin().from("media_accreditations").insert({
      id,
      email: result.value.email,
      name: result.value.name,
      job_title: result.value.jobTitle,
      organization: result.value.organization,
      organization_website: result.value.organizationWebsite,
      professional_address: result.value.professionalAddress,
      city: result.value.city,
      country: result.value.country,
      press_card_path: pressCardPath,
      residence_country: result.value.residenceCountry,
      nationality: result.value.nationality,
      passport_number: result.value.passportNumber,
      passport_path: passportPath,
      attended_before: result.value.attendedBefore,
      attendance_year: result.value.attendanceYear,
      covered_space_industry: result.value.coveredSpaceIndustry,
      published_work_links: result.value.publishedWorkLinks,
      plans_to_interview: result.value.plansToInterview,
      status: "pending",
    });
    if (error?.code === "23505") {
      const { error: cleanupError } = await supabaseAdmin().storage.from(BUCKET).remove(uploaded);
      if (cleanupError) console.error(`Couldn't remove duplicate media accreditation files: ${cleanupError.message}`);
      return NextResponse.json({ error: "duplicate_email" }, { status: 409 });
    }
    if (error) throw error;
  } catch (err) {
    if (uploaded.length) {
      const { error: cleanupError } = await supabaseAdmin().storage.from(BUCKET).remove(uploaded);
      if (cleanupError) console.error(`Couldn't remove incomplete media accreditation files: ${cleanupError.message}`);
    }
    console.error(`Media accreditation submission failed: ${describeError(err)}`);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }

  return NextResponse.json({ status: "received" }, { status: 201 });
}
