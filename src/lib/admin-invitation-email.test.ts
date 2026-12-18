import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { sendAdminInvitationEmail } from "@/lib/email";

const mail = vi.hoisted(() => ({ send: vi.fn().mockResolvedValue({}) }));
vi.mock("nodemailer", () => ({ default: { createTransport: () => ({ sendMail: mail.send }) } }));
beforeEach(() => {
  vi.stubEnv("EMAIL_FROM", "event@example.com");
  vi.stubEnv("SMTP_HOST", "smtp.example.com");
  mail.send.mockClear();
});
afterEach(() => vi.unstubAllEnvs());

const details = {
  toEmail: "new@example.com",
  invitedBy: "owner@example.com",
  passwordUrl: "https://register.example.com/admin/welcome?id=1&token=abc",
  signInUrl: "https://register.example.com/admin/login",
  expiresAt: "2026-12-22T14:00:00Z",
};

it("says who added them, what they can do, and how long the link works", async () => {
  await sendAdminInvitationEmail({ ...details, role: "admin" });
  const { to, replyTo, html } = mail.send.mock.calls[0][0];
  expect({ to, replyTo }).toEqual({ to: "new@example.com", replyTo: "owner@example.com" });
  expect(html).toContain('href="https://register.example.com/admin/welcome?id=1&amp;token=abc"');
  expect(html).toContain("owner@example.com has added you");
  expect(html).toContain("22 Dec 2026, 15:00 GMT+1");
  expect(html).toContain("who has paid");
  expect(html).not.toContain("super admin");
});

it("describes super admin access", async () => {
  await sendAdminInvitationEmail({ ...details, role: "super_admin" });
  expect(mail.send.mock.calls[0][0].html).toContain("As a super admin you can manage everything");
});
