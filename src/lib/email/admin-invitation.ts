import { formatDeadline } from "@/lib/deadline-time";
import { escapeHtml } from "@/lib/escape-html";
import { EVENT_INFO } from "@/lib/event-info";
import { eyebrow, goldButton, heading, INK, layout, linkFallback, para, plainLink, signOff } from "@/lib/email/layout";
import { deliver, logoAttachment } from "@/lib/email/send";

// To a new admin, from the Admins page.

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
  const event = escapeHtml(EVENT_INFO.name.en);
  const content = `
        ${eyebrow("Admin access")}
        ${heading("Set your password to get started")}
        ${para("Hello,", ` color:${INK};`)}
        ${para(`${escapeHtml(invitedBy)} has added you to the registration admin for ${event}. ${ADMIN_ACCESS[role]}`)}
        ${goldButton(passwordUrl, "Set my password")}
        ${para(`The link is only for you. It works once, until ${escapeHtml(formatDeadline(expiresAt, "en"))}.`)}
        ${para(`Once it's set, sign in with ${escapeHtml(toEmail)} and your password at ${plainLink(signInUrl)}`)}
        ${linkFallback("If the button doesn't work, copy this link into your browser:", passwordUrl, "24px 0 0")}
        ${signOff("en")}`;
  await deliver({
    to: toEmail,
    replyTo: invitedBy,
    subject: `Set your password: ${EVENT_INFO.name.en} admin`,
    attachments: logoAttachment(logoPngBuffer),
    html: layout({
      language: "en",
      preheader: "You've been added to the registration admin. Set your password to sign in.",
      hasLogo: Boolean(logoPngBuffer),
      content,
      footerNote: "You are receiving this email because someone gave this address admin access. If you weren't expecting it, you can ignore it.",
    }),
  });
}
