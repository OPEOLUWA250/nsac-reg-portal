import { formatDeadline } from "@/lib/deadline-time";
import { escapeHtml } from "@/lib/escape-html";
import { calendarAttachment, eventNameIn, extras, eyebrow, GOLD, goldButton, HAIRLINE, heading, INK, INK_3, layout, NAVY, PANEL, para, signOff, type EmailLanguage } from "@/lib/email/layout";
import { deliver, logoAttachment } from "@/lib/email/send";

// A student's personal code for the Student ticket.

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
  const t = STUDENT_COPY[language] ?? STUDENT_COPY.en;
  const event = eventNameIn(language);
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
        ${goldButton(registerUrl, t.cta, { margin: "8px 0 0", padding: "13px 24px" })}
        ${extras({ language })}
        ${signOff(language)}`;

  await deliver({
    to: toEmail,
    subject: t.subject(event),
    attachments: [...logoAttachment(logoPngBuffer), calendarAttachment(language)],
    html: layout({ language, preheader: t.preheader, hasLogo: Boolean(logoPngBuffer), content, footerNote: t.footerNote }),
  });
}
