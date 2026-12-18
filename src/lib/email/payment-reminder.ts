import { escapeHtml } from "@/lib/escape-html";
import { eyebrow, factRow, FONT, GOLD, goldButton, HAIRLINE, heading, INK, INK_2, layout, linkFallback, PANEL, para, signOff, type EmailLanguage } from "@/lib/email/layout";
import { deliver, logoAttachment } from "@/lib/email/send";

// To people who registered but haven't paid.

const REMINDER_COPY = {
  en: {
    eyebrow: "Complete your registration",
    heading: "Your place is waiting",
    preheader: "Your details are saved: complete your payment to confirm your place.",
    ticket: "TICKET",
    price: "TO PAY",
    cta: "Complete my payment",
    link: "If the button doesn't work, copy this link into your browser:",
    footerNote: "You are receiving this email because you started registering for the conference.",
  },
  fr: {
    eyebrow: "Finalisez votre inscription",
    heading: "Votre place vous attend",
    preheader: "Vos informations sont enregistrées : finalisez votre paiement pour confirmer votre place.",
    ticket: "BILLET",
    price: "À PAYER",
    cta: "Finaliser mon paiement",
    link: "Si le bouton ne fonctionne pas, copiez ce lien dans votre navigateur :",
    footerNote: "Vous recevez cet e-mail car vous avez commencé votre inscription à la conférence.",
  },
} as const;

/**
 * A payment reminder, without sending it: the dashboard previews it first.
 * `message` is the admin's text with each person's details already filled in
 * (plain text: blank lines start a paragraph). The box under it shows the
 * ticket and today's price, or `note` when they'll choose a ticket.
 */
export function buildPaymentReminderEmail({
  subject,
  message,
  payUrl,
  ticket,
  price,
  note,
  signedBy,
  signerTitle,
  hasLogo,
  language = "en",
}: {
  subject: string;
  message: string;
  payUrl: string;
  ticket: string;
  price: string | null;
  note?: string | null;
  signedBy?: string | null;
  signerTitle?: string | null;
  hasLogo: boolean;
  language?: EmailLanguage;
}): { subject: string; html: string } {
  const t = REMINDER_COPY[language] ?? REMINDER_COPY.en;
  const paragraphs = message
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p, i) => para(escapeHtml(p).replace(/\n/g, "<br />"), i === 0 ? ` color:${INK};` : ""))
    .join("\n        ");
  const summary = `
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 24px; background:${PANEL}; border:1px solid ${HAIRLINE}; border-top:3px solid ${GOLD}; border-collapse:collapse;">${factRow(t.ticket, escapeHtml(ticket), { first: true })}${price ? factRow(t.price, escapeHtml(price)) : ""}${
          note ? `<tr><td colspan="2" style="padding:12px 24px; border-top:1px solid ${HAIRLINE}; font-family:${FONT}; color:${INK_2}; font-size:13px; line-height:1.6;">${escapeHtml(note)}</td></tr>` : ""
        }
        </table>`;
  const content = `
        ${eyebrow(t.eyebrow)}
        ${heading(t.heading)}
        ${paragraphs}
        ${summary}
        ${goldButton(payUrl, t.cta, { margin: "0 0 16px" })}
        ${linkFallback(t.link, payUrl)}
        ${signOff(language, signedBy ? { name: signedBy, title: signerTitle } : null)}`;
  return { subject, html: layout({ language, preheader: t.preheader, hasLogo, content, footerNote: t.footerNote }) };
}

/** Sends a payment reminder. Replies go to `replyTo`, who gets a hidden copy if asked. */
export async function sendPaymentReminderEmail({
  toEmail,
  replyTo,
  bcc,
  logoPngBuffer,
  ...details
}: {
  toEmail: string;
  replyTo?: string | null;
  bcc?: string | null;
  logoPngBuffer?: Buffer | null;
} & Omit<Parameters<typeof buildPaymentReminderEmail>[0], "hasLogo">) {
  const { subject, html } = buildPaymentReminderEmail({ ...details, hasLogo: Boolean(logoPngBuffer) });
  await deliver({
    to: toEmail,
    subject,
    html,
    ...(replyTo ? { replyTo } : {}),
    ...(bcc ? { bcc } : {}),
    attachments: logoAttachment(logoPngBuffer),
  });
}
