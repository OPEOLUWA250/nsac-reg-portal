"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Alert, Button, cx } from "@/components/ui";
import { IconClose } from "@/components/icons";
import { useAdmin } from "@/components/admin/AdminContext";
import { useModalDialog } from "@/components/useModalDialog";

// An email an admin prepares and checks before it goes: what they set on the
// left, exactly what will be sent on the right. Used for invitation letters
// and payment reminders. Nothing is sent without this step.

/** Remembers what was typed (sender, signature) in this browser for next time. */
export function rememberedDraft<T>(key: string) {
  return {
    load(): Partial<T> {
      try {
        return JSON.parse(window.localStorage.getItem(key) ?? "{}") as Partial<T>;
      } catch {
        return {};
      }
    },
    save(draft: Partial<T>) {
      try {
        window.localStorage.setItem(key, JSON.stringify(draft));
      } catch {
        /* private window: they'll type it again next time */
      }
    },
  };
}

/**
 * The server side of the dialog. The preview is drawn again a moment after
 * typing stops, whenever `previewBody` changes (null: there's nothing to show
 * yet). `fields` are mistakes only the server could spot.
 */
export function useEmailComposer<Preview, Fields extends object>(url: string, previewBody: object | null) {
  const { apiCall } = useAdmin();
  const [preview, setPreview] = useState<Preview | null>(null);
  const [loading, setLoading] = useState(false);
  const [previewError, setPreviewError] = useState("");
  const [fields, setFields] = useState<Fields>({} as Fields);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState("");

  const request = useRef(0);
  const key = previewBody && JSON.stringify({ ...previewBody, action: "preview" });
  useEffect(() => {
    if (!key) return;
    const n = ++request.current;
    const timer = setTimeout(async () => {
      setLoading(true);
      setPreviewError("");
      try {
        const json = await apiCall(url, { method: "POST", body: key });
        if (n === request.current) setPreview(json as unknown as Preview);
      } catch (err) {
        if (n !== request.current) return;
        setPreviewError(err instanceof Error ? err.message : "Couldn't draw the preview.");
        setFields(fieldsOf<Fields>(err));
      } finally {
        if (n === request.current) setLoading(false);
      }
    }, 500);
    return () => clearTimeout(timer);
  }, [key, url, apiCall]);

  /** Sends it; null (with `sendError` saying why) if that didn't work. */
  async function send<Result>(body: object): Promise<Result | null> {
    setSending(true);
    try {
      return (await apiCall(url, { method: "POST", body: JSON.stringify({ ...body, action: "send" }) })) as unknown as Result;
    } catch (err) {
      setSendError(err instanceof Error ? err.message : "It didn't send. Try again.");
      setFields(fieldsOf<Fields>(err));
      return null;
    } finally {
      setSending(false);
    }
  }

  return { preview, loading, previewError, fields, clearFields: () => setFields({} as Fields), sending, sendError, setSendError, send };
}

const fieldsOf = <Fields,>(err: unknown) => (err as { body?: { fields?: Fields } }).body?.fields ?? ({} as Fields);

export default function SendEmailDialog({
  id,
  title,
  subtitle,
  details,
  previewBar,
  preview,
  goesTo,
  sendLabel,
  canSend,
  composer: { loading, sending, sendError },
  onSend,
  onClose,
  children,
}: {
  id: string;
  title: ReactNode;
  subtitle: ReactNode;
  /** What the admin fills in. The field marked data-autofocus starts with the focus. */
  details: ReactNode;
  /** The strip above the preview: what it shows, its subject or file name. */
  previewBar: ReactNode;
  preview: ReactNode;
  /** "Goes to …", next to the buttons. */
  goesTo: ReactNode;
  sendLabel: string;
  canSend: boolean;
  composer: { loading: boolean; sending: boolean; sendError: string };
  onSend: () => void;
  onClose: () => void;
  /** Questions that open on top, such as "Send anyway?". */
  children?: ReactNode;
}) {
  const dialog = useModalDialog((element) => element.querySelector<HTMLElement>("[data-autofocus]")?.focus());

  return (
    <dialog
      ref={dialog}
      aria-labelledby={`${id}-title`}
      aria-modal="true"
      className="fixed inset-0 m-auto h-[calc(100dvh-2rem)] max-h-none w-[calc(100%-2rem)] max-w-6xl overflow-hidden rounded-lg border border-line bg-surface p-0 text-ink backdrop:bg-blue/50"
      onCancel={(e) => {
        e.preventDefault();
        if (!sending) onClose();
      }}
      onKeyDown={(e) => e.stopPropagation()}
    >
      {children}
      <form
        noValidate
        className="flex h-full flex-col"
        onSubmit={(e) => {
          e.preventDefault();
          onSend();
        }}
      >
        <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <h2 id={`${id}-title`} className="font-display text-xl font-bold text-blue">
              {title}
            </h2>
            <p className="truncate text-sm text-ink-3">{subtitle}</p>
          </div>
          <button
            type="button"
            aria-label="Close without sending"
            disabled={sending}
            onClick={onClose}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-ink-3 transition-colors duration-150 hover:bg-subtle disabled:opacity-50"
          >
            <IconClose />
          </button>
        </div>

        <div className="grid min-h-0 flex-1 overflow-y-auto md:grid-cols-[24rem_1fr] md:overflow-hidden">
          <div className="space-y-4 border-line p-5 sm:p-6 md:overflow-y-auto md:border-r">{details}</div>
          <section aria-label="Preview" className="flex min-h-[32rem] flex-col bg-canvas md:min-h-0">
            <div className="flex flex-wrap items-center gap-2 border-b border-line px-5 py-3 sm:px-6">{previewBar}</div>
            <div className={cx("relative min-h-0 flex-1 overflow-y-auto p-4 transition-opacity duration-150 sm:p-6", loading && "opacity-60")}>{preview}</div>
          </section>
        </div>

        <div className="space-y-3 border-t border-line bg-canvas px-5 py-4 sm:px-6">
          {sendError && <Alert tone="error">{sendError}</Alert>}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <p className="text-sm text-ink-3 sm:mr-auto">{goesTo}</p>
            {/* Side by side on phones too, so the preview keeps the room. */}
            <div className="grid grid-cols-2 gap-3 sm:flex">
              <Button variant="outline" disabled={sending} onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" loading={sending} disabled={!canSend}>
                {sending ? "Sending…" : sendLabel}
              </Button>
            </div>
          </div>
        </div>
      </form>
    </dialog>
  );
}

/** "Send a hidden copy to the sender", the same in every email dialog. */
export function CopyToSender({ checked, disabled, onChange }: { checked: boolean; disabled: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="flex min-h-11 items-center gap-3 text-sm text-ink">
      <input type="checkbox" className="h-5 w-5 shrink-0" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      Send a hidden copy to the sender
    </label>
  );
}

/** The email as the person will see it. Its links open in a new tab, not inside the preview. */
export function EmailPreview({ html }: { html: string }) {
  return (
    <iframe
      title="Email preview"
      srcDoc={html.replace("<head>", '<head><base target="_blank" />')}
      sandbox="allow-popups allow-popups-to-escape-sandbox"
      className="mx-auto block h-full min-h-[36rem] w-full max-w-2xl rounded-sm border border-line bg-white"
    />
  );
}
