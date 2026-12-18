import { buildIcs, googleCalendarUrl, icsFilename, outlookCalendarUrl } from "@/lib/calendar";
import { escapeHtml } from "@/lib/escape-html";
import { EVENT_INFO } from "@/lib/event-info";
import { publicBaseUrl } from "@/lib/public-url";

// Every email shares one letterhead layout: a navy band with the logo and
// the dates, a thin gold rule, a white page with a left-aligned letter, a
// credential card for the registration, the entry QR code and a sign-off.
// Tables and inline styles only, so it holds up in Gmail, Outlook and phone
// mail apps. Brand colours and fonts come from DESIGN.md (email HTML can't
// read the site's CSS); clients that can't load Raleway or DM Sans fall back
// to Helvetica or Arial.

export const NAVY = "#03416A";
export const GOLD = "#F09F07";
// Gold text on white is too faint: labels use the darker gold.
const GOLD_INK = "#8A5300";
export const INK = "#232323";
export const INK_2 = "#454B52";
export const INK_3 = "#5E6670";
const IVORY = "#F4F2EE";
export const PANEL = "#FAF8F4";
export const HAIRLINE = "#E6E1D8";
export const FONT = "'DM Sans', 'Helvetica Neue', Helvetica, Arial, sans-serif";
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

export const eyebrow = (text: string, align = "left") =>
  `<p style="margin:0 0 12px; font-family:${FONT}; color:${GOLD_INK}; font-size:11px; font-weight:700; letter-spacing:2.5px; text-transform:uppercase; text-align:${align};">${text}</p>`;

export const heading = (text: string) =>
  `<h1 style="margin:0 0 24px; font-family:${DISPLAY}; color:${NAVY}; font-size:26px; line-height:1.25; font-weight:800;">${text}</h1>`;

export const para = (html: string, style = "") =>
  `<p style="margin:0 0 16px; font-family:${FONT}; color:${INK_2}; font-size:15px; line-height:1.7;${style}">${html}</p>`;

/** The gold button every email asks people to press. */
export const goldButton = (href: string, label: string, { margin = "8px 0 24px", padding = "14px 26px" } = {}) =>
  `<p style="margin:${margin};"><a href="${escapeHtml(href)}" style="display:inline-block; background:${GOLD}; border-radius:4px; padding:${padding}; font-family:${FONT}; color:#000000; font-size:15px; font-weight:700; text-decoration:none;">${label}</a></p>`;

/** Small print with the button's address, for mail apps that break buttons. */
export const linkFallback = (text: string, href: string, margin = "0") =>
  `<p style="margin:${margin}; font-family:${FONT}; color:${INK_3}; font-size:12px; line-height:1.6;">${text}<br />${plainLink(href)}</p>`;

export const plainLink = (href: string) => `<a href="${escapeHtml(href)}" style="color:${NAVY}; word-break:break-all;">${escapeHtml(href)}</a>`;

/** "Ada Example" -> "Ada", escaped. */
export const firstNameHtml = (fullName: string) => escapeHtml(fullName.trim().split(/\s+/)[0] || fullName);

/** The event's name in the email's language ("Conférence NewSpace Africa 2027"). */
export const eventNameIn = (language: EmailLanguage) => EVENT_INFO.name[language === "fr" ? "fr" : "en"];

/** "LABEL   value" in a panel, ruled off from the row above unless it's the first. */
export function factRow(label: string, value: string, { first = false } = {}): string {
  const rule = first ? "" : ` border-top:1px solid ${HAIRLINE};`;
  return `
          <tr>
            <td width="32%" style="padding:12px 0 12px 24px;${rule} vertical-align:top; font-family:${FONT}; color:${INK_3}; font-size:10px; font-weight:700; letter-spacing:1.5px;">${label}</td>
            <td style="padding:11px 24px 11px 12px;${rule} vertical-align:top; font-family:${FONT}; color:${INK}; font-size:14px; font-weight:600; line-height:1.5;">${value}</td>
          </tr>`;
}

/**
 * The registration at a glance: the category in white on a brand-blue panel
 * with a gold top edge (as on the badge), then name, dates and venue in
 * ruled rows on a warm panel.
 */
export function credentialCard({ category, name, note, language }: { category: string; name: string; note: string; language: EmailLanguage }): string {
  const t = LAYOUT_COPY[language];
  // Long names ("Intervenant(e)") get smaller, so they fit on a phone.
  const size = category.length > 10 ? 22 : category.length > 8 ? 26 : 32;
  return `
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 28px; background:${PANEL}; border:1px solid ${HAIRLINE}; border-collapse:collapse;">
          <tr>
            <td colspan="2" style="padding:28px 24px 26px; background:${NAVY}; border-top:3px solid ${GOLD}; text-align:center;">
              <p style="margin:0; font-family:${FONT}; color:${GOLD}; font-size:10px; font-weight:700; letter-spacing:2.5px;">${t.category}</p>
              <p style="margin:12px 0 0; font-family:${DISPLAY}; color:#ffffff; font-size:${size}px; line-height:1.2; font-weight:800; letter-spacing:${size > 26 ? 4 : 2}px; text-transform:uppercase; word-break:break-word;">${category}</p>
              <table role="presentation" cellpadding="0" cellspacing="0" style="margin:16px auto 14px;"><tr><td style="width:36px; height:2px; background:${GOLD}; font-size:1px; line-height:2px;">&nbsp;</td></tr></table>
              <p style="margin:0; font-family:${FONT}; color:#C9D7E2; font-size:12px; line-height:1.6;">${note}</p>
            </td>
          </tr>${factRow(t.name, name)}${factRow(t.dates, EVENT_INFO.date[language])}${factRow(t.venue, EVENT_INFO.place[language])}
        </table>`;
}

/**
 * "Add to your calendar" links and the "I'm attending" flyer button, at the
 * end of every email. Apple Calendar opens the .ics from our site (only when
 * the public address is configured; the invite is attached too).
 */
export function extras({ language, flyerUrl }: { language: EmailLanguage; flyerUrl?: string | null }): string {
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
export const calendarAttachment = (language: EmailLanguage) => ({
  filename: icsFilename(),
  content: Buffer.from(buildIcs(language)),
  contentType: "text/calendar",
});

/** The entry QR code itself, shown by entryPass() below. */
export const qrAttachment = (qrPngBuffer: Buffer) => ({ filename: "checkin-qr.png", content: qrPngBuffer, contentType: "image/png", contentId: "checkin-qr.png" });

/** The entry QR code in a hairline frame, with what to do with it. */
export function entryPass({ text, qrAlt, note, language }: { text: string; qrAlt: string; note?: string; language: EmailLanguage }): string {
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

/** "Kind regards," and the team, or a person (name and title, escaped here) and the team. */
export function signOff(language: EmailLanguage, person?: { name: string; title?: string | null } | null): string {
  const t = LAYOUT_COPY[language];
  const lines = person ? [escapeHtml(person.name), ...(person.title ? [escapeHtml(person.title)] : []), t.team] : [t.team];
  const [first, ...rest] = lines;
  return `
        <p style="margin:32px 0 0; font-family:${FONT}; color:${INK_2}; font-size:15px; line-height:1.7;">${t.regards}<br /><strong style="color:${INK};">${first}</strong>${rest.map((line) => `<br />${line}`).join("")}</p>`;
}

/** The letterhead page around an email's content. */
export function layout({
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
