import nodemailer from "nodemailer";
import { Resend } from "resend";

// Sending, whatever the email says.

export interface OutgoingEmail {
  to: string | string[];
  subject: string;
  html: string;
  attachments: { filename: string; content: Buffer; contentType: string; contentId?: string }[];
  headers?: Record<string, string>;
  /** Where replies go, when not the sending address. */
  replyTo?: string;
  /** Hidden copy, e.g. to the admin who sent it. */
  bcc?: string;
}

/** The address every email comes from: "NewSpace Africa <hello@spaceinafrica.com>". */
export function fromAddress(): string {
  const from = process.env.EMAIL_FROM;
  if (!from) throw new Error("Missing EMAIL_FROM environment variable");
  return from;
}

/** The logo shown in the header of every email (none when it couldn't be loaded). */
export const logoAttachment = (logoPngBuffer: Buffer | null | undefined): OutgoingEmail["attachments"] =>
  logoPngBuffer
    ? [{ filename: "newspace-africa-logo.png", content: logoPngBuffer, contentType: "image/png", contentId: "brand-logo.png" }]
    : [];

/** A PDF to open or save, e.g. a receipt or letter. */
export const pdfAttachment = (filename: string, content: Buffer) => ({ filename, content, contentType: "application/pdf" });

// Two ways to send, chosen by environment:
//  - SMTP (e.g. the organisation's Google Workspace account) when SMTP_HOST
//    is set. Works without any DNS changes.
//  - Resend otherwise. Needs the sending domain verified at resend.com/domains.
export async function deliver(message: OutgoingEmail): Promise<void> {
  const from = fromAddress();
  if (process.env.SMTP_HOST) {
    const port = Number(process.env.SMTP_PORT ?? 465);
    const transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
    // Throws on failure, so a failed send is never recorded as sent.
    await transport.sendMail({
      from,
      to: message.to,
      subject: message.subject,
      html: message.html,
      attachments: message.attachments.map((a) => ({
        filename: a.filename,
        content: a.content,
        contentType: a.contentType,
        ...(a.contentId ? { cid: a.contentId } : {}),
      })),
      ...(message.headers ? { headers: message.headers } : {}),
      ...(message.replyTo ? { replyTo: message.replyTo } : {}),
      ...(message.bcc ? { bcc: message.bcc } : {}),
    });
    return;
  }

  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) throw new Error("Missing RESEND_API_KEY (or SMTP_HOST) environment variable");
  const { error } = await new Resend(apiKey).emails.send({ from, ...message });

  // The Resend SDK reports API failures in `error` rather than throwing, so
  // surface them — otherwise a failed send would be recorded as sent.
  if (error) {
    throw new Error(`Resend error: ${error.message}`);
  }
}
