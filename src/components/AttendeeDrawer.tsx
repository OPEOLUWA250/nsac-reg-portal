"use client";

import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react";
import { Alert, Button, cx, inputClass, linkClass, PaymentBadge, RolePill, StatusPill } from "@/components/ui";
import { IconClose, IconExternal } from "@/components/icons";
import {
  categoryLabel,
  formatDateTime,
  jobFunctionLabel,
  money,
  paymentLabel,
  relativeTime,
  stripeSessionUrl,
} from "@/lib/admin-format";
import { AUTOMATIC_SENDER } from "@/lib/payment-reminder";
import { roleLabel } from "@/lib/role-style";
import { ATTENDEE_ROLES, hasReceipt, hasValidTicket, isPaymentReversed, type Attendee } from "@/lib/types";

// Slide-over with everything we know about one registrant, plus the
// actions super admins have (resend QR or receipt, check in, passport,
// category, letter, delete). Other admins see the details only.

const CLOSE_MS = 200;

export interface AttendeeActions {
  onResend: () => void;
  /** Emails their payment receipt again (only offered when they paid). */
  onResendReceipt: () => void;
  /** Opens the payment reminder (for someone awaiting payment). */
  onRemind: () => void;
  onToggleCheckIn: () => void;
  /** Changes their category; `notify` emails them the new one. */
  onChangeRole: (role: string, notify: boolean) => void;
  onPassport: () => void;
  /** Deletes this registration (asks for confirmation first). */
  onDelete: () => void;
  /** Opens the invitation letter preview (it's sent from there). */
  onLetter: () => void;
}

export default function AttendeeDrawer({
  attendee,
  ticketName,
  busy,
  message,
  onClose,
  actions,
}: {
  attendee: Attendee;
  ticketName: string;
  busy: boolean;
  message: string;
  onClose: () => void;
  /** Null for admins who can only look (super admins get these). */
  actions: AttendeeActions | null;
}) {
  const [closing, setClosing] = useState(false);
  const [copied, setCopied] = useState(false);
  const panel = useRef<HTMLElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);

  // Slide out, then unmount.
  function close() {
    setClosing(true);
    setTimeout(onClose, CLOSE_MS);
  }
  const onEscape = useEffectEvent(close);

  // Focus moves into the drawer and back to where it was on close; Tab
  // stays inside while it's open; Escape closes it.
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    closeButton.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onEscape();
      if (e.key !== "Tab" || !panel.current) return;
      const focusable = panel.current.querySelectorAll<HTMLElement>("a[href], button:not([disabled])");
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      previous?.focus?.();
    };
  }, []);

  async function copyEmail() {
    try {
      await navigator.clipboard.writeText(a.email);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard blocked: the address is on screen */
    }
  }

  const a = attendee;
  const stripeUrl = stripeSessionUrl(a.stripe_session_id);
  const yesNo = (v: boolean | null) => (v == null ? null : v ? "Yes" : "No");

  return (
    <div className="fixed inset-0 z-40 flex justify-end" role="dialog" aria-modal="true" aria-labelledby="drawer-title">
      <div
        aria-hidden="true"
        onClick={() => close()}
        className={cx("absolute inset-0 bg-blue/50 transition-opacity duration-200 starting:opacity-0", closing && "opacity-0")}
      />
      <aside
        ref={panel}
        className={cx(
          "relative h-full w-full max-w-xl overflow-y-auto border-l border-line bg-canvas transition-transform duration-200 ease-out starting:translate-x-full",
          closing && "translate-x-full"
        )}
      >
        {/* Header */}
        <div className="on-dark sticky top-0 z-10 bg-blue px-5 pb-5 pt-5 text-white sm:px-6">
          <div className="flex items-start justify-between gap-4">
            <div className="flex min-w-0 items-center gap-3.5">
              <Avatar name={a.full_name} large />
              <div className="min-w-0">
                <h2 id="drawer-title" className="truncate font-display text-xl font-bold leading-tight">
                  {a.full_name}
                </h2>
                <p className="truncate text-sm text-white/80">{[a.job_title, a.organization].filter(Boolean).join(" · ") || a.email}</p>
              </div>
            </div>
            <button
              ref={closeButton}
              type="button"
              onClick={() => close()}
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-white/80 transition-colors duration-150 hover:bg-white/10 hover:text-white active:bg-white/15"
              aria-label="Close details"
            >
              <IconClose className="h-5 w-5" />
            </button>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <RolePill role={a.role} />
            <PaymentBadge status={a.payment_status} source={a.source} />
            <StatusPill checkedIn={a.checked_in} />
            {a.registration_number != null ? (
              <span className="ml-auto text-sm font-semibold tabular-nums text-white" title="Registration number">
                No. {a.registration_number}
              </span>
            ) : (
              <span className="ml-auto font-mono text-xs text-white/65" title="Reference">
                {a.id.slice(0, 8).toUpperCase()}
              </span>
            )}
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {actions && (
              <>
                {/* Without a valid ticket there's no entry, and no QR code to send. */}
                {(a.checked_in || hasValidTicket(a)) && (
                  <Button variant="on-dark" size="sm" onClick={actions.onToggleCheckIn} loading={busy}>
                    {a.checked_in ? "Undo check-in" : "Mark checked in"}
                  </Button>
                )}
                {hasValidTicket(a) && (
                  <Button variant="on-dark" size="sm" onClick={actions.onResend} disabled={busy}>
                    Resend QR email
                  </Button>
                )}
                {hasReceipt(a) && (
                  <Button variant="on-dark" size="sm" onClick={actions.onResendReceipt} disabled={busy}>
                    Resend receipt
                  </Button>
                )}
                {a.passport_path && (
                  <Button variant="on-dark" size="sm" onClick={actions.onPassport} disabled={busy}>
                    View passport
                  </Button>
                )}
              </>
            )}
            <Button variant="on-dark" size="sm" onClick={copyEmail}>
              {copied ? "Email copied" : "Copy email"}
            </Button>
          </div>
          {message && (
            <p role="status" className="mt-3 text-sm text-gold">
              {message}
            </p>
          )}
        </div>

        <div className="space-y-4 p-5 sm:p-6">
          {isPaymentReversed(a) && (
            <Alert tone="error" title={a.payment_status === "disputed" ? "Payment disputed" : "Payment returned"}>
              {a.payment_status === "disputed"
                ? "Their bank is deciding whether to take this payment back. Their QR code is on hold until then, and works again if the dispute is won."
                : "The money went back, so their ticket and QR code no longer work. To let them register again with this email, delete this registration."}
            </Alert>
          )}

          {a.payment_status === "pending" && <PaymentReminderBox attendee={a} busy={busy} onRemind={actions?.onRemind} />}

          {actions && <RoleEditor key={`${a.id}:${a.role}`} attendee={a} busy={busy} onChangeRole={actions.onChangeRole} />}

          <Section title="Contact">
            <Row label="Email" value={<a className={linkClass} href={`mailto:${a.email}`}>{a.email}</a>} />
            <Row label="Phone" value={a.phone ? <a className={linkClass} href={`tel:${a.phone.replace(/\s/g, "")}`}>{a.phone}</a> : null} />
            <Row label="Language" value={a.language === "fr" ? "French" : a.language === "en" ? "English" : null} />
          </Section>

          <Section title="Professional">
            <Row label="Job title" value={a.job_title} />
            <Row label="Organisation" value={a.organization} />
            <Row label="Organisation country" value={a.organization_country} />
            <Row label="Professional category" value={categoryLabel(a.professional_category)} />
            <Row label="Job function" value={jobFunctionLabel(a.job_function)} />
          </Section>

          <Section title="Travel and logistics">
            <Row label="Nationality" value={a.nationality} />
            <Row label="Country of residence" value={a.residence_country} />
            <Row
              label="Invitation letter"
              value={
                a.needs_invitation_letter == null ? null : a.needs_invitation_letter ? (
                  <span className="flex flex-wrap items-center gap-x-3 gap-y-2">
                    <span className="font-semibold">
                      {a.invitation_letter_sent_at
                        ? `Sent ${formatDateTime(a.invitation_letter_sent_at)}${a.invitation_letter_sent_by ? ` by ${a.invitation_letter_sent_by}` : ""}`
                        : `Needed${a.passport_path ? ", passport uploaded" : ", no passport yet"}`}
                    </span>
                    {hasValidTicket(a) ? (
                      actions && (
                        <Button variant={a.invitation_letter_sent_at ? "outline" : "primary"} size="sm" onClick={actions.onLetter} disabled={busy}>
                          {a.invitation_letter_sent_at ? "Send again" : "Send email"}
                        </Button>
                      )
                    ) : (
                      <span className="text-ink-3">{isPaymentReversed(a) ? "They no longer have a valid ticket." : "Can be sent once they pay."}</span>
                    )}
                  </span>
                ) : (
                  "Not needed"
                )
              }
            />
            <Row
              label="Passport"
              value={
                a.passport_path ? (
                  actions ? "Uploaded, shown below" : "Uploaded. Super admins can view it."
                ) : (
                  <span className="font-semibold">Not uploaded</span>
                )
              }
            />
            <Row label="Food allergies" value={a.food_allergies} />
          </Section>

          {a.passport_path && actions && <PassportPreview key={a.id} attendeeId={a.id} name={a.full_name} onOpen={actions.onPassport} />}

          <Section title="Ticket and payment">
            <Row label="Ticket" value={ticketName || null} />
            <Row label="Amount" value={money(a.amount_cents, a.currency) || null} />
            <Row label="Promo code" value={a.promo_code} />
            <Row label="Payment" value={paymentLabel(a.payment_status, a.source)} />
            <Row label="Paid at" value={formatDateTime(a.paid_at) || null} />
            <Row
              label="Receipt"
              value={
                hasReceipt(a) ? (
                  <a className={linkClass} href={`/api/admin/receipt?id=${encodeURIComponent(a.id)}`} download>
                    Download PDF
                  </a>
                ) : a.payment_status === "pending" ? (
                  "After payment"
                ) : isPaymentReversed(a) ? (
                  "None: the payment was returned or is disputed"
                ) : (
                  "None: no payment"
                )
              }
            />
            <Row label="VAT number" value={a.vat_number} />
            <Row label="Invoice ID" value={a.invoice_reference} />
            <Row
              label="Stripe"
              value={
                stripeUrl ? (
                  <a className={cx(linkClass, "inline-flex items-center gap-1")} href={stripeUrl} target="_blank" rel="noopener noreferrer">
                    Open payment in Stripe <IconExternal />
                  </a>
                ) : null
              }
            />
          </Section>

          <Section title="Check-in and badge">
            <Row label="Status" value={a.checked_in ? "Checked in" : "Not checked in"} />
            <Row label="Checked in at" value={formatDateTime(a.checked_in_at) || null} />
            <Row label="Station" value={a.checked_in_station} />
            <Row label="Badge prints" value={String(a.badge_print_count ?? 0)} />
            <Row label="QR email sent" value={formatDateTime(a.qr_email_sent_at) || "Not sent"} />
          </Section>

          <Section title="Consent and communications">
            <Row label="Terms and privacy accepted" value={formatDateTime(a.consent_at) || null} />
            <Row label="Organiser updates" value={yesNo(a.opt_in_organizer)} />
            <Row label="Sponsor updates" value={yesNo(a.opt_in_sponsors)} />
            <Row label="Details shared on QR scan" value={a.share_details == null ? "Not asked" : yesNo(a.share_details)} />
          </Section>

          <Section title="Record">
            <Row
              label="Registration number"
              value={a.registration_number != null ? `No. ${a.registration_number}` : a.payment_status === "pending" ? "Given once they pay" : null}
            />
            <Row label="Reference" value={<span className="font-mono">{a.id.slice(0, 8).toUpperCase()}</span>} />
            <Row label="Registered" value={formatDateTime(a.created_at)} />
            <Row label="Last updated" value={formatDateTime(a.updated_at)} />
            <Row label="Source" value={a.source === "web" ? "Registration form" : a.source === "walk_in" ? "Walk-in (admin)" : a.source} />
          </Section>

          {actions && (
            <section className="space-y-3 rounded-lg border border-danger bg-surface p-5">
              <h3 className="font-semibold text-danger">Delete this registration</h3>
              <p className="text-sm text-ink-2">
                Removes {a.full_name} and their passport file for good. Their ticket and QR code stop working. A payment
                isn&apos;t refunded: do that in Stripe.
              </p>
              <Button variant="danger" size="sm" onClick={actions.onDelete} disabled={busy}>
                Delete registration
              </Button>
            </section>
          )}
        </div>
      </aside>
    </div>
  );
}

export function Avatar({ name, large = false }: { name: string; large?: boolean }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
  return (
    <span
      className={cx(
        "inline-flex shrink-0 items-center justify-center rounded-full font-semibold",
        large ? "h-12 w-12 bg-gold text-base text-blue" : "h-9 w-9 bg-subtle text-xs text-blue"
      )}
      aria-hidden="true"
    >
      {initials || "?"}
    </span>
  );
}

// Someone who filled in the form but didn't finish paying: when they were
// last reminded, and the button that opens the reminder (sent from there).
function PaymentReminderBox({ attendee: a, busy, onRemind }: { attendee: Attendee; busy: boolean; onRemind?: () => void }) {
  const by = a.payment_reminder_sent_by === AUTOMATIC_SENDER ? "automatically" : a.payment_reminder_sent_by ? `by ${a.payment_reminder_sent_by}` : "";
  const count = a.payment_reminder_count ?? 0;
  return (
    <section className="space-y-3 rounded-lg border border-line bg-surface p-5">
      <div className="space-y-1">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-3">Payment</h3>
        <p className="text-sm text-ink">
          They filled in the form {relativeTime(a.created_at)} but haven&apos;t paid, so their place isn&apos;t confirmed.
        </p>
        <p className="text-sm text-ink-3">
          {a.payment_reminder_sent_at ? (
            <span title={formatDateTime(a.payment_reminder_sent_at)}>
              Reminded {relativeTime(a.payment_reminder_sent_at)} {by}
              {count > 1 ? ` (${count} reminders so far)` : ""}.
            </span>
          ) : (
            "Not reminded yet."
          )}
        </p>
      </div>
      {onRemind && (
        <Button variant="primary" size="sm" onClick={onRemind} disabled={busy}>
          {a.payment_reminder_sent_at ? "Send another reminder" : "Send payment reminder"}
        </Button>
      )}
    </section>
  );
}

// Speaker and VIP aren't on the registration form: people register as
// Delegate, Media or Exhibitor, and a super admin sets the right category here
// (with an email to tell them).
function RoleEditor({
  attendee: a,
  busy,
  onChangeRole,
}: {
  attendee: Attendee;
  busy: boolean;
  onChangeRole: (role: string, notify: boolean) => void;
}) {
  const [role, setRole] = useState(a.role);
  const [notify, setNotify] = useState(true);
  const changed = role !== a.role;
  const becomingVip = changed && role === "vip";
  const canEmail = hasValidTicket(a);
  const firstName = a.full_name.trim().split(/\s+/)[0] || a.full_name;
  // Older rows may hold a category that's no longer in the list.
  const options: readonly string[] = (ATTENDEE_ROLES as readonly string[]).includes(a.role) ? ATTENDEE_ROLES : [a.role, ...ATTENDEE_ROLES];

  return (
    <section className="space-y-3 rounded-lg border border-line bg-surface p-5">
      <div className="space-y-1">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-3">Registration category</h3>
        <p className="text-sm text-ink-3">
          Speaker and VIP aren&apos;t on the registration form. Set them here; their badge will show it.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor="drawer-role" className="sr-only">Registration category</label>
        <select id="drawer-role" className={inputClass(false, "w-auto min-w-44 flex-1 sm:flex-none")} value={role} onChange={(e) => setRole(e.target.value)} disabled={busy}>
          {options.map((r) => (
            <option key={r} value={r}>{roleLabel(r)}</option>
          ))}
        </select>
        <Button variant={becomingVip ? "primary" : "secondary"} onClick={() => onChangeRole(role, canEmail && notify)} disabled={!changed} loading={busy && changed}>
          {becomingVip
            ? canEmail && notify ? "Make VIP and email them" : "Make VIP"
            : canEmail && notify ? "Save and email them" : "Save category"}
        </Button>
      </div>
      {/* Always shown, so it's clear a change can be emailed. */}
      <div className={cx("rounded-md border p-3", changed && canEmail && notify ? "border-gold bg-canvas" : "border-line")}>
        {canEmail ? (
          <>
            <label className="flex min-h-11 items-center gap-3 text-sm font-semibold text-ink">
              <input type="checkbox" className="h-5 w-5 shrink-0" checked={notify} onChange={(e) => setNotify(e.target.checked)} />
              Email {firstName} when I change the category
            </label>
            <p className="pl-8 text-sm text-ink-3">
              {changed && notify
                ? `They'll get "${emailSubject(role, a.language)}" in ${a.language === "fr" ? "French" : "English"}, showing ${roleLabel(role)} and their QR code.`
                : `They get an email in ${a.language === "fr" ? "French" : "English"} with their new category and their QR code.`}
            </p>
          </>
        ) : (
          <p className="text-sm text-ink-3">
            {isPaymentReversed(a)
              ? "No email: they no longer have a valid ticket."
              : "No email while they haven't paid. Their confirmation email will show their category once they pay."}
          </p>
        )}
      </div>
      {changed && a.badge_print_count > 0 && (
        <p className="text-sm text-ink-2">Their badge was already printed as {roleLabel(a.role)}. Reprint it after saving.</p>
      )}
    </section>
  );
}

// Matches the subject lines in src/lib/email/registration.ts (sendCategoryChangeEmail).
function emailSubject(role: string, language: string | null): string {
  const fr = language === "fr";
  if (role === "vip") return fr ? "Vous êtes invité(e) VIP…" : "You're a VIP guest…";
  return fr ? "Votre catégorie d'inscription… a changé" : "Your registration category… has changed";
}

// The passport photo page (page 1 if it's a PDF), drawn by the server so it
// shows the same for photos and PDFs. Super admins only.
function PassportPreview({ attendeeId, name, onOpen }: { attendeeId: string; name: string; onOpen: () => void }) {
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  return (
    <section className="rounded-lg border border-line bg-surface">
      <div className="flex items-center justify-between gap-3 px-5 pb-2 pt-4">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-3">Passport</h3>
        <button type="button" onClick={onOpen} className={cx(linkClass, "inline-flex items-center gap-1 text-sm")}>
          Open original file <IconExternal />
        </button>
      </div>
      <div className="px-5 pb-5">
        {state === "failed" ? (
          <p className="text-sm text-ink-3">The preview couldn&apos;t be loaded. Open the original file instead.</p>
        ) : (
          <button
            type="button"
            onClick={onOpen}
            className="block w-full overflow-hidden rounded-md border border-line bg-subtle"
            aria-label={`Open ${name}'s passport in a new tab`}
          >
            {state === "loading" && <span className="block aspect-3/4 w-full animate-pulse bg-subtle" aria-hidden="true" />}
            {/* eslint-disable-next-line @next/next/no-img-element -- a private, signed-in image, not for the optimiser */}
            <img
              src={`/api/admin/passport?id=${encodeURIComponent(attendeeId)}`}
              alt={`Passport photo page of ${name}`}
              className={cx("block h-auto w-full", state !== "ready" && "hidden")}
              onLoad={() => setState("ready")}
              onError={() => setState("failed")}
            />
          </button>
        )}
      </div>
    </section>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-lg border border-line bg-surface">
      <h3 className="px-5 pb-1 pt-4 text-xs font-semibold uppercase tracking-wider text-ink-3">{title}</h3>
      <dl className="divide-y divide-line px-5 pb-2">{children}</dl>
    </section>
  );
}

function Row({ label, value }: { label: string; value: ReactNode }) {
  const empty = value === null || value === undefined || value === "";
  return (
    <div className="grid gap-1 py-2.5 text-sm sm:grid-cols-[10rem_1fr] sm:gap-3">
      <dt className="text-ink-3">{label}</dt>
      <dd className={cx("wrap-break-word", empty ? "text-ink-3" : "text-ink")}>{empty ? "Not given" : value}</dd>
    </div>
  );
}
