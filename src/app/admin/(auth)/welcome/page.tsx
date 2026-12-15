import type { Metadata } from "next";
import ResetPasswordForm from "@/components/admin/ResetPasswordForm";
import { ButtonLink, Card } from "@/components/ui";
import { findInvitation } from "@/lib/server/admin-invitation";

// Where a new admin's invitation email leads. Open to people who aren't
// signed in (src/proxy.ts): the link itself says who they are.

export const metadata: Metadata = {
  title: "Set your password",
  robots: { index: false, follow: false },
  // The link is in this page's address: never pass it on to another page.
  referrer: "no-referrer",
};

export default async function AdminWelcomePage({ searchParams }: PageProps<"/admin/welcome">) {
  const { id, token } = await searchParams;
  const invitation = await findInvitation(id, token);
  if (invitation) return <ResetPasswordForm invitation={{ id: invitation.id, token: String(token), email: invitation.email }} />;
  return (
    <Card className="space-y-5 p-6 sm:p-8">
      <div className="space-y-2">
        <h1 className="font-display text-2xl font-bold text-blue">This link no longer works</h1>
        <p className="text-sm text-ink-2">
          It has expired or was already used. If you&apos;ve set a password, sign in with it. Otherwise ask the person
          who added you for a new password.
        </p>
      </div>
      <ButtonLink href="/admin/login" variant="primary" size="lg" className="w-full">
        Go to sign in
      </ButtonLink>
    </Card>
  );
}
