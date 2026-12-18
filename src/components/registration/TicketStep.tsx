import { IconCheck } from "@/components/icons";
import { Button, cx, describedBy, Field, FieldError, inputClass, linkClass } from "@/components/ui";
import { Agreement, RadioGroup, Section, TextField } from "@/components/registration/fields";
import type { AppliedPromo, StepProps, TicketOption } from "@/components/registration/form-state";
import { EUROPEAN_VAT_COUNTRIES } from "@/lib/countries";
import { deadlineInVisitorTime, formatDeadline } from "@/lib/deadline-time";
import type { Language } from "@/lib/registration-fields";
import { formatPrice, STUDENT_TICKET_ID } from "@/lib/tickets";

/** Step 3: ticket, code, invoice details and agreements. */
export default function TicketStep({
  t,
  lang,
  form,
  update,
  err,
  tickets,
  inBrowser,
  appliedPromo,
  checkingPromo,
  applyPromo,
  removePromo,
  privacyPolicyUrl,
}: StepProps & {
  lang: Language;
  tickets: TicketOption[];
  /** The visitor's own clock is only known in the browser (false on the server). */
  inBrowser: boolean;
  appliedPromo: AppliedPromo | null;
  checkingPromo: boolean;
  applyPromo: () => void;
  removePromo: () => void;
  privacyPolicyUrl: string;
}) {
  const vatRequired = EUROPEAN_VAT_COUNTRIES.has(form.organizationCountry);
  const privacyToken = "{privacy}";
  const [consentBefore, consentAfter] = t.fields.safetyConsent(privacyToken).split(privacyToken);
  const privacyLabel = lang === "fr" ? "politique de confidentialité" : "privacy policy";
  // Our own /privacy page opens in the form's language.
  const privacyHref = privacyPolicyUrl.startsWith("/") ? `${privacyPolicyUrl}?lang=${lang}` : privacyPolicyUrl;

  return (
    <>
      <Section title={t.sections.ticket}>
        <fieldset id="field-ticket" className="space-y-3" aria-describedby={err("ticket") ? "field-ticket-error" : undefined}>
          <legend className="mb-2 text-sm font-semibold text-ink">{t.fields.ticket}</legend>
          {tickets.map((tk) => {
            const checked = form.ticket === tk.id;
            const localUntil = inBrowser && tk.availableUntil ? deadlineInVisitorTime(tk.availableUntil, lang) : null;
            return (
              <label
                key={tk.id}
                className={cx(
                  "flex cursor-pointer items-start justify-between gap-4 rounded-md border bg-surface p-4 transition-colors duration-150 has-[:focus-visible]:border-blue has-[:focus-visible]:ring-1 has-[:focus-visible]:ring-blue",
                  checked ? "border-blue ring-1 ring-blue" : "border-line-strong hover:border-ink-3 hover:bg-canvas"
                )}
              >
                <span className="flex items-start gap-3">
                  <input
                    type="radio"
                    name="ticket"
                    value={tk.id}
                    checked={checked}
                    onChange={() => update("ticket", tk.id)}
                    className="mt-0.5 h-5 w-5 shrink-0 focus-visible:outline-none"
                  />
                  <span>
                    <span className="block font-semibold text-ink">{tk.name[lang]}</span>
                    {tk.description[lang] && <span className="block text-sm text-ink-3">{tk.description[lang]}</span>}
                    {tk.availableUntil && (
                      <span className="mt-1 block text-sm text-ink-2">
                        {t.fields.ticketUntil(formatDeadline(tk.availableUntil, lang))}
                        {localUntil && <span className="text-ink-3"> {t.fields.ticketUntilLocal(localUntil)}</span>}
                      </span>
                    )}
                  </span>
                </span>
                <span className="font-display text-lg font-bold whitespace-nowrap text-blue">
                  {formatPrice(tk.amountCents, tk.currency, lang)}
                </span>
              </label>
            );
          })}
          {err("ticket") && <FieldError id="field-ticket-error">{err("ticket")}</FieldError>}
        </fieldset>
        {form.ticket === STUDENT_TICKET_ID ? (
          <Field id="field-studentCode" label={t.fields.studentCode} required hint={t.fields.studentCodeHint} error={err("studentCode")}>
            <input
              id="field-studentCode"
              className={inputClass(!!err("studentCode"), "font-mono uppercase")}
              value={form.studentCode}
              onChange={(e) => update("studentCode", e.target.value.toUpperCase())}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              maxLength={20}
              required
              aria-invalid={!!err("studentCode")}
              aria-describedby={describedBy("field-studentCode", { hint: true, error: err("studentCode") })}
            />
            <p className="mt-2 text-sm text-ink-3">{t.fields.studentDelegate}</p>
          </Field>
        ) : (
        <Field id="field-promoCode" label={t.fields.promoCode} optionalLabel={t.optional} hint={appliedPromo ? undefined : t.fields.promoHint} error={err("promoCode")}>
          {appliedPromo ? (
            <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-success bg-surface px-4 py-3">
              <span className="flex items-center gap-2 text-base font-semibold text-success">
                <IconCheck className="h-5 w-5 shrink-0" />
                {t.promo.applied(appliedPromo.code, appliedPromo.percentOff)}
              </span>
              <Button variant="ghost" size="sm" onClick={removePromo}>
                {t.promo.remove}
              </Button>
            </div>
          ) : (
            <div className="flex gap-2">
              <input
                id="field-promoCode"
                className={inputClass(!!err("promoCode"), "font-mono uppercase")}
                value={form.promoCode}
                onChange={(e) => update("promoCode", e.target.value.toUpperCase())}
                onKeyDown={(e) => {
                  // Enter applies the code rather than submitting the form.
                  if (e.key === "Enter") {
                    e.preventDefault();
                    applyPromo();
                  }
                }}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                maxLength={40}
                aria-invalid={!!err("promoCode")}
                aria-describedby={describedBy("field-promoCode", { hint: true, error: err("promoCode") })}
              />
              <Button variant="outline" className="shrink-0" onClick={() => applyPromo()} loading={checkingPromo} disabled={!form.promoCode.trim()}>
                {checkingPromo ? t.promo.checking : t.promo.apply}
              </Button>
            </div>
          )}
        </Field>
        )}
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField
            name="vatNumber"
            label={t.fields.vatNumber}
            optionalLabel={vatRequired ? undefined : t.optional}
            hint={vatRequired ? t.fields.vatRequiredHint : t.fields.vatHint}
            value={form.vatNumber}
            onChange={(v) => update("vatNumber", v)}
            error={err("vatNumber")}
          />
          <TextField name="invoiceId" label={t.fields.invoiceId} optionalLabel={t.optional} value={form.invoiceId} onChange={(v) => update("invoiceId", v)} error={err("invoiceId")} />
        </div>
      </Section>

      <Section title={t.sections.agreements}>
        <Agreement name="safetyConsent" checked={form.safetyConsent} onChange={(v) => update("safetyConsent", v)} error={err("safetyConsent")}>
          {consentBefore}
          <a href={privacyHref} target="_blank" rel="noopener noreferrer" className={linkClass}>
            {privacyLabel}
          </a>
          {consentAfter}
        </Agreement>
        <RadioGroup
          name="shareDetails"
          label={t.fields.shareDetails}
          hint={t.fields.shareDetailsHint}
          value={form.shareDetails}
          onChange={(v) => update("shareDetails", v)}
          options={[
            { value: "yes", label: t.shareYes },
            { value: "no", label: t.shareNo },
          ]}
          error={err("shareDetails")}
          columns
        />
        <Agreement name="optInOrganizer" checked={form.optInOrganizer} onChange={(v) => update("optInOrganizer", v)} error={err("optInOrganizer")}>
          {t.fields.optInOrganizer}
        </Agreement>
        <Agreement name="optInSponsors" checked={form.optInSponsors} onChange={(v) => update("optInSponsors", v)} error={err("optInSponsors")}>
          {t.fields.optInSponsors}
        </Agreement>
      </Section>
    </>
  );
}
