import { escapeHtml } from "@/lib/escape-html";
import { eventNameIn, eyebrow, firstNameHtml, heading, INK, layout, NAVY, para, signOff, type EmailLanguage } from "@/lib/email/layout";
import { deliver, logoAttachment, pdfAttachment } from "@/lib/email/send";

// The invitation letter (PDF), sent by an admin from the dashboard.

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
  const event = eventNameIn(language);
  const firstName = firstNameHtml(fullName);
  const content = `
        ${eyebrow(t.eyebrow)}
        ${heading(t.heading)}
        ${para(t.greeting(firstName), ` color:${INK};`)}
        ${para(t.attached(escapeHtml(event)))}
        ${para(t.use)}${signOff(language, { name: signatoryName, title: signatoryTitle })}`;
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
  const { subject, html } = buildInvitationLetterEmail({ ...details, hasLogo: Boolean(logoPngBuffer) });
  await deliver({
    to: toEmail,
    subject,
    html,
    replyTo,
    ...(bcc ? { bcc } : {}),
    attachments: [...logoAttachment(logoPngBuffer), pdfAttachment(filename, pdf)],
  });
}
