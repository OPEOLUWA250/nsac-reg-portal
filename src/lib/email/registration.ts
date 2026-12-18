import { escapeHtml } from "@/lib/escape-html";
import { calendarAttachment, categoryName, credentialCard, entryPass, eventNameIn, extras, eyebrow, firstNameHtml, heading, INK, layout, NAVY, para, qrAttachment, signOff, type EmailLanguage } from "@/lib/email/layout";
import { deliver, logoAttachment, pdfAttachment } from "@/lib/email/send";

// To attendees about their own registration: confirmed (with their QR code),
// and moved to another category.

const CONFIRMED_COPY = {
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
  role,
  language = "en",
}: SendQrEmailArgs) {
  const t = CONFIRMED_COPY[language] ?? CONFIRMED_COPY.en;
  const event = eventNameIn(language);

  // Everything that came from a registrant is escaped before it goes into HTML.
  const firstName = firstNameHtml(fullName);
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

  await deliver({
    to: toEmail,
    subject: t.subject(event),
    attachments: [
      qrAttachment(qrPngBuffer),
      ...logoAttachment(logoPngBuffer),
      ...(ticketPngBuffer
        ? [{ filename: "newspace-africa-2027-ticket.png", content: ticketPngBuffer, contentType: "image/png" }]
        : []),
      ...(receipt ? [pdfAttachment(receipt.filename, receipt.pdf)] : []),
      calendarAttachment(language),
    ],
    html: layout({ language, preheader: t.preheader, hasLogo: Boolean(logoPngBuffer), content, footerNote: t.footerNote }),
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
  const t = CATEGORY_COPY[language] ?? CATEGORY_COPY.en;
  const vip = role === "vip";
  const event = eventNameIn(language);
  const category = escapeHtml(categoryName(role, language));
  const firstName = firstNameHtml(fullName);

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
    to: toEmail,
    subject: t.subject(event, vip),
    attachments: [
      qrAttachment(qrPngBuffer),
      ...logoAttachment(logoPngBuffer),
      calendarAttachment(language),
    ],
    html: layout({ language, preheader: t.preheader(category, vip), hasLogo: Boolean(logoPngBuffer), content, footerNote: t.footerNote }),
  });
}
