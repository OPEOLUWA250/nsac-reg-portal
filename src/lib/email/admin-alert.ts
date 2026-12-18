import { buildAdminRegistrationEmail } from "@/lib/admin-registration-email";
import { fileExtension } from "@/lib/file-types";
import { deliver, fromAddress, logoAttachment } from "@/lib/email/send";

// To the organisers, when someone has registered.

/**
 * Tells the organisers someone has just registered (after payment, or a
 * free ticket). Laid out like the dashboard, not the attendee letterhead:
 * see admin-registration-email.ts. One recipient per email, so nobody sees
 * the other addresses. The passport is attached as uploaded (PDF or photo).
 * Alerts are grouped in threads of 100 by registration number (alertThread).
 */
export async function sendAdminRegistrationEmail({
  to,
  logoPngBuffer,
  passportFile,
  ...details
}: {
  to: string;
  logoPngBuffer?: Buffer | null;
  /** The passport as uploaded. */
  passportFile?: { content: Buffer; contentType: string } | null;
} & Omit<Parameters<typeof buildAdminRegistrationEmail>[0], "hasLogo" | "passportAttached">) {
  const { subject, html, threadKey } = buildAdminRegistrationEmail({
    ...details,
    hasLogo: Boolean(logoPngBuffer),
    passportAttached: Boolean(passportFile),
  });
  const attachments = logoAttachment(logoPngBuffer);
  if (passportFile) {
    const number = details.attendee.registration_number;
    attachments.push({
      filename: `${number ? `${number}-` : ""}passport-${slugForFilename(details.attendee.full_name)}.${fileExtension(passportFile.contentType) ?? "pdf"}`,
      content: passportFile.content,
      contentType: passportFile.contentType,
    });
  }
  // The thread's (never sent) parent message: same id in every alert of the thread.
  const parent = threadKey ? `<${threadKey}@${emailDomain(fromAddress())}>` : null;
  await deliver({
    to,
    subject,
    html,
    attachments,
    ...(parent ? { headers: { "In-Reply-To": parent, References: parent } } : {}),
  });
}

/** "NewSpace Africa <hello@spaceinafrica.com>" -> "spaceinafrica.com". */
function emailDomain(from: string): string {
  return from.match(/@([^\s>]+)/)?.[1]?.toLowerCase() ?? "newspace.spaceinafrica.com";
}

/** "Ada Óbí-Example" -> "ada-obi-example". */
function slugForFilename(name: string): string {
  return (
    name
      .normalize("NFKD")
      .replace(/\p{M}/gu, "") // accents
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "attendee"
  );
}
