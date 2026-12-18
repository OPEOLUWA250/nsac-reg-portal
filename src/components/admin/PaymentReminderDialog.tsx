"use client";

import { useId, useMemo, useState } from "react";
import { Alert, Field, cx, describedBy, inputClass, linkClass } from "@/components/ui";
import { useAdmin } from "@/components/admin/AdminContext";
import SendEmailDialog, { CopyToSender, EmailPreview, rememberedDraft, useEmailComposer } from "@/components/admin/SendEmailDialog";
import { usePopup } from "@/components/Popup";
import { relativeTime } from "@/lib/admin-format";
import {
  DEFAULT_TEMPLATES,
  parseReminderInput,
  PLACEHOLDERS,
  REMINDER_LIMITS,
  reminderLanguage,
  remindedRecently,
  type ReminderFieldErrors,
  type ReminderLanguage,
  type ReminderTemplate,
} from "@/lib/payment-reminder";
import type { Attendee } from "@/lib/types";

// "Send payment reminder", for one person (from their details) or for
// everyone awaiting payment (from the dashboard). The admin sets where
// replies go and who signs, can edit the message in English and French, and
// sees the email before sending. Each person gets it in their own language,
// with a button back to payment at today's price.

type Templates = Record<ReminderLanguage, ReminderTemplate>;

interface Draft {
  replyTo: string;
  signedBy: string;
  signerTitle: string;
  copyToSender: boolean;
  templates: Templates;
}

export type ReminderResult =
  | { id: string; status: "sent"; attendee: Attendee | null }
  | { id: string; status: "paid" | "closed" | "missing" | "failed"; error: string };

// The sender, signature and wording are remembered in this browser for next time.
const lastDraft = rememberedDraft<Draft>("nsac.payment-reminder");

const LANGUAGE_NAME: Record<ReminderLanguage, string> = { en: "English", fr: "French" };
const sameTemplates = (a: Templates, b: Templates) => JSON.stringify(a) === JSON.stringify(b);

export default function PaymentReminderDialog({
  people,
  onSent,
  onClose,
}: {
  /** One person, or everyone awaiting payment (the admin picks who). */
  people: Attendee[];
  onSent: (results: ReminderResult[], recorded: boolean) => void;
  onClose: () => void;
}) {
  const { me } = useAdmin();
  const { confirm, popup } = usePopup();
  const id = useId();
  const single = people.length === 1 ? people[0] : null;

  const [draft, setDraft] = useState<Draft>(() => {
    const saved = lastDraft.load();
    return {
      replyTo: saved.replyTo ?? me?.email ?? "",
      signedBy: saved.signedBy ?? "",
      signerTitle: saved.signerTitle ?? "",
      copyToSender: saved.copyToSender ?? true,
      templates: saved.templates?.en && saved.templates?.fr ? saved.templates : DEFAULT_TEMPLATES,
    };
  });
  // One person: the language they get (their own by default). Several: the version being edited.
  const [language, setLanguage] = useState<ReminderLanguage>(single ? reminderLanguage(single) : "en");
  // Several people: who gets it. Anyone reminded in the last day starts unticked.
  const [chosen, setChosen] = useState<Set<string>>(() => new Set(people.filter((p) => single || !remindedRecently(p)).map((p) => p.id)));
  const [tried, setTried] = useState(false);

  const recipients = useMemo(() => people.filter((p) => chosen.has(p.id)), [people, chosen]);
  // The preview shows someone who gets this language's version, if anyone does.
  const previewPerson = single ?? recipients.find((p) => reminderLanguage(p) === language) ?? recipients[0] ?? null;

  const parsed = parseReminderInput(draft);
  const valid = "value" in parsed;
  const composer = useEmailComposer<{ to: string; subject: string; html: string }, ReminderFieldErrors>(
    "/api/admin/payment-reminder",
    valid && previewPerson ? { ids: [previewPerson.id], language, ...draft } : null
  );
  const { preview, loading, previewError, sending } = composer;
  const fields: ReminderFieldErrors = "fields" in parsed ? parsed.fields : composer.fields;
  const shown = (k: keyof ReminderFieldErrors) => (tried || k.includes(".") ? fields[k] : draft[k as "replyTo"]?.trim() ? fields[k] : undefined) || undefined;

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => {
    setDraft((d) => ({ ...d, [k]: v }));
    composer.clearFields();
  };
  const setTemplate = (k: keyof ReminderTemplate, v: string) =>
    set("templates", { ...draft.templates, [language]: { ...draft.templates[language], [k]: v } });

  async function send() {
    setTried(true);
    composer.setSendError("");
    if (!valid) {
      const firstBad = (["replyTo", "signedBy", "signerTitle"] as const).find((k) => fields[k]);
      if (firstBad) document.getElementById(`${id}-${firstBad}`)?.focus();
      else if (Object.keys(fields).some((k) => k.startsWith(language === "en" ? "fr" : "en"))) setLanguage(language === "en" ? "fr" : "en");
      return;
    }
    if (!recipients.length) {
      composer.setSendError("Tick at least one person.");
      return;
    }
    const recent = recipients.filter((p) => remindedRecently(p));
    if (recent.length) {
      const ok = await confirm({
        title: single ? `${single.full_name} was reminded ${relativeTime(single.payment_reminder_sent_at!)}` : `${recent.length} of them were reminded in the last day`,
        body: single
          ? "Send another reminder anyway?"
          : `${recent.map((p) => p.full_name).join(", ")}. Send them another reminder anyway?`,
        confirmLabel: "Send anyway",
      });
      if (!ok) return;
    }
    const sent = await composer.send<{ results: ReminderResult[]; recorded: boolean }>({ ids: recipients.map((p) => p.id), ...(single ? { language } : {}), ...draft });
    if (!sent) return;
    lastDraft.save(draft);
    onSent(sent.results, sent.recorded);
    onClose();
  }

  const input = (k: "replyTo" | "signedBy" | "signerTitle", hint?: boolean) => ({
    id: `${id}-${k}`,
    value: draft[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => set(k, e.target.value),
    className: inputClass(!!shown(k)),
    disabled: sending,
    "aria-invalid": !!shown(k),
    "aria-describedby": describedBy(`${id}-${k}`, { hint, error: shown(k) }),
  });
  const byLanguage = { en: recipients.filter((p) => reminderLanguage(p) === "en").length, fr: recipients.filter((p) => reminderLanguage(p) === "fr").length };
  const edited = !sameTemplates(draft.templates, DEFAULT_TEMPLATES);

  return (
    <SendEmailDialog
      id={id}
      title={single ? `Payment reminder for ${single.full_name}` : "Remind everyone awaiting payment"}
      subtitle={
        single
          ? `To ${single.email} · registered ${relativeTime(single.created_at)}`
          : `${people.length} ${people.length === 1 ? "person has" : "people have"} filled in the form without paying.`
      }
      composer={composer}
      onSend={() => void send()}
      onClose={onClose}
      sendLabel={single ? "Send reminder" : `Send ${recipients.length} ${recipients.length === 1 ? "reminder" : "reminders"}`}
      canSend={recipients.length > 0}
      goesTo={
        <>
          {single ? (
            <>
              Goes to <strong className="text-ink">{single.email}</strong> in {LANGUAGE_NAME[language]}
            </>
          ) : (
            <>
              Goes to <strong className="text-ink">{recipients.length}</strong> {recipients.length === 1 ? "person" : "people"}, one email each
            </>
          )}
          {draft.copyToSender && draft.replyTo ? `, with a hidden copy to ${draft.replyTo}` : ""}.
        </>
      }
      details={
        <>
          {single?.payment_reminder_sent_at && (
            <Alert tone="info">
              Already reminded {relativeTime(single.payment_reminder_sent_at)}
              {(single.payment_reminder_count ?? 0) > 1 ? ` (${single.payment_reminder_count} reminders so far)` : ""}.
            </Alert>
          )}

          {!single && (
            <fieldset className="min-w-0 space-y-2">
              <legend className="text-sm font-semibold text-ink">Who gets it</legend>
              <div className="flex flex-wrap gap-x-4 text-sm">
                <button type="button" className={linkClass} onClick={() => setChosen(new Set(people.map((p) => p.id)))} disabled={sending}>
                  Everyone
                </button>
                <button type="button" className={linkClass} onClick={() => setChosen(new Set())} disabled={sending}>
                  Nobody
                </button>
              </div>
              <ul className="max-h-56 divide-y divide-line overflow-y-auto rounded-md border border-line">
                {people.map((p) => (
                  <li key={p.id}>
                    <label className="flex min-h-11 cursor-pointer items-start gap-3 px-3 py-2 text-sm hover:bg-canvas">
                      <input
                        type="checkbox"
                        className="mt-0.5 h-5 w-5 shrink-0"
                        checked={chosen.has(p.id)}
                        disabled={sending}
                        onChange={(e) =>
                          setChosen((s) => {
                            const next = new Set(s);
                            if (e.target.checked) next.add(p.id);
                            else next.delete(p.id);
                            return next;
                          })
                        }
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold text-ink">{p.full_name}</span>
                        <span className="block text-ink-3">
                          {LANGUAGE_NAME[reminderLanguage(p)]} · registered {relativeTime(p.created_at)}
                          {p.payment_reminder_sent_at ? ` · reminded ${relativeTime(p.payment_reminder_sent_at)}` : ""}
                        </span>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
              <p className="text-sm text-ink-3">People reminded in the last day start unticked.</p>
            </fieldset>
          )}

          <Field id={`${id}-replyTo`} label="Sender email" required hint="Replies go here. The email itself comes from the conference address." error={shown("replyTo")}>
            <input data-autofocus type="email" inputMode="email" autoComplete="email" maxLength={REMINDER_LIMITS.email} {...input("replyTo", true)} />
          </Field>
          <Field id={`${id}-signedBy`} label="Signed by" optionalLabel="optional" hint="Your name under the message. Without it, it's signed by the conference team." error={shown("signedBy")}>
            <input autoComplete="name" maxLength={REMINDER_LIMITS.name} {...input("signedBy", true)} />
          </Field>
          {draft.signedBy.trim() && (
            <Field id={`${id}-signerTitle`} label="Their title" optionalLabel="optional" error={shown("signerTitle")}>
              <input maxLength={REMINDER_LIMITS.title} {...input("signerTitle")} />
            </Field>
          )}

          <div className="space-y-3 rounded-md border border-line p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-semibold text-ink">{single ? "Language" : "Message"}</span>
              <div role="group" aria-label={single ? "Language they get" : "Version to edit"} className="inline-flex overflow-hidden rounded-md border border-line-strong">
                {(["en", "fr"] as const).map((l) => (
                  <button
                    key={l}
                    type="button"
                    aria-pressed={language === l}
                    onClick={() => setLanguage(l)}
                    className={cx(
                      "min-h-11 border-l border-line-strong px-3 text-sm font-semibold transition-colors duration-150 first:border-l-0 sm:min-h-9",
                      language === l ? "bg-blue text-white" : "bg-surface text-ink-2 hover:bg-subtle"
                    )}
                  >
                    {LANGUAGE_NAME[l]}
                    {!single && ` (${byLanguage[l]})`}
                  </button>
                ))}
              </div>
            </div>
            {!single && <p className="text-sm text-ink-3">Each person gets the version in their language. Edit both if you change the wording.</p>}
            <Field id={`${id}-subject`} label="Subject" required error={shown(`${language}.subject`)}>
              <input
                id={`${id}-subject`}
                className={inputClass(!!shown(`${language}.subject`))}
                value={draft.templates[language].subject}
                maxLength={REMINDER_LIMITS.subject}
                disabled={sending}
                onChange={(e) => setTemplate("subject", e.target.value)}
                aria-invalid={!!shown(`${language}.subject`)}
                aria-describedby={describedBy(`${id}-subject`, { error: shown(`${language}.subject`) })}
              />
            </Field>
            <Field
              id={`${id}-message`}
              label="Message"
              required
              hint={`${PLACEHOLDERS.firstName}, ${PLACEHOLDERS.ticket} and ${PLACEHOLDERS.price} are filled in for each person. A blank line starts a new paragraph. The payment button and their ticket and price are added below it.`}
              error={shown(`${language}.message`)}
            >
              <textarea
                id={`${id}-message`}
                rows={10}
                className={inputClass(!!shown(`${language}.message`), "min-h-56 text-base leading-relaxed")}
                value={draft.templates[language].message}
                maxLength={REMINDER_LIMITS.message}
                disabled={sending}
                onChange={(e) => setTemplate("message", e.target.value)}
                aria-invalid={!!shown(`${language}.message`)}
                aria-describedby={describedBy(`${id}-message`, { hint: true, error: shown(`${language}.message`) })}
              />
            </Field>
            {edited && (
              <button type="button" className={cx(linkClass, "text-sm")} disabled={sending} onClick={() => set("templates", DEFAULT_TEMPLATES)}>
                Go back to the standard wording
              </button>
            )}
          </div>

          <CopyToSender checked={draft.copyToSender} disabled={sending} onChange={(v) => set("copyToSender", v)} />
        </>
      }
      previewBar={
        <>
          <p className="text-sm font-semibold text-ink">
            {previewPerson ? `Preview for ${previewPerson.full_name}` : "Preview"}
          </p>
          <p className="ml-auto min-w-0 truncate text-sm text-ink-3" aria-live="polite">
            {loading ? "Updating the preview…" : preview && valid ? preview.subject : ""}
          </p>
        </>
      }
      preview={
        !previewPerson ? (
        <p className="text-sm text-ink-3">Tick someone to see their email.</p>
      ) : !valid ? (
        <p className="text-sm text-ink-3">Fill in the highlighted fields to see the email.</p>
      ) : previewError ? (
        <Alert tone="error">{previewError}</Alert>
      ) : !preview ? (
        <div aria-hidden="true" className="mx-auto h-full min-h-[36rem] w-full max-w-2xl animate-pulse rounded-sm bg-subtle" />
      ) : (
        <EmailPreview html={preview.html} />
      )
      }
    >
      {popup}
    </SendEmailDialog>
  );
}
