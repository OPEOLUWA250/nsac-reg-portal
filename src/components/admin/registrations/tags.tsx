"use client";

import { Chip, cx } from "@/components/ui";
import { relativeTime } from "@/lib/admin-format";
import { AUTOMATIC_SENDER } from "@/lib/payment-reminder";
import { hasValidTicket, isPaymentReversed, type Attendee } from "@/lib/types";

// Small labels on each row of the dashboard.

// Whether a passport came in. Super admins can open it straight from the list
// (without opening the row's details).
export function PassportTag({ a, onOpen }: { a: Attendee; onOpen?: () => void }) {
  if (!a.passport_path) {
    return (
      <Chip dot="var(--color-danger)" className="text-ink-3">
        No passport
      </Chip>
    );
  }
  if (!onOpen) return <Chip dot="var(--color-success)">Passport</Chip>;
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onOpen();
      }}
      className="rounded-sm transition-colors duration-150 hover:bg-canvas focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue"
      aria-label={`View ${a.full_name}'s passport`}
    >
      <Chip dot="var(--color-success)" className="underline decoration-line-strong underline-offset-2 hover:decoration-blue">
        Passport
      </Chip>
    </button>
  );
}

// For people who asked for an invitation letter: "Send email" opens the
// letter's preview (nothing is sent until the admin sends it there). Once
// sent, "Letter sent" reopens it to send again. Without onOpen (admins who
// can't send letters) it only says where the letter stands.
export function LetterTag({ a, onOpen }: { a: Attendee; onOpen?: () => void }) {
  if (!a.needs_invitation_letter) return null;
  if (!hasValidTicket(a)) {
    return (
      <Chip dot="var(--color-line-strong)" className="text-ink-3">
        {isPaymentReversed(a) ? "No valid ticket" : "Letter after payment"}
      </Chip>
    );
  }
  const sent = !!a.invitation_letter_sent_at;
  if (!onOpen) return <Chip dot={sent ? "var(--color-success)" : "var(--color-gold)"}>{sent ? "Letter sent" : "Letter needed"}</Chip>;
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onOpen();
      }}
      title={sent ? `Invitation letter sent ${new Date(a.invitation_letter_sent_at!).toLocaleString()}` : undefined}
      aria-label={sent ? `Invitation letter sent to ${a.full_name}. Open it to send again` : `Send ${a.full_name} their invitation letter`}
      className={cx(
        "inline-flex min-h-7 items-center gap-1.5 whitespace-nowrap rounded-sm border px-2 py-0.5 text-xs font-semibold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue pointer-coarse:min-h-9",
        sent ? "border-line bg-surface text-ink hover:bg-canvas" : "border-gold bg-gold text-black hover:bg-gold-hover"
      )}
    >
      {sent ? (
        <>
          <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-success" />
          Letter sent
        </>
      ) : (
        "Letter: Send email"
      )}
    </button>
  );
}

// Next to "Awaiting payment": when they were last reminded to pay.
export function ReminderTag({ a }: { a: Attendee }) {
  if (a.payment_status !== "pending" || !a.payment_reminder_sent_at) return null;
  const by = a.payment_reminder_sent_by === AUTOMATIC_SENDER ? "automatically" : a.payment_reminder_sent_by ? `by ${a.payment_reminder_sent_by}` : "";
  const count = a.payment_reminder_count ?? 1;
  return (
    <Chip dot="var(--color-gold)" className="text-ink-2">
      <span title={`Last reminded ${new Date(a.payment_reminder_sent_at).toLocaleString()} ${by}${count > 1 ? ` (${count} reminders)` : ""}`}>
        Reminded {relativeTime(a.payment_reminder_sent_at)}
        {count > 1 ? ` (${count})` : ""}
      </span>
    </Chip>
  );
}
