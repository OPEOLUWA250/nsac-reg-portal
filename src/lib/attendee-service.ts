import { supabaseAdmin } from "@/lib/supabase-admin";
import { generateUniqueCode, generateQrPngBuffer, ticketQrContent } from "@/lib/qrcode";
import { sendAdminRegistrationEmail, sendCategoryChangeEmail, sendQrEmail, sendReceiptEmail, type EmailLanguage } from "@/lib/email";
import { hasReceipt, hasValidTicket, type Attendee } from "@/lib/types";
import { buildReceiptContent, receiptFilename, receiptLanguage, type ReceiptContent } from "@/lib/receipt";
import { brandLogoPng, renderTicketPng } from "@/lib/ticket-image";
import { publicBaseUrl } from "@/lib/public-url";
import { describeError } from "@/lib/describe-error";
import { isDuplicate, isMissingColumn } from "@/lib/db-errors";
import { currentAdminEmails, parseAdminEmails } from "@/lib/server/admin-emails";
import { listTickets } from "@/lib/ticket-store";
import { getSettings } from "@/lib/settings-store";
import { mergeAlertRecipients } from "@/lib/alert-emails";
import { getPassportFile } from "@/lib/server/passport-file";

// Single place that creates attendees, used by the public registration form
// and the admin walk-in form, so both get the same duplicate handling, email
// normalisation and QR email.

export type AttendeeSource = "web" | "walk_in";

export interface NewAttendeeInput {
  /** Optional client-generated UUID. Retrying with the same id never creates a second record. */
  id?: string;
  full_name: string;
  email: string;
  role: string;
  organization?: string | null;
  phone?: string | null;
  language?: EmailLanguage;
  source: AttendeeSource;
  raw_payload?: unknown;
  /**
   * Extra attendee columns (job_title, nationality, ticket_type,
   * payment_status, …). Keys must be real columns — see the migration.
   */
  details?: Record<string, unknown>;
}

export type CreateAttendeeResult =
  /** A new record was created. */
  | { status: "created"; attendee: Attendee }
  /** Same id seen before (a retry): the existing record. */
  | { status: "retry"; attendee: Attendee }
  /** Someone is already registered with this email. */
  | { status: "duplicate_email"; attendee: Attendee };

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

// Escapes LIKE wildcards so an email containing "_" or "%" only matches itself.
function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (c) => `\\${c}`);
}

async function findByEmail(email: string): Promise<Attendee | null> {
  const supabase = supabaseAdmin();
  // Case-insensitive match, so rows saved before emails were lowercased
  // (e.g. "Ama@Example.com") still count as duplicates.
  const { data, error } = await supabase
    .from("attendees")
    .select("*")
    .ilike("email", escapeLike(email))
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data as Attendee | null;
}

/**
 * True when someone already holds a ticket with this email (paid, free or
 * walk-in). A registration started but never paid doesn't count: that person
 * may come back and finish it.
 */
export async function isEmailRegistered(email: string): Promise<boolean> {
  const existing = await findByEmail(normalizeEmail(email));
  return Boolean(existing && existing.payment_status !== "pending");
}

async function findById(id: string): Promise<Attendee | null> {
  const { data, error } = await supabaseAdmin().from("attendees").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  return data as Attendee | null;
}

/**
 * The same submission sent again. If they came back and corrected their email
 * before paying, the registration takes the new one: that's where the ticket
 * goes, and the email a student code was checked against.
 */
async function resumeRegistration(existing: Attendee, email: string): Promise<CreateAttendeeResult> {
  if (existing.payment_status !== "pending" || normalizeEmail(existing.email) === email) return { status: "retry", attendee: existing };
  const { data, error } = await supabaseAdmin()
    .from("attendees")
    .update({ email })
    .eq("id", existing.id)
    .eq("payment_status", "pending")
    .select()
    .maybeSingle();
  if (isDuplicate(error)) {
    const other = await findByEmail(email);
    if (other) return { status: "duplicate_email", attendee: other };
  }
  if (error) throw error;
  // No row: it was paid a moment ago, for the email it had.
  return { status: "retry", attendee: (data as Attendee | null) ?? (await findById(existing.id)) ?? existing };
}

export async function createAttendee(input: NewAttendeeInput): Promise<CreateAttendeeResult> {
  const email = normalizeEmail(input.email);

  // 1. Retries: the same client submission.
  if (input.id) {
    const existing = await findById(input.id);
    if (existing) return resumeRegistration(existing, email);
  }

  // 2. One registration per email address.
  const byEmail = await findByEmail(email);
  if (byEmail) return { status: "duplicate_email", attendee: byEmail };

  // 3. Create. unique_code is only ever generated here, for a new row, so a
  //    retry can never replace a QR code that was already emailed.
  const supabase = supabaseAdmin();
  const row: Record<string, unknown> = {
    ...(input.details ?? {}),
    full_name: input.full_name.trim(),
    email,
    role: input.role,
    organization: input.organization ?? null,
    phone: input.phone ?? null,
    language: input.language ?? "en",
    source: input.source,
    unique_code: generateUniqueCode(),
    raw_payload: input.raw_payload ?? null,
  };
  if (input.id) row.id = input.id;

  const { data, error } = await supabase.from("attendees").insert(row).select().single();

  if (error) {
    // Two requests raced. Resolve to whatever won.
    if (isDuplicate(error)) {
      if (input.id) {
        const existing = await findById(input.id);
        if (existing) return resumeRegistration(existing, email);
      }
      const existing = await findByEmail(email);
      if (existing) return { status: "duplicate_email", attendee: existing };
    }
    if (isMissingColumn(error)) {
      console.error(
        "attendees table is missing a column — run 20260928120000_registration_form.sql (see the README)",
        error
      );
    }
    throw error;
  }

  return { status: "created", attendee: data as Attendee };
}

/** The Stripe payment ID (pi_…) behind a registration's payment, or null if Stripe can't say. */
async function stripePaymentId(sessionId: string | null): Promise<string | null> {
  if (!sessionId) return null;
  // Loaded here: payments.ts imports this file.
  const { retrieveCheckoutSession } = await import("@/lib/payments");
  const pi = (await retrieveCheckoutSession(sessionId))?.payment_intent;
  return (typeof pi === "string" ? pi : pi?.id) ?? null;
}

export interface Receipt {
  pdf: Buffer;
  filename: string;
  content: ReceiptContent;
}

/**
 * The payment receipt (PDF), or null when there was no payment (free pass,
 * walk-in, awaiting payment). `paymentId` saves asking Stripe when the caller
 * already has the payment (pass null if there's none).
 */
export async function buildReceipt(attendee: Attendee, { paymentId }: { paymentId?: string | null } = {}): Promise<Receipt | null> {
  if (!hasReceipt(attendee)) return null;
  const language = receiptLanguage(attendee);
  const [tickets, id] = await Promise.all([
    listTickets().catch(() => []),
    paymentId !== undefined ? paymentId : stripePaymentId(attendee.stripe_session_id),
  ]);
  const ticket = tickets.find((t) => t.id === attendee.ticket_type);
  const ticketName = ticket?.name[language] || ticket?.name.en || attendee.ticket_type || "Conference";
  const content = buildReceiptContent(attendee, { ticketName, paymentId: id, language });
  // Loaded when needed: it brings the PDF library.
  const { renderReceiptPdf } = await import("@/lib/server/receipt-pdf");
  return { pdf: await renderReceiptPdf(content), filename: receiptFilename(attendee), content };
}

/**
 * Emails the payment receipt on its own ("Resend receipt" in the dashboard).
 * False (and logged) if it couldn't be made or sent; check hasReceipt first.
 */
export async function sendAttendeeReceipt(attendee: Attendee): Promise<boolean> {
  try {
    const [receipt, logoPngBuffer] = await Promise.all([buildReceipt(attendee), brandLogoPng()]);
    if (!receipt) return false;
    await sendReceiptEmail({
      toEmail: attendee.email,
      fullName: attendee.full_name,
      language: receipt.content.language,
      pdf: receipt.pdf,
      filename: receipt.filename,
      summary: receipt.content.summary,
      logoPngBuffer,
    });
    return true;
  } catch (err) {
    console.error(`Failed to send the receipt to attendee ${attendee.id}: ${describeError(err)}`);
    return false;
  }
}

/**
 * Emails the attendee their QR code (with their ticket and, if they paid,
 * their payment receipt) and records when it was sent.
 * Returns false (and logs) instead of throwing, so a registration is never
 * lost because the email provider had a problem — staff can use "Resend QR".
 */
export async function sendAttendeeQr(attendee: Attendee, { paymentId }: { paymentId?: string | null } = {}): Promise<boolean> {
  if (!hasValidTicket(attendee)) {
    // Never email an entry QR code for an unpaid registration.
    console.warn(`Not sending QR to attendee ${attendee.id}: payment ${attendee.payment_status}`);
    return false;
  }
  try {
    const [qrPngBuffer, ticketPngBuffer, receipt, logoPngBuffer] = await Promise.all([
      generateQrPngBuffer(ticketQrContent(attendee.unique_code)),
      // The branded ticket is a nice extra: never let it block the email.
      renderTicketPng(attendee).catch((err) => {
        console.error(`Could not render ticket for attendee ${attendee.id}: ${describeError(err)}`);
        return null;
      }),
      // So is the receipt: staff can send it again from the dashboard.
      buildReceipt(attendee, { paymentId }).catch((err) => {
        console.error(`Could not make the receipt for attendee ${attendee.id}: ${describeError(err)}`);
        return null;
      }),
      brandLogoPng(),
    ]);
    await sendQrEmail({
      toEmail: attendee.email,
      fullName: attendee.full_name,
      role: attendee.role,
      language: attendee.language === "fr" ? "fr" : "en",
      qrPngBuffer,
      ticketPngBuffer,
      receipt: receipt && { pdf: receipt.pdf, filename: receipt.filename },
      logoPngBuffer,
      flyerUrl: publicBaseUrl() ? `${publicBaseUrl()}/flyer` : null,
    });
    await supabaseAdmin()
      .from("attendees")
      .update({ qr_email_sent_at: new Date().toISOString() })
      .eq("id", attendee.id);
    return true;
  } catch (err) {
    console.error(`Failed to send QR email to attendee ${attendee.id}: ${describeError(err)}`);
    return false;
  }
}

/**
 * Emails an attendee their new registration category (e.g. VIP), with their
 * unchanged QR code. Returns false (and logs) instead of throwing: the
 * category is already saved.
 */
export async function sendCategoryChangeNotice(attendee: Attendee): Promise<boolean> {
  if (!hasValidTicket(attendee)) {
    // Never email an entry QR code for an unpaid registration. Their
    // confirmation email shows the new category once they pay.
    console.warn(`Not sending category email to attendee ${attendee.id}: payment ${attendee.payment_status}`);
    return false;
  }
  try {
    const [qrPngBuffer, logoPngBuffer] = await Promise.all([
      generateQrPngBuffer(ticketQrContent(attendee.unique_code)),
      brandLogoPng(),
    ]);
    await sendCategoryChangeEmail({
      toEmail: attendee.email,
      fullName: attendee.full_name,
      role: attendee.role,
      language: attendee.language === "fr" ? "fr" : "en",
      qrPngBuffer,
      logoPngBuffer,
      flyerUrl: publicBaseUrl() ? `${publicBaseUrl()}/flyer` : null,
    });
    return true;
  } catch (err) {
    console.error(`Failed to send category email to attendee ${attendee.id}: ${describeError(err)}`);
    return false;
  }
}

/**
 * Emails the organisers that someone has registered: the list in
 * /admin → Settings plus ADMIN_NOTIFY_EMAILS. Each person gets their own copy
 * (nobody sees the other addresses), with the dashboard button only if they
 * are an admin at the time of sending. Call once, when a registration is
 * confirmed. Never throws: a failed alert must not affect the registration.
 */
export async function notifyAdminsOfRegistration(attendee: Attendee): Promise<void> {
  try {
    const to = mergeAlertRecipients(parseAdminEmails(process.env.ADMIN_NOTIFY_EMAILS), (await getSettings()).alertEmails);
    if (to.length === 0) return;
    const [admins, tickets, passport, logoPngBuffer] = await Promise.all([
      currentAdminEmails(),
      listTickets().catch(() => []),
      // Downloaded once for every recipient.
      passportForAlert(attendee),
      brandLogoPng(),
    ]);
    const base = publicBaseUrl();
    const ticketName = tickets.find((t) => t.id === attendee.ticket_type)?.name.en ?? attendee.ticket_type ?? "Unknown";
    // All at once, so a payment confirmation isn't held up by a long list.
    const results = await Promise.allSettled(
      to.map((email) =>
        sendAdminRegistrationEmail({
          to: email,
          attendee,
          ticketName,
          ...passport,
          dashboardUrl: base && admins.has(email) ? `${base}/admin` : null,
          logoPngBuffer,
        })
      )
    );
    results.forEach((result, i) => {
      if (result.status === "rejected") {
        console.error(`Failed to send the new registration alert for attendee ${attendee.id} to ${to[i]}: ${describeError(result.reason)}`);
      }
    });
  } catch (err) {
    console.error(`Failed to send the new registration alert for attendee ${attendee.id}: ${describeError(err)}`);
  }
}

/**
 * The passport for the alert, attached as uploaded. passport_path is set
 * when the upload link is handed out, so this checks the file actually
 * arrived. If it can't be read, the alert still goes out, saying it was
 * uploaded.
 */
async function passportForAlert(attendee: Attendee): Promise<{
  passportUploaded: boolean;
  passportFile?: { content: Buffer; contentType: string } | null;
}> {
  if (!attendee.passport_path) return { passportUploaded: false };
  try {
    const file = await getPassportFile(attendee.id);
    return file ? { passportUploaded: true, passportFile: file } : { passportUploaded: false };
  } catch (err) {
    console.warn(`Couldn't read the passport of attendee ${attendee.id} for the registration alert: ${describeError(err)}`);
    return { passportUploaded: true };
  }
}

/** Minutes to wait before re-sending a QR email to someone who registers twice. */
const RESEND_COOLDOWN_MINUTES = 10;

export function canResendQr(attendee: Attendee): boolean {
  if (!attendee.qr_email_sent_at) return true;
  const sentAt = new Date(attendee.qr_email_sent_at).getTime();
  return Date.now() - sentAt > RESEND_COOLDOWN_MINUTES * 60_000;
}
