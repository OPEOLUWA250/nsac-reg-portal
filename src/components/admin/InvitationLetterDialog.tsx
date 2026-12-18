"use client";

import { useId, useState } from "react";
import { Alert, Field, cx, describedBy, inputClass, linkClass } from "@/components/ui";
import { useAdmin } from "@/components/admin/AdminContext";
import SendEmailDialog, { CopyToSender, EmailPreview, rememberedDraft, useEmailComposer } from "@/components/admin/SendEmailDialog";
import { formatDateTime } from "@/lib/admin-format";
import { LETTER_LIMITS, parseLetterInput, type LetterFieldErrors, type LetterLanguage } from "@/lib/invitation-letter";
import type { Attendee } from "@/lib/types";

// "Send email" for someone who asked for an invitation letter. The letter is
// filled in from their registration; the admin adds the sender's email (where
// replies go) and who signs it, checks the letter and the email side by side,
// and only then sends it. Nothing is ever sent without this step.

interface Draft {
  senderEmail: string;
  signatoryName: string;
  signatoryTitle: string;
  passportNumber: string;
  language: LetterLanguage;
  copyToSender: boolean;
}

interface Preview {
  to: string;
  subject: string;
  html: string;
  pages: string[];
  filename: string;
}

// The sender and signatory are remembered in this browser for the next letter.
const sender = rememberedDraft<Pick<Draft, "senderEmail" | "signatoryName" | "signatoryTitle">>("nsac.invitation-letter.sender");

export default function InvitationLetterDialog({
  attendee: a,
  onSent,
  onClose,
  onPassport,
}: {
  attendee: Attendee;
  /** After sending: the updated registration (when it could be recorded) and what to tell the admin. */
  onSent: (updated: Attendee | null, message: string) => void;
  onClose: () => void;
  /** Opens their passport, to read the number (super admins). */
  onPassport?: () => void;
}) {
  const { me } = useAdmin();
  const id = useId();
  const [draft, setDraft] = useState<Draft>(() => {
    const saved = sender.load();
    return {
      senderEmail: saved.senderEmail ?? me?.email ?? "",
      signatoryName: saved.signatoryName ?? "",
      signatoryTitle: saved.signatoryTitle ?? "",
      passportNumber: "",
      language: a.language === "fr" ? "fr" : "en",
      copyToSender: true,
    };
  });
  const [tab, setTab] = useState<"letter" | "email">("letter");
  const [tried, setTried] = useState(false);

  const parsed = parseLetterInput({ ...draft });
  const valid = "value" in parsed;
  const composer = useEmailComposer<Preview, LetterFieldErrors>("/api/admin/invitation-letter", valid ? { id: a.id, ...draft } : null);
  const { preview, loading, previewError, sending } = composer;
  const fields: LetterFieldErrors = "fields" in parsed ? parsed.fields : composer.fields;
  // Mistakes in what was typed show at once; empty required fields once they try to send.
  const shown = (k: keyof LetterFieldErrors) => (tried || String(draft[k as keyof Draft] ?? "").trim() ? fields[k] : undefined) || undefined;
  const missing = !draft.senderEmail.trim() || !draft.signatoryName.trim();

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => {
    setDraft((d) => ({ ...d, [k]: v }));
    composer.clearFields();
  };

  async function send() {
    setTried(true);
    composer.setSendError("");
    if (!valid || !preview) {
      const firstBad = (["senderEmail", "signatoryName", "signatoryTitle", "passportNumber"] as const).find((k) => fields[k]);
      if (firstBad) document.getElementById(`${id}-${firstBad}`)?.focus();
      return;
    }
    const sent = await composer.send<{ recorded: boolean; warning?: string; attendee?: Attendee }>({ id: a.id, ...draft });
    if (!sent) return;
    sender.save({ senderEmail: draft.senderEmail, signatoryName: draft.signatoryName, signatoryTitle: draft.signatoryTitle });
    onSent(sent.attendee ?? null, sent.warning ?? `Invitation letter emailed to ${a.email}.`);
    onClose();
  }

  const input = (k: "senderEmail" | "signatoryName" | "signatoryTitle" | "passportNumber", hint?: boolean) => ({
    id: `${id}-${k}`,
    value: draft[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => set(k, e.target.value),
    className: inputClass(!!shown(k)),
    disabled: sending,
    "aria-invalid": !!shown(k),
    "aria-describedby": describedBy(`${id}-${k}`, { hint, error: shown(k) }),
  });

  return (
    <SendEmailDialog
      id={id}
      title={`Invitation letter for ${a.full_name}`}
      subtitle={`To ${a.email} · ${a.nationality ?? "Nationality not given"}`}
      composer={composer}
      onSend={() => void send()}
      onClose={onClose}
      sendLabel="Send email"
      canSend={Boolean(preview) || !loading}
      goesTo={
        <>
          Goes to <strong className="text-ink">{a.email}</strong>
          {draft.copyToSender && draft.senderEmail ? `, with a hidden copy to ${draft.senderEmail}` : ""}.
        </>
      }
      details={
        <>
          {a.invitation_letter_sent_at && (
            <Alert tone="info">
              Already sent {formatDateTime(a.invitation_letter_sent_at)}
              {a.invitation_letter_sent_by ? ` by ${a.invitation_letter_sent_by}` : ""}. Sending again emails them a new copy.
            </Alert>
          )}
          {!a.passport_path && <Alert tone="info">They haven&apos;t uploaded a passport. Check their details before sending.</Alert>}

          <Field id={`${id}-senderEmail`} label="Sender email" required hint="Replies go here, and the letter gives it as the contact." error={shown("senderEmail")}>
            <input data-autofocus type="email" inputMode="email" autoComplete="email" maxLength={LETTER_LIMITS.email} {...input("senderEmail", true)} />
          </Field>
          <Field id={`${id}-signatoryName`} label="Signed by" required hint="The person whose name is under the letter." error={shown("signatoryName")}>
            <input autoComplete="name" maxLength={LETTER_LIMITS.name} {...input("signatoryName", true)} />
          </Field>
          <Field id={`${id}-signatoryTitle`} label="Their title" optionalLabel="optional" hint="Such as Conference Director." error={shown("signatoryTitle")}>
            <input maxLength={LETTER_LIMITS.title} {...input("signatoryTitle", true)} />
          </Field>
          <Field
            id={`${id}-passportNumber`}
            label="Passport number"
            optionalLabel="optional"
            hint={
              <>
                Consulates match it with the visa application.
                {a.passport_path && onPassport && (
                  <>
                    {" "}
                    <button type="button" onClick={onPassport} className={linkClass}>
                      View their passport
                    </button>
                  </>
                )}
              </>
            }
            error={shown("passportNumber")}
          >
            <input autoComplete="off" spellCheck={false} autoCapitalize="characters" maxLength={LETTER_LIMITS.passport + 4} {...input("passportNumber", true)} />
          </Field>
          <Field id={`${id}-language`} label="Language">
            <select id={`${id}-language`} className={inputClass()} value={draft.language} disabled={sending} onChange={(e) => set("language", e.target.value as LetterLanguage)}>
              <option value="en">English</option>
              <option value="fr">French</option>
            </select>
          </Field>
          <CopyToSender checked={draft.copyToSender} disabled={sending} onChange={(v) => set("copyToSender", v)} />
        </>
      }
      previewBar={
        <>
          {(
            [
              ["letter", "Letter (PDF)"],
              ["email", "Email"],
            ] as const
          ).map(([t, label]) => (
            <button
              key={t}
              type="button"
              aria-pressed={tab === t}
              onClick={() => setTab(t)}
              className={cx(
                "min-h-9 rounded-md border px-3 text-sm font-semibold transition-colors duration-150",
                tab === t ? "border-blue bg-blue text-white" : "border-line-strong bg-surface text-ink-2 hover:bg-subtle"
              )}
            >
              {label}
            </button>
          ))}
          <p className="ml-auto text-sm text-ink-3" aria-live="polite">
            {loading ? "Updating the preview…" : preview && valid ? (tab === "email" ? preview.subject : preview.filename) : ""}
          </p>
        </>
      }
      preview={
        !valid ? (
        <p className="text-sm text-ink-3">
          {missing ? "Fill in the sender email and who signs the letter to see it." : "Correct the highlighted field to see the letter."}
        </p>
      ) : previewError ? (
        <Alert tone="error">{previewError}</Alert>
      ) : !preview ? (
        <div aria-hidden="true" className="mx-auto aspect-[210/297] w-full max-w-2xl animate-pulse rounded-sm bg-subtle" />
      ) : tab === "letter" ? (
        <div className="mx-auto max-w-2xl space-y-4">
          {preview.pages.map((src, i) => (
            // eslint-disable-next-line @next/next/no-img-element -- a picture drawn by the server for this preview
            <img key={i} src={src} alt={`Letter, page ${i + 1} of ${preview.pages.length}`} className="block w-full rounded-sm border border-line bg-white" />
          ))}
        </div>
      ) : (
        <EmailPreview html={preview.html} />
      )
      }
    />
  );
}
