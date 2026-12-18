import { escapeHtml } from "@/lib/escape-html";
import { eventNameIn, eyebrow, firstNameHtml, FONT, HAIRLINE, heading, INK, INK_3, layout, NAVY, PANEL, para, signOff, type EmailLanguage } from "@/lib/email/layout";
import { deliver, logoAttachment, pdfAttachment } from "@/lib/email/send";

// The payment receipt, sent again from the dashboard.

const RECEIPT_COPY = {
  en: {
    subject: (event: string) => `Your payment receipt for the ${event}`,
    preheader: "Your payment receipt is attached as a PDF.",
    eyebrow: "Payment receipt",
    heading: "Your payment receipt",
    greeting: (first: string) => `Dear ${first},`,
    attached: (event: string) =>
      `Thank you for your payment for the <strong style="color:${NAVY};">${event}</strong>. Your receipt is attached as a PDF.`,
    footerNote: "You are receiving this email because you paid for a registration to the conference.",
  },
  fr: {
    subject: (event: string) => `Votre reçu de paiement pour la ${event}`,
    preheader: "Votre reçu de paiement est joint en PDF.",
    eyebrow: "Reçu de paiement",
    heading: "Votre reçu de paiement",
    greeting: (first: string) => `Bonjour ${first},`,
    attached: (event: string) =>
      `Merci pour votre paiement pour la <strong style="color:${NAVY};">${event}</strong>. Votre reçu est joint en PDF.`,
    footerNote: "Vous recevez cet e-mail car vous avez payé une inscription à la conférence.",
  },
} as const;

/** The receipt's key facts in ruled rows (values must already be escaped). */
function summaryTable(rows: [string, string][]): string {
  const label = `font-family:${FONT}; color:${INK_3}; font-size:10px; font-weight:700; letter-spacing:1.5px; text-transform:uppercase;`;
  return `
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 24px; background:${PANEL}; border:1px solid ${HAIRLINE}; border-collapse:collapse;">${rows
          .map(
            ([key, value], i) => `
          <tr>
            <td width="36%" style="padding:12px 0 12px 20px; ${i ? `border-top:1px solid ${HAIRLINE};` : ""} vertical-align:top; ${label}">${key}</td>
            <td style="padding:11px 20px 11px 12px; ${i ? `border-top:1px solid ${HAIRLINE};` : ""} vertical-align:top; font-family:${FONT}; color:${INK}; font-size:14px; font-weight:600; line-height:1.5; word-break:break-word;">${value}</td>
          </tr>`
          )
          .join("")}
        </table>`;
}

/** Emails the payment receipt (PDF attached) on its own. */
export async function sendReceiptEmail({
  toEmail,
  fullName,
  pdf,
  filename,
  summary,
  logoPngBuffer,
  language = "en",
}: {
  toEmail: string;
  fullName: string;
  pdf: Buffer;
  filename: string;
  /** [label, value] rows from the receipt (receipt number, ticket, amount…). */
  summary: [string, string][];
  logoPngBuffer?: Buffer | null;
  language?: EmailLanguage;
}) {
  const t = RECEIPT_COPY[language] ?? RECEIPT_COPY.en;
  const event = eventNameIn(language);
  const firstName = firstNameHtml(fullName);
  const content = `
        ${eyebrow(t.eyebrow)}
        ${heading(t.heading)}
        ${para(t.greeting(firstName), ` color:${INK};`)}
        ${para(t.attached(escapeHtml(event)))}
        ${summaryTable(summary.map(([k, v]) => [escapeHtml(k), escapeHtml(v)]))}
        ${signOff(language)}`;
  await deliver({
    to: toEmail,
    subject: t.subject(event),
    html: layout({ language, preheader: t.preheader, hasLogo: Boolean(logoPngBuffer), content, footerNote: t.footerNote }),
    attachments: [...logoAttachment(logoPngBuffer), pdfAttachment(filename, pdf)],
  });
}
