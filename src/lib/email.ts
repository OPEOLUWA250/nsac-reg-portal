import nodemailer from "nodemailer";
import { Resend } from "resend";
import { escapeHtml } from "@/lib/escape-html";
import { EVENT_INFO } from "@/lib/event-info";
import { formatDeadline } from "@/lib/deadline-time";
import { publicBaseUrl } from "@/lib/public-url";
import { buildIcs, googleCalendarUrl, icsFilename, outlookCalendarUrl } from "@/lib/calendar";
import { buildAdminRegistrationEmail } from "@/lib/admin-registration-email";

// Every email shares one letterhead layout: a navy band with the logo and
// the dates, a thin gold rule, a white page with a left-aligned letter, a
// credential card for the registration, the entry QR code and a sign-off.
// Tables and inline styles only, so it holds up in Gmail, Outlook and phone
// mail apps. Brand colours and fonts come from DESIGN.md (email HTML can't
// read the site's CSS); clients that can't load Raleway or DM Sans fall back
// to Helvetica or Arial.

const NAVY = "#03416A";
const GOLD = "#F09F07";
// Gold text on white is too faint: labels use the darker gold.
const GOLD_INK = "#8A5300";
const INK = "#232323";
const INK_2 = "#454B52";
const INK_3 = "#5E6670";
const IVORY = "#F4F2EE";
const PANEL = "#FAF8F4";
const HAIRLINE = "#E6E1D8";
const FONT = "'DM Sans', 'Helvetica Neue', Helvetica, Arial, sans-serif";
const DISPLAY = "Raleway, 'Helvetica Neue', Helvetica, Arial, sans-serif";

export type EmailLanguage = "en" | "fr";

// Category names in the attendee's language (the form only lists some).
const CATEGORY_NAMES: Record<EmailLanguage, Record<string, string>> = {
  en: { delegate: "Delegate", speaker: "Speaker", media: "Media", exhibitor: "Exhibitor", vip: "VIP", host: "Host", staff: "Staff" },
  fr: { delegate: "Délégué(e)", speaker: "Intervenant(e)", media: "Médias", exhibitor: "Exposant(e)", vip: "VIP", host: "Hôte", staff: "Équipe" },
};

/** "vip" -> "VIP", "delegate" -> "Délégué(e)" in French; unknown ones capitalised. Not escaped. */
export function categoryName(role: string, language: EmailLanguage): string {
  return CATEGORY_NAMES[language]?.[role.toLowerCase()] ?? role.charAt(0).toUpperCase() + role.slice(1);
}

const LAYOUT_COPY = {
  en: {
    category: "REGISTRATION CATEGORY",
    name: "NAME",
    dates: "DATES",
    venue: "VENUE",
    entryPass: "YOUR ENTRY PASS",
    calendar: "Add to your calendar",
    saveDate: "SAVE THE DATE",
    calendarAttached: "A calendar invite is also attached: open it to add the conference to any calendar.",
    flyerCta: "Create your “I’m attending” flyer for LinkedIn",
    regards: "Kind regards,",
    team: "The NewSpace Africa Conference team",
    questions: "Questions? Simply reply to this email.",
  },
  fr: {
    category: "CATÉGORIE D’INSCRIPTION",
    name: "NOM",
    dates: "DATES",
    venue: "LIEU",
    entryPass: "VOTRE ACCÈS",
    calendar: "Ajouter à votre agenda",
    saveDate: "RÉSERVEZ LA DATE",
    calendarAttached: "Une invitation d'agenda est également jointe : ouvrez-la pour ajouter la conférence à n'importe quel agenda.",
    flyerCta: "Créez votre visuel « J’y serai » pour LinkedIn",
    regards: "Bien cordialement,",
    team: "L’équipe de la Conférence NewSpace Africa",
    questions: "Des questions ? Répondez simplement à cet e-mail.",
  },
} as const;

// ---------- building blocks (all values must already be escaped) ----------

const eyebrow = (text: string, align = "left") =>
  `<p style="margin:0 0 12px; font-family:${FONT}; color:${GOLD_INK}; font-size:11px; font-weight:700; letter-spacing:2.5px; text-transform:uppercase; text-align:${align};">${text}</p>`;

const heading = (text: string) =>
  `<h1 style="margin:0 0 24px; font-family:${DISPLAY}; color:${NAVY}; font-size:26px; line-height:1.25; font-weight:800;">${text}</h1>`;

const para = (html: string, style = "") =>
  `<p style="margin:0 0 16px; font-family:${FONT}; color:${INK_2}; font-size:15px; line-height:1.7;${style}">${html}</p>`;

/**
 * The registration at a glance: the category in white on a brand-blue panel
 * with a gold top edge (as on the badge), then name, dates and venue in
 * ruled rows on a warm panel.
 */
function credentialCard({ category, name, note, language }: { category: string; name: string; note: string; language: EmailLanguage }): string {
  const t = LAYOUT_COPY[language];
  // Long names ("Intervenant(e)") get smaller, so they fit on a phone.
  const size = category.length > 10 ? 22 : category.length > 8 ? 26 : 32;
  const label = `font-family:${FONT}; color:${INK_3}; font-size:10px; font-weight:700; letter-spacing:1.5px;`;
  const row = (key: string, value: string) => `
          <tr>
            <td width="32%" style="padding:12px 0 12px 24px; border-top:1px solid ${HAIRLINE}; vertical-align:top; ${label}">${key}</td>
            <td style="padding:11px 24px 11px 12px; border-top:1px solid ${HAIRLINE}; vertical-align:top; font-family:${FONT}; color:${INK}; font-size:14px; font-weight:600; line-height:1.5;">${value}</td>
          </tr>`;
  return `
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 28px; background:${PANEL}; border:1px solid ${HAIRLINE}; border-collapse:collapse;">
          <tr>
            <td colspan="2" style="padding:28px 24px 26px; background:${NAVY}; border-top:3px solid ${GOLD}; text-align:center;">
              <p style="margin:0; font-family:${FONT}; color:${GOLD}; font-size:10px; font-weight:700; letter-spacing:2.5px;">${t.category}</p>
              <p style="margin:12px 0 0; font-family:${DISPLAY}; color:#ffffff; font-size:${size}px; line-height:1.2; font-weight:800; letter-spacing:${size > 26 ? 4 : 2}px; text-transform:uppercase; word-break:break-word;">${category}</p>
              <table role="presentation" cellpadding="0" cellspacing="0" style="margin:16px auto 14px;"><tr><td style="width:36px; height:2px; background:${GOLD}; font-size:1px; line-height:2px;">&nbsp;</td></tr></table>
              <p style="margin:0; font-family:${FONT}; color:#C9D7E2; font-size:12px; line-height:1.6;">${note}</p>
            </td>
          </tr>${row(t.name, name)}${row(t.dates, EVENT_INFO.date[language])}${row(t.venue, EVENT_INFO.place[language])}
        </table>`;
}

/**
 * "Add to your calendar" links and the "I'm attending" flyer button, at the
 * end of every email. Apple Calendar opens the .ics from our site (only when
 * the public address is configured; the invite is attached too).
 */
function extras({ language, flyerUrl }: { language: EmailLanguage; flyerUrl?: string | null }): string {
  const t = LAYOUT_COPY[language];
  const base = publicBaseUrl();
  const links = [
    { label: "Google", href: googleCalendarUrl(language) },
    { label: "Outlook", href: outlookCalendarUrl(language) },
    ...(base ? [{ label: "Apple", href: `${base}/api/calendar?lang=${language}` }] : []),
  ];
  const button = `display:inline-block; background:#ffffff; border:1px solid ${NAVY}; border-radius:4px; padding:10px 14px; font-family:${FONT}; color:${NAVY}; font-size:13px; font-weight:700; text-decoration:none; white-space:nowrap;`;
  // A "save the date" panel: the dates and venue, a button per calendar
  // app, and a note about the attached invite (for any other calendar).
  return `
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:28px 0 0; background:${PANEL}; border:1px solid ${HAIRLINE}; border-collapse:collapse;">
          <tr>
            <td style="padding:24px 16px 22px; text-align:center;">
              ${eyebrow(t.saveDate, "center")}
              <p style="margin:0; font-family:${DISPLAY}; color:${NAVY}; font-size:20px; line-height:1.3; font-weight:800;">${EVENT_INFO.date[language]}</p>
              <p style="margin:4px 0 18px; font-family:${FONT}; color:${INK_3}; font-size:13px; line-height:1.5;">${EVENT_INFO.place[language]}</p>
              <p style="margin:0 0 10px; font-family:${FONT}; color:${INK_2}; font-size:13px; font-weight:600;">${t.calendar}</p>
              <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 auto;">
                <tr>${links.map((l) => `<td style="padding:0 3px;"><a href="${escapeHtml(l.href)}" style="${button}">${l.label}</a></td>`).join("")}</tr>
              </table>
              <p style="margin:14px auto 0; max-width:380px; font-family:${FONT}; color:${INK_3}; font-size:12px; line-height:1.6;">${t.calendarAttached}</p>
            </td>
          </tr>
        </table>${
          flyerUrl
            ? `
        <p style="margin:24px 0 0; text-align:center;"><a href="${escapeHtml(flyerUrl)}" style="display:inline-block; background:${NAVY}; border:1px solid ${NAVY}; border-radius:4px; padding:13px 22px; font-family:${FONT}; color:#ffffff; font-size:14px; font-weight:700; text-decoration:none;">${t.flyerCta}</a></p>`
            : ""
        }`;
}

/** The conference days as an .ics invite (goes with the calendar links). */
const calendarAttachment = (language: EmailLanguage) => ({
  filename: icsFilename(),
  content: Buffer.from(buildIcs(language)),
  contentType: "text/calendar",
});

/** The entry QR code in a hairline frame, with what to do with it. */
function entryPass({ text, qrAlt, note, language }: { text: string; qrAlt: string; note?: string; language: EmailLanguage }): string {
  return `
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid ${HAIRLINE};">
          <tr>
            <td style="padding:30px 0 4px; text-align:center;">
              ${eyebrow(LAYOUT_COPY[language].entryPass, "center")}
              ${para(text, " text-align:center;")}
              <table role="presentation" cellpadding="0" cellspacing="0" style="margin:6px auto 0; border:1px solid ${HAIRLINE}; background:#ffffff;">
                <tr><td style="padding:14px;"><img src="cid:checkin-qr.png" alt="${qrAlt}" width="180" height="180" style="display:block; width:180px; height:180px;" /></td></tr>
              </table>
              ${note ? `<p style="margin:14px 0 0; font-family:${FONT}; color:${INK_3}; font-size:13px; line-height:1.6;">${note}</p>` : ""}
            </td>
          </tr>
        </table>`;
}

function signOff(language: EmailLanguage): string {
  const t = LAYOUT_COPY[language];
  return `
        <p style="margin:32px 0 0; font-family:${FONT}; color:${INK_2}; font-size:15px; line-height:1.7;">${t.regards}<br /><strong style="color:${INK};">${t.team}</strong></p>`;
}

/** The letterhead page around an email's content. */
function layout({
  language,
  preheader,
  hasLogo,
  content,
  footerNote,
}: {
  language: EmailLanguage;
  preheader: string;
  hasLogo: boolean;
  content: string;
  footerNote: string;
}): string {
  const t = LAYOUT_COPY[language];
  const brand = hasLogo
    ? `<img src="cid:brand-logo.png" alt="NewSpace Africa Conference" width="140" height="52" style="display:block; width:140px; height:52px; border:0;" />`
    : `<span style="font-family:${DISPLAY}; color:#ffffff; font-size:17px; font-weight:800;">NewSpace Africa Conference</span>`;
  return `<!doctype html>
<html lang="${language}">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="color-scheme" content="light" />
<meta name="supported-color-schemes" content="light" />
<link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;600;700&amp;family=Raleway:wght@800&amp;display=swap" rel="stylesheet" />
</head>
<body style="margin:0; padding:0; background:${IVORY};">
  <div style="display:none; max-height:0; overflow:hidden; opacity:0; color:${IVORY};">${preheader}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${IVORY};">
    <tr>
      <td align="center" style="padding:36px 12px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px; background:#ffffff; border:1px solid ${HAIRLINE};">
          <tr>
            <td style="background:${NAVY}; padding:24px 32px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="vertical-align:middle;">${brand}</td>
                  <td align="right" style="vertical-align:middle; font-family:${FONT}; color:#ffffff; font-size:11px; font-weight:700; letter-spacing:1.5px; line-height:1.7; text-transform:uppercase; text-align:right;">
                    ${EVENT_INFO.date[language]}<br /><span style="color:#B9CCDA;">${EVENT_INFO.place[language]}</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr><td style="height:3px; background:${GOLD}; font-size:1px; line-height:3px;">&nbsp;</td></tr>
          <tr>
            <td style="padding:44px 36px 40px;">
${content}
            </td>
          </tr>
        </table>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
          <tr>
            <td style="padding:24px 24px 0; text-align:center; font-family:${FONT}; color:${INK_3}; font-size:12px; line-height:1.7;">
              <strong style="color:${INK_2}; white-space:nowrap;">${escapeHtml(EVENT_INFO.name[language])}</strong> &nbsp;·&nbsp; <span style="white-space:nowrap;">${EVENT_INFO.date[language]}</span> &nbsp;·&nbsp; <span style="white-space:nowrap;">${EVENT_INFO.place[language]}</span><br />
              ${t.questions}<br />
              <span style="color:#8A929B;">${footerNote}</span>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

const logoAttachment = (logoPngBuffer: Buffer) => ({
  filename: "newspace-africa-logo.png",
  content: logoPngBuffer,
  contentType: "image/png",
  contentId: "brand-logo.png",
});

// ---------- registration confirmed ----------

const COPY = {
  en: {
    subject: (event: string) => `You're registered for the ${event}: your check-in QR code`,
    preheader: "Your place is confirmed. Your entry QR code is inside.",
    eyebrow: "Registration confirmed",
    heading: "Your place is confirmed",
    greeting: (first: string) => `Dear ${first},`,
    thanks: (event: string) =>
      `Thank you for registering for the <strong style="color:${NAVY};">${event}</strong>. We look forward to welcoming you.`,
    instructions: "Present this QR code at the registration desk, on your phone or printed. It checks you in and prints your badge.",
    qrAlt: "Your check-in QR code",
    ticketAttached: "Your ticket is also attached, ready to save or print.",
    receiptAttached: "Your payment receipt is attached as a PDF, for your accounts.",
    categoryNote: "Shown on your badge when you check in.",
    footerNote: "You are receiving this email because you registered for the conference.",
  },
  fr: {
    subject: (event: string) => `Votre inscription à la ${event} est confirmée : votre QR code d'accès`,
    preheader: "Votre place est confirmée. Votre QR code d'accès est à l'intérieur.",
    eyebrow: "Inscription confirmée",
    heading: "Votre place est confirmée",
    greeting: (first: string) => `Bonjour ${first},`,
    thanks: (event: string) =>
      `Merci pour votre inscription à la <strong style="color:${NAVY};">${event}</strong>. Nous nous réjouissons de vous accueillir.`,
    instructions:
      "Présentez ce QR code à l'accueil, sur votre téléphone ou imprimé. Il sert à enregistrer votre arrivée et à imprimer votre badge.",
    qrAlt: "Votre QR code d'accès",
    ticketAttached: "Votre billet est également joint, pour l'enregistrer ou l'imprimer.",
    receiptAttached: "Votre reçu de paiement est joint en PDF, pour votre comptabilité.",
    categoryNote: "Indiquée sur votre badge lors de votre enregistrement.",
    footerNote: "Vous recevez cet e-mail suite à votre inscription à la conférence.",
  },
} as const;

interface SendQrEmailArgs {
  toEmail: string;
  fullName: string;
  qrPngBuffer: Buffer;
  /** Branded ticket image, attached as a file when available. */
  ticketPngBuffer?: Buffer | null;
  /** Payment receipt (PDF), attached when they paid. */
  receipt?: { pdf: Buffer; filename: string } | null;
  /** White conference logo, shown in the email header when available. */
  logoPngBuffer?: Buffer | null;
  /** Link to the "I'm attending" flyer maker, shown as a button when set. */
  flyerUrl?: string | null;
  eventName?: string;
  role?: string;
  language?: EmailLanguage;
}

export async function sendQrEmail({
  toEmail,
  fullName,
  qrPngBuffer,
  ticketPngBuffer,
  receipt,
  logoPngBuffer,
  flyerUrl,
  eventName,
  role,
  language = "en",
}: SendQrEmailArgs) {
  const fromAddress = process.env.EMAIL_FROM;
  if (!fromAddress) {
    throw new Error("Missing EMAIL_FROM environment variable");
  }

  const t = COPY[language] ?? COPY.en;
  // The event's name in the email's language ("Conférence NewSpace Africa 2027").
  const event = eventName ?? EVENT_INFO.name[language === "fr" ? "fr" : "en"];

  // Everything that came from a registrant is escaped before it goes into HTML.
  const firstName = escapeHtml(fullName.trim().split(/\s+/)[0] || fullName);
  const safeRole = role ? escapeHtml(categoryName(role, language)) : "";

  const content = `
        ${eyebrow(t.eyebrow)}
        ${heading(t.heading)}
        ${para(t.greeting(firstName), ` color:${INK};`)}
        ${para(t.thanks(escapeHtml(event)))}
        ${safeRole ? credentialCard({ category: safeRole, name: escapeHtml(fullName.trim()), note: t.categoryNote, language }) : ""}
        ${entryPass({
          text: t.instructions,
          qrAlt: t.qrAlt,
          note: [ticketPngBuffer ? t.ticketAttached : "", receipt ? t.receiptAttached : ""].filter(Boolean).join(" ") || undefined,
          language,
        })}
        ${extras({ language, flyerUrl })}
        ${signOff(language)}`;

  const message: OutgoingEmail = {
    from: fromAddress,
    to: toEmail,
    subject: t.subject(event),
    attachments: [
      {
        filename: "checkin-qr.png",
        content: qrPngBuffer,
        contentType: "image/png",
        contentId: "checkin-qr.png",
      },
      ...(logoPngBuffer ? [logoAttachment(logoPngBuffer)] : []),
      ...(ticketPngBuffer
        ? [{ filename: "newspace-africa-2027-ticket.png", content: ticketPngBuffer, contentType: "image/png" }]
        : []),
      ...(receipt ? [{ filename: receipt.filename, content: receipt.pdf, contentType: "application/pdf" }] : []),
      calendarAttachment(language),
    ],
    html: layout({ language, preheader: t.preheader, hasLogo: Boolean(logoPngBuffer), content, footerNote: t.footerNote }),
  };

  await deliver(message);
}

// ---------- payment receipt (sent again from the dashboard) ----------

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
  const fromAddress = process.env.EMAIL_FROM;
  if (!fromAddress) throw new Error("Missing EMAIL_FROM environment variable");
  const t = RECEIPT_COPY[language] ?? RECEIPT_COPY.en;
  const event = EVENT_INFO.name[language === "fr" ? "fr" : "en"];
  const firstName = escapeHtml(fullName.trim().split(/\s+/)[0] || fullName);
  const content = `
        ${eyebrow(t.eyebrow)}
        ${heading(t.heading)}
        ${para(t.greeting(firstName), ` color:${INK};`)}
        ${para(t.attached(escapeHtml(event)))}
        ${summaryTable(summary.map(([k, v]) => [escapeHtml(k), escapeHtml(v)]))}
        ${signOff(language)}`;
  await deliver({
    from: fromAddress,
    to: toEmail,
    subject: t.subject(event),
    html: layout({ language, preheader: t.preheader, hasLogo: Boolean(logoPngBuffer), content, footerNote: t.footerNote }),
    attachments: [...(logoPngBuffer ? [logoAttachment(logoPngBuffer)] : []), { filename, content: pdf, contentType: "application/pdf" }],
  });
}

// ---------- student code ----------

const STUDENT_COPY = {
  en: {
    subject: (event: string) => `Your student code for the ${event}`,
    preheader: "Your personal code for the Student ticket.",
    eyebrow: "Student ticket",
    heading: "Your student code",
    greeting: (first: string) => (first ? `Dear ${first},` : "Hello,"),
    intro: "Thank you for sending your student ID. Here is your personal code for the Student ticket:",
    how: "On the registration form, choose the <strong>Student</strong> ticket on the last step and enter this code.",
    only: (email: string, until: string) =>
      `It only works with this email address (${email}) and can be used once, until ${until}.`,
    cta: "Register now",
    footerNote: "You are receiving this email because you asked for a student code.",
  },
  fr: {
    subject: (event: string) => `Votre code étudiant pour la ${event}`,
    preheader: "Votre code personnel pour le billet Étudiant.",
    eyebrow: "Billet étudiant",
    heading: "Votre code étudiant",
    greeting: (first: string) => (first ? `Bonjour ${first},` : "Bonjour,"),
    intro: "Merci de nous avoir envoyé votre carte d'étudiant. Voici votre code personnel pour le billet Étudiant :",
    how: "Sur le formulaire d'inscription, choisissez le billet <strong>Étudiant</strong> à la dernière étape et saisissez ce code.",
    only: (email: string, until: string) =>
      `Il ne fonctionne qu'avec cette adresse e-mail (${email}) et ne peut être utilisé qu'une fois, jusqu'au ${until}.`,
    cta: "S'inscrire",
    footerNote: "Vous recevez cet e-mail suite à votre demande de code étudiant.",
  },
} as const;

/** Emails a student their personal code (sent from /admin/student-codes). */
export async function sendStudentCodeEmail({
  toEmail,
  name,
  code,
  expiresAt,
  registerUrl,
  logoPngBuffer,
  language = "en",
}: {
  toEmail: string;
  name: string;
  code: string;
  expiresAt: string;
  registerUrl: string;
  logoPngBuffer?: Buffer | null;
  language?: EmailLanguage;
}) {
  const fromAddress = process.env.EMAIL_FROM;
  if (!fromAddress) throw new Error("Missing EMAIL_FROM environment variable");
  const t = STUDENT_COPY[language] ?? STUDENT_COPY.en;
  const event = EVENT_INFO.name[language === "fr" ? "fr" : "en"];
  const until = formatDeadline(expiresAt, language === "fr" ? "fr" : "en");
  const firstName = escapeHtml(name.trim().split(/\s+/)[0] ?? "");

  const content = `
        ${eyebrow(t.eyebrow)}
        ${heading(t.heading)}
        ${para(t.greeting(firstName), ` color:${INK};`)}
        ${para(t.intro)}
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 24px; background:${PANEL}; border:1px solid ${HAIRLINE}; border-top:3px solid ${GOLD}; border-collapse:collapse;">
          <tr><td style="padding:22px 16px; text-align:center; font-family:'Courier New', Courier, monospace; color:${NAVY}; font-size:28px; font-weight:700; letter-spacing:4px;">${escapeHtml(code)}</td></tr>
        </table>
        ${para(t.how)}
        ${para(t.only(escapeHtml(toEmail), until), ` color:${INK_3}; font-size:14px;`)}
        <p style="margin:8px 0 0;"><a href="${escapeHtml(registerUrl)}" style="display:inline-block; background:${GOLD}; border-radius:4px; padding:13px 24px; font-family:${FONT}; color:#000000; font-size:15px; font-weight:700; text-decoration:none;">${t.cta}</a></p>
        ${extras({ language })}
        ${signOff(language)}`;

  await deliver({
    from: fromAddress,
    to: toEmail,
    subject: t.subject(event),
    attachments: [...(logoPngBuffer ? [logoAttachment(logoPngBuffer)] : []), calendarAttachment(language)],
    html: layout({ language, preheader: t.preheader, hasLogo: Boolean(logoPngBuffer), content, footerNote: t.footerNote }),
  });
}

// ---------- payment reminder (registered, not paid) ----------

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
  const label = `font-family:${FONT}; color:${INK_3}; font-size:10px; font-weight:700; letter-spacing:1.5px;`;
  const row = (key: string, value: string, first: boolean) => `
          <tr>
            <td width="32%" style="padding:12px 0 12px 24px;${first ? "" : ` border-top:1px solid ${HAIRLINE};`} vertical-align:top; ${label}">${key}</td>
            <td style="padding:11px 24px 11px 12px;${first ? "" : ` border-top:1px solid ${HAIRLINE};`} vertical-align:top; font-family:${FONT}; color:${INK}; font-size:14px; font-weight:600; line-height:1.5;">${value}</td>
          </tr>`;
  const summary = `
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 24px; background:${PANEL}; border:1px solid ${HAIRLINE}; border-top:3px solid ${GOLD}; border-collapse:collapse;">${row(t.ticket, escapeHtml(ticket), true)}${price ? row(t.price, escapeHtml(price), false) : ""}${
          note ? `<tr><td colspan="2" style="padding:12px 24px; border-top:1px solid ${HAIRLINE}; font-family:${FONT}; color:${INK_2}; font-size:13px; line-height:1.6;">${escapeHtml(note)}</td></tr>` : ""
        }
        </table>`;
  const safeUrl = escapeHtml(payUrl);
  const signature = signedBy
    ? `
        <p style="margin:32px 0 0; font-family:${FONT}; color:${INK_2}; font-size:15px; line-height:1.7;">${LAYOUT_COPY[language].regards}<br /><strong style="color:${INK};">${escapeHtml(signedBy)}</strong>${signerTitle ? `<br />${escapeHtml(signerTitle)}` : ""}<br />${LAYOUT_COPY[language].team}</p>`
    : signOff(language);
  const content = `
        ${eyebrow(t.eyebrow)}
        ${heading(t.heading)}
        ${paragraphs}
        ${summary}
        <p style="margin:0 0 16px;"><a href="${safeUrl}" style="display:inline-block; background:${GOLD}; border-radius:4px; padding:14px 26px; font-family:${FONT}; color:#000000; font-size:15px; font-weight:700; text-decoration:none;">${t.cta}</a></p>
        <p style="margin:0; font-family:${FONT}; color:${INK_3}; font-size:12px; line-height:1.6;">${t.link}<br /><a href="${safeUrl}" style="color:${NAVY}; word-break:break-all;">${safeUrl}</a></p>
        ${signature}`;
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
  const fromAddress = process.env.EMAIL_FROM;
  if (!fromAddress) throw new Error("Missing EMAIL_FROM environment variable");
  const { subject, html } = buildPaymentReminderEmail({ ...details, hasLogo: Boolean(logoPngBuffer) });
  await deliver({
    from: fromAddress,
    to: toEmail,
    subject,
    html,
    ...(replyTo ? { replyTo } : {}),
    ...(bcc ? { bcc } : {}),
    attachments: logoPngBuffer ? [logoAttachment(logoPngBuffer)] : [],
  });
}

// ---------- new admin (from the Admins page) ----------

const ADMIN_ACCESS = {
  admin: "You can see who has registered and who has paid, download the list, see media accreditation submissions, and check people in with the scanner.",
  super_admin: "As a super admin you can manage everything: registrations, tickets and prices, codes, booths, media accreditation, settings and other admins.",
} as const;

/**
 * Invites a new admin to set their password. English only, like the admin.
 * Replies go to the super admin who added them.
 */
export async function sendAdminInvitationEmail({
  toEmail,
  role,
  invitedBy,
  passwordUrl,
  signInUrl,
  expiresAt,
  logoPngBuffer,
}: {
  toEmail: string;
  role: keyof typeof ADMIN_ACCESS;
  invitedBy: string;
  /** One-time link (src/lib/server/admin-invitation.ts). */
  passwordUrl: string;
  signInUrl: string;
  expiresAt: string;
  logoPngBuffer?: Buffer | null;
}) {
  const fromAddress = process.env.EMAIL_FROM;
  if (!fromAddress) throw new Error("Missing EMAIL_FROM environment variable");
  const event = escapeHtml(EVENT_INFO.name.en);
  const link = escapeHtml(passwordUrl);
  const signIn = escapeHtml(signInUrl);
  const content = `
        ${eyebrow("Admin access")}
        ${heading("Set your password to get started")}
        ${para("Hello,", ` color:${INK};`)}
        ${para(`${escapeHtml(invitedBy)} has added you to the registration admin for ${event}. ${ADMIN_ACCESS[role]}`)}
        <p style="margin:8px 0 24px;"><a href="${link}" style="display:inline-block; background:${GOLD}; border-radius:4px; padding:14px 26px; font-family:${FONT}; color:#000000; font-size:15px; font-weight:700; text-decoration:none;">Set my password</a></p>
        ${para(`The link is only for you. It works once, until ${escapeHtml(formatDeadline(expiresAt, "en"))}.`)}
        ${para(`Once it's set, sign in with ${escapeHtml(toEmail)} and your password at <a href="${signIn}" style="color:${NAVY}; word-break:break-all;">${signIn}</a>`)}
        <p style="margin:24px 0 0; font-family:${FONT}; color:${INK_3}; font-size:12px; line-height:1.6;">If the button doesn't work, copy this link into your browser:<br /><a href="${link}" style="color:${NAVY}; word-break:break-all;">${link}</a></p>
        ${signOff("en")}`;
  await deliver({
    from: fromAddress,
    to: toEmail,
    replyTo: invitedBy,
    subject: `Set your password: ${EVENT_INFO.name.en} admin`,
    attachments: logoPngBuffer ? [logoAttachment(logoPngBuffer)] : [],
    html: layout({
      language: "en",
      preheader: "You've been added to the registration admin. Set your password to sign in.",
      hasLogo: Boolean(logoPngBuffer),
      content,
      footerNote: "You are receiving this email because someone gave this address admin access. If you weren't expecting it, you can ignore it.",
    }),
  });
}

// ---------- category changed (from the dashboard) ----------

const CATEGORY_COPY = {
  en: {
    subject: (event: string, vip: boolean) =>
      vip ? `You're a VIP guest at the ${event}` : `Your registration category for the ${event} has changed`,
    preheader: (category: string, vip: boolean) =>
      vip ? "You are now a VIP guest. Your entry QR code is inside." : `Your registration category is now ${category}.`,
    eyebrow: (vip: boolean) => (vip ? "VIP invitation" : "Registration update"),
    heading: (vip: boolean) => (vip ? "Welcome as our VIP guest" : "Your registration category has been updated"),
    greeting: (first: string) => `Dear ${first},`,
    changed: (event: string, category: string, vip: boolean) =>
      vip
        ? `We are delighted to confirm that your registration for the <strong style="color:${NAVY};">${event}</strong> has been upgraded to <strong>VIP</strong>.`
        : `Your registration category for the <strong style="color:${NAVY};">${event}</strong> has been updated to <strong>${category}</strong>.`,
    badge: "Shown on your badge when you check in.",
    qrText: "Your QR code has not changed. Present it at the registration desk, on your phone or printed.",
    qrAlt: "Your check-in QR code",
    footerNote: "You are receiving this email because you registered for the conference.",
  },
  fr: {
    subject: (event: string, vip: boolean) =>
      vip ? `Vous êtes invité(e) VIP à la ${event}` : `Votre catégorie d'inscription à la ${event} a changé`,
    preheader: (category: string, vip: boolean) =>
      vip ? "Vous êtes désormais invité(e) VIP. Votre QR code d'accès est à l'intérieur." : `Votre catégorie d'inscription est désormais ${category}.`,
    eyebrow: (vip: boolean) => (vip ? "Invitation VIP" : "Mise à jour de votre inscription"),
    heading: (vip: boolean) => (vip ? "Bienvenue parmi nos invités VIP" : "Votre catégorie d'inscription a été mise à jour"),
    greeting: (first: string) => `Bonjour ${first},`,
    changed: (event: string, category: string, vip: boolean) =>
      vip
        ? `Nous avons le plaisir de vous confirmer que votre inscription à la <strong style="color:${NAVY};">${event}</strong> passe en catégorie <strong>VIP</strong>.`
        : `Votre catégorie d'inscription à la <strong style="color:${NAVY};">${event}</strong> est désormais <strong>${category}</strong>.`,
    badge: "Indiquée sur votre badge lors de votre enregistrement.",
    qrText: "Votre QR code ne change pas. Présentez-le à l'accueil, sur votre téléphone ou imprimé.",
    qrAlt: "Votre QR code d'accès",
    footerNote: "Vous recevez cet e-mail suite à votre inscription à la conférence.",
  },
} as const;

/**
 * Tells an attendee an admin changed their registration category (from the
 * dashboard), with their unchanged QR code. Becoming a VIP gets its own wording.
 */
export async function sendCategoryChangeEmail({
  toEmail,
  fullName,
  role,
  qrPngBuffer,
  logoPngBuffer,
  flyerUrl,
  language = "en",
}: {
  toEmail: string;
  fullName: string;
  role: string;
  qrPngBuffer: Buffer;
  logoPngBuffer?: Buffer | null;
  /** Link to the "I'm attending" flyer maker, shown as a button when set. */
  flyerUrl?: string | null;
  language?: EmailLanguage;
}) {
  const fromAddress = process.env.EMAIL_FROM;
  if (!fromAddress) throw new Error("Missing EMAIL_FROM environment variable");
  const t = CATEGORY_COPY[language] ?? CATEGORY_COPY.en;
  const vip = role === "vip";
  const event = EVENT_INFO.name[language === "fr" ? "fr" : "en"];
  const category = escapeHtml(categoryName(role, language));
  const firstName = escapeHtml(fullName.trim().split(/\s+/)[0] || fullName);

  const content = `
        ${eyebrow(t.eyebrow(vip))}
        ${heading(t.heading(vip))}
        ${para(t.greeting(firstName), ` color:${INK};`)}
        ${para(t.changed(escapeHtml(event), category, vip))}
        ${credentialCard({ category, name: escapeHtml(fullName.trim()), note: t.badge, language })}
        ${entryPass({ text: t.qrText, qrAlt: t.qrAlt, language })}
        ${extras({ language, flyerUrl })}
        ${signOff(language)}`;

  await deliver({
    from: fromAddress,
    to: toEmail,
    subject: t.subject(event, vip),
    attachments: [
      { filename: "checkin-qr.png", content: qrPngBuffer, contentType: "image/png", contentId: "checkin-qr.png" },
      ...(logoPngBuffer ? [logoAttachment(logoPngBuffer)] : []),
      calendarAttachment(language),
    ],
    html: layout({ language, preheader: t.preheader(category, vip), hasLogo: Boolean(logoPngBuffer), content, footerNote: t.footerNote }),
  });
}

// ---------- invitation letter (sent by an admin from the dashboard) ----------

const LETTER_COPY = {
  en: {
    subject: (event: string) => `Your invitation letter for the ${event}`,
    preheader: "Your invitation letter is attached, to support your visa application.",
    eyebrow: "Invitation letter",
    heading: "Your invitation letter",
    greeting: (first: string) => `Dear ${first},`,
    attached: (event: string) =>
      `As requested, your invitation letter for the <strong style="color:${NAVY};">${event}</strong> is attached as a PDF, to support your visa application.`,
    use: "Print it, or attach it to your application. If any detail in it needs correcting, simply reply to this email.",
    regards: "Kind regards,",
    footerNote: "You are receiving this email because you asked for an invitation letter when you registered.",
  },
  fr: {
    subject: (event: string) => `Votre lettre d'invitation pour la ${event}`,
    preheader: "Votre lettre d'invitation est jointe, à l'appui de votre demande de visa.",
    eyebrow: "Lettre d'invitation",
    heading: "Votre lettre d'invitation",
    greeting: (first: string) => `Bonjour ${first},`,
    attached: (event: string) =>
      `Comme demandé, vous trouverez ci-joint, au format PDF, votre lettre d'invitation pour la <strong style="color:${NAVY};">${event}</strong>, à l'appui de votre demande de visa.`,
    use: "Imprimez-la ou joignez-la à votre dossier. Si une information doit être corrigée, répondez simplement à cet e-mail.",
    regards: "Bien cordialement,",
    footerNote: "Vous recevez cet e-mail car vous avez demandé une lettre d'invitation lors de votre inscription.",
  },
} as const;

/**
 * The invitation letter email, without sending it: the dashboard shows it
 * before an admin sends it. The letter itself is the attached PDF.
 */
export function buildInvitationLetterEmail({
  fullName,
  signatoryName,
  signatoryTitle,
  hasLogo,
  language = "en",
}: {
  fullName: string;
  signatoryName: string;
  signatoryTitle?: string | null;
  hasLogo: boolean;
  language?: EmailLanguage;
}): { subject: string; html: string } {
  const t = LETTER_COPY[language] ?? LETTER_COPY.en;
  const event = EVENT_INFO.name[language === "fr" ? "fr" : "en"];
  const firstName = escapeHtml(fullName.trim().split(/\s+/)[0] || fullName);
  const lines = [signatoryTitle ? escapeHtml(signatoryTitle) : null, LAYOUT_COPY[language].team].filter(Boolean);
  const content = `
        ${eyebrow(t.eyebrow)}
        ${heading(t.heading)}
        ${para(t.greeting(firstName), ` color:${INK};`)}
        ${para(t.attached(escapeHtml(event)))}
        ${para(t.use)}
        <p style="margin:32px 0 0; font-family:${FONT}; color:${INK_2}; font-size:15px; line-height:1.7;">${t.regards}<br /><strong style="color:${INK};">${escapeHtml(signatoryName)}</strong>${lines.map((s) => `<br />${s}`).join("")}</p>`;
  return {
    subject: t.subject(event),
    html: layout({ language, preheader: t.preheader, hasLogo, content, footerNote: t.footerNote }),
  };
}

/** Sends the invitation letter (PDF attached). Replies go to the sender, who gets a hidden copy if asked. */
export async function sendInvitationLetterEmail({
  toEmail,
  replyTo,
  bcc,
  pdf,
  filename,
  logoPngBuffer,
  ...details
}: {
  toEmail: string;
  replyTo: string;
  bcc?: string | null;
  pdf: Buffer;
  filename: string;
  logoPngBuffer?: Buffer | null;
} & Omit<Parameters<typeof buildInvitationLetterEmail>[0], "hasLogo">) {
  const fromAddress = process.env.EMAIL_FROM;
  if (!fromAddress) throw new Error("Missing EMAIL_FROM environment variable");
  const { subject, html } = buildInvitationLetterEmail({ ...details, hasLogo: Boolean(logoPngBuffer) });
  await deliver({
    from: fromAddress,
    to: toEmail,
    subject,
    html,
    replyTo,
    ...(bcc ? { bcc } : {}),
    attachments: [...(logoPngBuffer ? [logoAttachment(logoPngBuffer)] : []), { filename, content: pdf, contentType: "application/pdf" }],
  });
}

// ---------- new registration (to the organisers) ----------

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
  const fromAddress = process.env.EMAIL_FROM;
  if (!fromAddress) throw new Error("Missing EMAIL_FROM environment variable");
  const { subject, html, threadKey } = buildAdminRegistrationEmail({
    ...details,
    hasLogo: Boolean(logoPngBuffer),
    passportAttached: Boolean(passportFile),
  });
  const attachments: OutgoingEmail["attachments"] = logoPngBuffer ? [logoAttachment(logoPngBuffer)] : [];
  if (passportFile) {
    const number = details.attendee.registration_number;
    attachments.push({
      filename: `${number ? `${number}-` : ""}passport-${slugForFilename(details.attendee.full_name)}.${PASSPORT_EXTENSIONS[passportFile.contentType] ?? "pdf"}`,
      content: passportFile.content,
      contentType: passportFile.contentType,
    });
  }
  // The thread's (never sent) parent message: same id in every alert of the thread.
  const parent = threadKey ? `<${threadKey}@${emailDomain(fromAddress)}>` : null;
  await deliver({
    from: fromAddress,
    to,
    subject,
    html,
    attachments,
    ...(parent ? { headers: { "In-Reply-To": parent, References: parent } } : {}),
  });
}

const PASSPORT_EXTENSIONS: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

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

interface OutgoingEmail {
  from: string;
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

// Two ways to send, chosen by environment:
//  - SMTP (e.g. the organisation's Google Workspace account) when SMTP_HOST
//    is set. Works without any DNS changes.
//  - Resend otherwise. Needs the sending domain verified at resend.com/domains.
async function deliver(message: OutgoingEmail) {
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
      from: message.from,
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
  const { error } = await new Resend(apiKey).emails.send(message);

  // The Resend SDK reports API failures in `error` rather than throwing, so
  // surface them — otherwise a failed send would be recorded as sent.
  if (error) {
    throw new Error(`Resend error: ${error.message}`);
  }
}
