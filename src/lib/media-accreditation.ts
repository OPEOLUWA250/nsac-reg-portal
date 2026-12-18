import { countryNameEn, isCountryCode } from "@/lib/countries";
import { isEmail } from "@/lib/formats";

export const MEDIA_DOCUMENT_MAX_BYTES = 2 * 1024 * 1024;
export const MEDIA_DOCUMENT_MIME_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"] as const;

export interface MediaAccreditationInput {
  email: string;
  name: string;
  jobTitle: string;
  organization: string;
  organizationWebsite: string;
  professionalAddress: string;
  city: string;
  country: string;
  residenceCountry: string;
  nationality: string;
  passportNumber: string;
  attendedBefore: boolean;
  attendanceYear: string | null;
  coveredSpaceIndustry: boolean;
  publishedWorkLinks: string | null;
  plansToInterview: boolean;
}

export type MediaAccreditationError =
  | "required"
  | "invalid_email"
  | "invalid_url"
  | "invalid_country"
  | "invalid_choice"
  | "too_long";

export type MediaAccreditationErrors = Partial<Record<keyof MediaAccreditationInput, MediaAccreditationError>>;

type ValidationResult =
  | { ok: true; value: MediaAccreditationInput }
  | { ok: false; errors: MediaAccreditationErrors };

function text(value: unknown): string {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
}

function optionalText(value: unknown): string | null {
  return text(value) || null;
}

function required(
  errors: MediaAccreditationErrors,
  field: keyof MediaAccreditationInput,
  value: string,
  max: number
) {
  if (!value) errors[field] = "required";
  else if (value.length > max) errors[field] = "too_long";
}

function countryValue(
  errors: MediaAccreditationErrors,
  field: "country" | "residenceCountry" | "nationality",
  code: string
): string {
  if (!code) {
    errors[field] = "required";
    return "";
  }
  if (!isCountryCode(code)) {
    errors[field] = "invalid_country";
    return "";
  }
  return countryNameEn(code);
}

function yesNo(value: unknown): boolean | null {
  return value === "yes" ? true : value === "no" ? false : null;
}

function validHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

/** "example.com" -> "https://example.com"; anything with a scheme is left for validHttpUrl to judge. */
export function withScheme(value: string): string {
  if (!value || /^[a-z][a-z0-9+.-]*:(?!\d)/i.test(value)) return value;
  return `https://${value.replace(/^\/+/, "")}`;
}

/** Links separated by spaces, commas or new lines. */
function splitLinks(value: string): string[] {
  return value.split(/[\s,]+/).filter(Boolean).map(withScheme);
}

export function validateMediaAccreditation(raw: Record<string, unknown>): ValidationResult {
  const email = text(raw.email).toLowerCase();
  const name = text(raw.name);
  const jobTitle = text(raw.jobTitle);
  const organization = text(raw.organization);
  const organizationWebsite = withScheme(text(raw.organizationWebsite));
  const professionalAddress = text(raw.professionalAddress);
  const city = text(raw.city);
  const countryCode = text(raw.country).toUpperCase();
  const residenceCountryCode = text(raw.residenceCountry).toUpperCase();
  const nationalityCode = text(raw.nationality).toUpperCase();
  const passportNumber = text(raw.passportNumber);
  const attendedBefore = yesNo(raw.attendedBefore);
  const attendanceYear = optionalText(raw.attendanceYear);
  const coveredSpaceIndustry = yesNo(raw.coveredSpaceIndustry);
  // Kept one per line, so the dashboard can list them.
  const publishedWorkLinks = typeof raw.publishedWorkLinks === "string" ? splitLinks(raw.publishedWorkLinks).join("\n") || null : null;
  const plansToInterview = yesNo(raw.plansToInterview);
  const errors: MediaAccreditationErrors = {};
  const country = countryValue(errors, "country", countryCode);
  const residenceCountry = countryValue(errors, "residenceCountry", residenceCountryCode);
  const nationality = countryValue(errors, "nationality", nationalityCode);

  required(errors, "name", name, 120);
  required(errors, "jobTitle", jobTitle, 120);
  required(errors, "organization", organization, 160);
  required(errors, "professionalAddress", professionalAddress, 300);
  required(errors, "city", city, 100);
  required(errors, "passportNumber", passportNumber, 80);

  if (!email) errors.email = "required";
  else if (email.length > 254) errors.email = "too_long";
  else if (!isEmail(email)) errors.email = "invalid_email";

  if (!organizationWebsite) errors.organizationWebsite = "required";
  else if (organizationWebsite.length > 2048) errors.organizationWebsite = "too_long";
  else if (!validHttpUrl(organizationWebsite)) errors.organizationWebsite = "invalid_url";

  if (attendedBefore === null) errors.attendedBefore = "invalid_choice";
  if (attendedBefore && !attendanceYear) errors.attendanceYear = "required";
  else if (attendanceYear && attendanceYear.length > 80) errors.attendanceYear = "too_long";
  if (coveredSpaceIndustry === null) errors.coveredSpaceIndustry = "invalid_choice";
  if (coveredSpaceIndustry && !publishedWorkLinks) errors.publishedWorkLinks = "required";
  else if (publishedWorkLinks && publishedWorkLinks.length > 4000) errors.publishedWorkLinks = "too_long";
  else if (publishedWorkLinks && !publishedWorkLinks.split("\n").every(validHttpUrl)) errors.publishedWorkLinks = "invalid_url";
  if (plansToInterview === null) errors.plansToInterview = "invalid_choice";

  if (Object.keys(errors).length) return { ok: false, errors };

  return {
    ok: true,
    value: {
      email,
      name,
      jobTitle,
      organization,
      organizationWebsite,
      professionalAddress,
      city,
      country,
      residenceCountry,
      nationality,
      passportNumber,
      attendedBefore: attendedBefore!,
      attendanceYear: attendedBefore ? attendanceYear : null,
      coveredSpaceIndustry: coveredSpaceIndustry!,
      publishedWorkLinks: coveredSpaceIndustry ? publishedWorkLinks : null,
      plansToInterview: plansToInterview!,
    },
  };
}

export const MEDIA_NOT_SET_UP =
  "Media accreditation isn't set up yet: run the media accreditation setup SQL in the Supabase SQL Editor.";
