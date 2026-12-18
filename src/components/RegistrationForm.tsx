"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Alert, Button, Card, Eyebrow, LanguageSwitch, linkClass } from "@/components/ui";
import { IconAlert, IconCheck } from "@/components/icons";
import AboutYouStep from "@/components/registration/AboutYouStep";
import OrganizationStep from "@/components/registration/OrganizationStep";
import Review from "@/components/registration/Review";
import StepProgress from "@/components/registration/StepProgress";
import TicketStep from "@/components/registration/TicketStep";
import { emailTaken, uploadWithProgress } from "@/components/registration/api";
import {
  EMPTY_FORM,
  errorsForStep,
  LAST_STEP,
  stepOfField,
  type AppliedPromo,
  type FormState,
  type TicketOption,
} from "@/components/registration/form-state";
import { useCountryOptions } from "@/components/registration/useCountryOptions";
import { useTurnstile } from "@/components/registration/useTurnstile";
import { clearDraft, readDraft, saveDraft } from "@/lib/registration-draft";
import { preferredLanguage, setSiteLanguage } from "@/lib/site-language";
import { COPY } from "@/lib/registration-copy";
import {
  PASSPORT_MAX_BYTES,
  PASSPORT_MIME_TYPES,
  validateRegistration,
  registrationAgreementErrors,
  type FieldError as FieldErrorCode,
  type FieldName,
  type Language,
  type ValidationErrors,
} from "@/lib/registration-fields";
import { discountedCents, formatPrice, STUDENT_TICKET_ID } from "@/lib/tickets";
import { REGISTRATION_CATEGORIES } from "@/lib/types";
import { EVENT_INFO } from "@/lib/event-info";
import { shrinkPhoto } from "@/lib/shrink-photo";

// The registration form: what was typed, moving between the three steps, and
// sending it. The steps themselves are in components/registration.

interface Props {
  tickets: TicketOption[];
  turnstileSiteKey?: string;
  privacyPolicyUrl: string;
  registrationOpen: boolean;
  /** Usually left out: read from the page address (?payment=cancelled) in the browser, so the page can be cached. */
  paymentCancelled?: boolean;
  /** From ?lang=fr on the link, e.g. the home page's French link. */
  initialLang?: Language;
}

type Phase =
  | { kind: "editing" }
  | { kind: "submitting" }
  | { kind: "uploading"; pct: number }
  | { kind: "redirecting" }
  | { kind: "already_registered" };

/** The page address doesn't change while the form is open, so there's nothing to listen to. */
const subscribeToNothing = () => () => {};

export default function RegistrationForm({
  tickets,
  turnstileSiteKey,
  privacyPolicyUrl,
  registrationOpen,
  paymentCancelled: paymentCancelledProp,
  initialLang: initialLangProp,
}: Props) {
  // ?payment=cancelled and ?lang= come from the address in the browser (empty on the
  // server), so the registration page itself can be served from the cache.
  const search = useSyncExternalStore(subscribeToNothing, () => window.location.search, () => "");
  // The visitor's own clock is only known in the browser (false on the server).
  const inBrowser = useSyncExternalStore(subscribeToNothing, () => true, () => false);
  const urlParams = new URLSearchParams(search);
  const paymentCancelled = paymentCancelledProp ?? urlParams.get("payment") === "cancelled";
  const urlLang = urlParams.get("lang");
  const initialLang = initialLangProp ?? (urlLang === "fr" ? "fr" : urlLang === "en" ? "en" : undefined);
  const [lang, setLang] = useState<Language>("en");
  const t = COPY[lang];
  const [form, setForm] = useState<FormState>(() => ({
    ...EMPTY_FORM,
    ticket: tickets.length === 1 ? tickets[0].id : "",
  }));
  const [passportFile, setPassportFile] = useState<File | null>(null);
  // Counts file choices, so a slow shrink can't overwrite a newer choice.
  const passportPick = useRef(0);
  const [errors, setErrors] = useState<ValidationErrors>({});
  const [banner, setBanner] = useState<string>("");
  const [notice, setNotice] = useState<string>("");
  const [phase, setPhase] = useState<Phase>({ kind: "editing" });
  const [step, setStep] = useState(0);
  // True when answers from an earlier visit were restored ("Welcome back").
  const [resumed, setResumed] = useState(false);
  // A promo code the server has confirmed (shown as a discount before payment).
  const [appliedPromo, setAppliedPromo] = useState<AppliedPromo | null>(null);
  const [checkingPromo, setCheckingPromo] = useState(false);
  const [checkingEmail, setCheckingEmail] = useState(false);
  // The email as typed right now, for answers that arrive after it changed.
  const currentEmail = useRef(form.email);
  useEffect(() => {
    currentEmail.current = form.email;
  }, [form.email]);
  // Set once the visitor changes something, so the empty form on first
  // load never overwrites a saved draft before it's restored.
  const dirty = useRef(false);
  const countryOptions = useCountryOptions(lang);
  const submissionId = useRef<string>("");
  const formTop = useRef<HTMLDivElement>(null);
  // The spam check sits on the last step.
  const { boxRef: turnstileBox, getToken: turnstileToken, resetToken: resetTurnstile } = useTurnstile(turnstileSiteKey, step === LAST_STEP);

  // Language: the link's ?lang=, else the saved choice, else the phone's
  // language (French → fr).
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reading browser-only settings after hydration
    setLang(initialLang ?? preferredLanguage());
  }, [initialLang]);

  // The header and footer follow the form's language.
  useEffect(() => {
    setSiteLanguage(lang, { remember: lang === initialLang });
  }, [lang, initialLang]);

  // Restore answers saved in this browser (a refresh, a closed tab, or back
  // from a cancelled payment, then straight to the last step), on the step
  // the visitor had reached.
  useEffect(() => {
    const draft = readDraft();
    if (!draft) return;
    const saved = draft.form as Partial<FormState>;
    // A ticket that has since gone off sale (e.g. Early Bird ended) is dropped.
    const ticketStillOnSale = tickets.some((tk) => tk.id === saved.ticket);
    // So is a category no longer on the form (Speaker or VIP, now given by admins).
    const categoryStillOffered = (REGISTRATION_CATEGORIES as readonly unknown[]).includes(saved.category);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- restoring a draft saved in this browser
    setForm((f) => ({
      ...f,
      ...saved,
      ticket: ticketStillOnSale ? (saved.ticket as string) : f.ticket,
      category: categoryStillOffered ? (saved.category as string) : f.category,
      website: "",
    }));
    if (draft.id) submissionId.current = draft.id;
    const savedStep = Math.min(Math.max(0, draft.step), LAST_STEP);
    // Read straight from the address: this runs once, before the URL store above has updated.
    const cameBackFromPayment = paymentCancelledProp ?? new URLSearchParams(window.location.search).get("payment") === "cancelled";
    setStep(cameBackFromPayment ? LAST_STEP : savedStep);
    // "Welcome back" only when there's something to come back to.
    if (!cameBackFromPayment && (savedStep > 0 || Object.values(saved).some((v) => typeof v === "string" && v.trim()))) {
      setResumed(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only on first load
  }, []);

  /** Forgets the saved answers and starts a new registration on step 1. */
  function startOver() {
    clearDraft();
    dirty.current = false;
    submissionId.current = "";
    setForm({ ...EMPTY_FORM, ticket: tickets.length === 1 ? tickets[0].id : "" });
    setPassportFile(null);
    setErrors({});
    setBanner("");
    setNotice("");
    setResumed(false);
    setAppliedPromo(null);
    setStep(0);
    setPhase({ kind: "editing" });
  }

  // Browsers keep a frozen copy of this page when we send the visitor to
  // Stripe. Coming back (Back button) restores it mid-"redirecting", with
  // the button disabled — so reset it to a usable state.
  useEffect(() => {
    const onPageShow = (e: PageTransitionEvent) => {
      if (!e.persisted) return;
      setNotice("");
      setBanner("");
      if (readDraft()) {
        // Came back from Stripe without paying: keep their answers.
        setPhase((p) => (p.kind === "already_registered" ? p : { kind: "editing" }));
        return;
      }
      // The draft is gone: payment succeeded (the success page clears it).
      // Start a fresh registration on step 1.
      startOver();
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- startOver only uses setters and refs
  }, [tickets]);

  useEffect(() => {
    if (!dirty.current) return;
    saveDraft({ form: { ...form, website: "" }, step, id: submissionId.current || undefined });
  }, [form, step]);

  function chooseLang(next: Language) {
    setLang(next);
    setSiteLanguage(next, { remember: true });
  }

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    dirty.current = true;
    if (key === "promoCode") setAppliedPromo(null);
    if (key === "ticket" && value === STUDENT_TICKET_ID) {
      // Students register as Delegates, and promo codes don't apply.
      setAppliedPromo(null);
      setForm((f) => ({ ...f, ticket: value as string, category: "delegate", promoCode: "" }));
      setErrors((e) => ({ ...e, ticket: undefined, category: undefined, promoCode: undefined }));
      return;
    }
    // Some codes only work with certain tickets: check again for the new one.
    if (key === "ticket" && appliedPromo && value !== form.ticket) applyPromo(appliedPromo.code, value as string);
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => (key in e ? { ...e, [key]: undefined } : e));
  }

  const selectedTicket = tickets.find((tk) => tk.id === form.ticket);
  const priceCents = selectedTicket
    ? appliedPromo
      ? discountedCents(selectedTicket.amountCents, appliedPromo.percentOff)
      : selectedTicket.amountCents
    : null;

  async function applyPromo(code = form.promoCode, ticket = form.ticket) {
    const typed = code.trim().toUpperCase();
    if (!typed) return;
    setCheckingPromo(true);
    setErrors((e) => ({ ...e, promoCode: undefined }));
    try {
      const res = await fetch("/api/promo/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: typed, ticket }),
        signal: AbortSignal.timeout(20_000),
      });
      const json = await res.json();
      if (json.ok) setAppliedPromo({ code: json.code, percentOff: json.percentOff });
      else {
        setAppliedPromo(null);
        setErrors((e) => ({ ...e, promoCode: json.error ?? "promo_unknown" }));
      }
    } catch {
      setAppliedPromo(null);
      setErrors((e) => ({ ...e, promoCode: "promo_unavailable" }));
    } finally {
      setCheckingPromo(false);
    }
  }

  function removePromo() {
    setAppliedPromo(null);
    update("promoCode", "");
  }

  // A code saved from an earlier visit is checked again when the ticket step shows.
  const restoredPromoChecked = useRef(false);
  useEffect(() => {
    if (step !== LAST_STEP || restoredPromoChecked.current || !form.promoCode || appliedPromo) return;
    restoredPromoChecked.current = true;
    applyPromo();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when reaching the ticket step
  }, [step]);
  const busy = phase.kind !== "editing" && phase.kind !== "already_registered";

  const payload = useMemo(
    () => ({
      ...form,
      promoCode: appliedPromo?.code ?? form.promoCode,
      language: lang,
      passport: passportFile ? { mime: passportFile.type, size: passportFile.size } : null,
    }),
    [form, lang, passportFile, appliedPromo]
  );

  function scrollToFirstError(errs: ValidationErrors) {
    // After a step change the field isn't on screen until the next render.
    setTimeout(() => {
      const first = Object.keys(errs)[0];
      const el = first ? document.getElementById(`field-${first}`) : null;
      (el ?? formTop.current)?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 60);
  }

  function goToStep(next: number) {
    dirty.current = true;
    setStep(next);
    setBanner("");
    formTop.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  /** Shows the errors, on the earliest step that has one. */
  function showErrors(errs: ValidationErrors) {
    const firstStep = Math.min(...Object.keys(errs).map(stepOfField));
    setStep(firstStep);
    setErrors(errs);
    setBanner(t.errors.summary);
    scrollToFirstError(errs);
  }

  async function handleNext() {
    if (!submissionId.current) submissionId.current = crypto.randomUUID();
    const check = validateRegistration({ ...payload, id: submissionId.current }, tickets.map((tk) => tk.id));
    const stepErrs = check.ok ? {} : errorsForStep(check.errors, step);
    if (step === 0 && !stepErrs.email && form.email.trim()) {
      setCheckingEmail(true);
      const taken = await emailTaken(form.email);
      setCheckingEmail(false);
      if (taken) stepErrs.email = "email_taken";
    }
    if (Object.keys(stepErrs).length > 0) {
      setErrors(stepErrs);
      setBanner(t.errors.summary);
      scrollToFirstError(stepErrs);
      return;
    }
    setErrors({});
    goToStep(step + 1);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    // Enter / "Continue" on the first steps moves to the next step.
    if (step < LAST_STEP) {
      handleNext();
      return;
    }
    setBanner("");
    setNotice("");

    // Same id for every retry of this submission, so a lost response can
    // never create two registrations.
    if (!submissionId.current) submissionId.current = crypto.randomUUID();

    const local = validateRegistration(
      { ...payload, id: submissionId.current },
      tickets.map((tk) => tk.id)
    );
    if (!local.ok) {
      showErrors(local.errors);
      return;
    }

    setPhase({ kind: "submitting" });
    let res: Response;
    let json: Record<string, unknown>;
    try {
      res = await fetch("/api/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...payload,
          id: submissionId.current,
          turnstileToken: turnstileToken(),
        }),
        signal: AbortSignal.timeout(45_000),
      });
      json = await res.json();
    } catch {
      setPhase({ kind: "editing" });
      setBanner(t.errors.network);
      return;
    } finally {
      resetTurnstile();
    }

    if (!res.ok) {
      setPhase({ kind: "editing" });
      if (json.error === "validation" && json.fields) {
        showErrors(json.fields as ValidationErrors);
      } else if (json.error === "spam_check_failed") setBanner(t.errors.spam);
      else if (json.error === "rate_limited") setBanner(t.errors.tooMany);
      else if (json.error === "registration_closed") setBanner(t.errors.closed);
      else if (json.error === "payment_unavailable") setBanner(t.errors.payment);
      else setBanner(t.errors.server);
      formTop.current?.scrollIntoView({ behavior: "smooth" });
      return;
    }

    if (json.status === "already_registered") {
      clearDraft();
      setPhase({ kind: "already_registered" });
      formTop.current?.scrollIntoView({ behavior: "smooth" });
      return;
    }

    if (json.status === "payment_required" && typeof json.checkoutUrl === "string") {
      if (json.passportSkipped) setNotice(t.passportSkipped);
      if (typeof json.passportUploadUrl === "string" && passportFile) {
        setPhase({ kind: "uploading", pct: 0 });
        try {
          // Already shrunk when it was chosen (onPassportChange).
          await uploadWithProgress(json.passportUploadUrl, passportFile, (pct) =>
            setPhase({ kind: "uploading", pct })
          );
        } catch {
          // Don't block payment on the passport: staff can collect it by email.
          setNotice(t.errors.passportUpload);
          await new Promise((r) => setTimeout(r, 2500));
        }
      }
      setPhase({ kind: "redirecting" });
      window.location.assign(json.checkoutUrl);
      return;
    }

    setPhase({ kind: "editing" });
    setBanner(t.errors.server);
  }

  async function onPassportChange(chosen: File | null) {
    const pick = ++passportPick.current;
    setErrors((e) => ({ ...e, passport: undefined }));
    if (!chosen) {
      setPassportFile(null);
      return;
    }
    if (!(PASSPORT_MIME_TYPES as readonly string[]).includes(chosen.type)) {
      setErrors((e) => ({ ...e, passport: "file_type" }));
      setPassportFile(null);
      return;
    }
    // Photos are shrunk first, so the limit applies to what we store.
    const file = await shrinkPhoto(chosen);
    if (pick !== passportPick.current) return; // another file was chosen meanwhile
    if (file.size > PASSPORT_MAX_BYTES) {
      setErrors((e) => ({ ...e, passport: "file_too_large" }));
      setPassportFile(null);
      return;
    }
    setPassportFile(file);
  }

  const err = (name: FieldName): string | undefined => {
    const code = errors[name] as FieldErrorCode | undefined;
    return code ? t.errors[code] : undefined;
  };

  const missingAgreement = Object.keys(registrationAgreementErrors({ ...form }))[0];
  const agreementsComplete = !missingAgreement;
  const stepProps = { t, form, update, err };

  // Format problems (email, phone…) show as soon as the visitor leaves a
  // field. "Required" waits for Continue, so a new form isn't covered in red.
  function checkField(name: FieldName) {
    const value = form[name as keyof FormState];
    if (typeof value !== "string" || !value.trim()) return;
    const check = validateRegistration({ ...payload, id: submissionId.current }, tickets.map((tk) => tk.id));
    const code = check.ok ? undefined : check.errors[name];
    if (code) {
      setErrors((e) => ({ ...e, [name]: code }));
      return;
    }
    // A well-formed email: is it already registered?
    if (name === "email") {
      const typed = value;
      emailTaken(typed).then((taken) => {
        if (taken && currentEmail.current === typed) setErrors((e) => ({ ...e, email: "email_taken" }));
      });
    }
  }

  const submitLabel =
    phase.kind === "submitting"
      ? t.submitting
      : phase.kind === "uploading"
        ? t.uploading(phase.pct)
        : phase.kind === "redirecting"
          ? t.redirecting
          : selectedTicket && priceCents === 0
            ? t.submitFree
            : t.submit(selectedTicket && priceCents !== null ? formatPrice(priceCents, selectedTicket.currency, lang) : "").replace(/ · $/, "");

  return (
    <main id="main" className="flex-1 px-4 py-8 sm:px-6 sm:py-12">
      <div ref={formTop} className="mx-auto max-w-2xl scroll-mt-20 space-y-6">
        {/* wrap-reverse: with very large text the language switch moves above the title instead of squeezing it (items-end = top, in reverse) */}
        <div className="flex flex-wrap-reverse items-end justify-between gap-4">
          <div className="min-w-0 flex-1 basis-48 space-y-2">
            <Eyebrow>{t.kicker}</Eyebrow>
            <h1 className="font-display text-3xl font-extrabold wrap-break-word text-blue sm:text-4xl">{t.title}</h1>
            <p className="text-sm font-semibold text-ink-2">
              {EVENT_INFO.date[lang]} · {EVENT_INFO.place[lang]}
            </p>
          </div>
          <LanguageSwitch lang={lang} onChange={chooseLang} />
        </div>

        {!registrationOpen ? (
          <Card className="p-6 sm:p-8 space-y-3">
            <h2 className="font-display text-xl font-bold text-blue">{t.closedTitle}</h2>
            <p className="text-ink-2">
              {t.closedBody}{" "}
              <a className={linkClass} href={`mailto:${t.helpEmail}`}>
                {t.helpEmail}
              </a>
              .
            </p>
          </Card>
        ) : phase.kind === "already_registered" ? (
          <Card className="p-6 sm:p-8 space-y-3" role="status">
            <IconCheck className="h-7 w-7 text-success" />
            <h2 className="font-display text-xl font-bold text-blue">{t.alreadyRegistered.title}</h2>
            <p className="text-ink-2">{t.alreadyRegistered.body}</p>
          </Card>
        ) : (
          <>
            <p className="text-base text-ink-2">
              {t.intro}{" "}
              <a className={linkClass} href={`mailto:${t.helpEmail}`}>
                {t.helpEmail}
              </a>
              .
            </p>

            <form onSubmit={handleSubmit} noValidate className="space-y-6">
              {paymentCancelled && !banner && <Alert tone="info">{t.cancelled}</Alert>}
              {resumed && !paymentCancelled && !banner && (
                <Alert
                  tone="info"
                  title={t.resumed.title}
                  action={
                    <Button variant="ghost" size="sm" onClick={startOver}>
                      {t.resumed.startOver}
                    </Button>
                  }
                >
                  {t.resumed.body}
                </Alert>
              )}
              {banner && <Alert tone="error">{banner}</Alert>}
              {notice && <Alert tone="info">{notice}</Alert>}

              <StepProgress labels={t.steps} current={step} stepOf={t.stepOf} onJump={goToStep} />

              {/* Keyed by step so each step fades in. */}
              <div key={step} className="space-y-6 transition-opacity duration-150 starting:opacity-0">
                {step === 0 && <AboutYouStep {...stepProps} checkField={checkField} countryOptions={countryOptions} />}

                {step === 1 && (
                  <OrganizationStep {...stepProps} countryOptions={countryOptions} passportFile={passportFile} onPassportChange={onPassportChange} />
                )}

                {step === LAST_STEP && (
                  <>
                    <TicketStep
                      {...stepProps}
                      lang={lang}
                      tickets={tickets}
                      inBrowser={inBrowser}
                      appliedPromo={appliedPromo}
                      checkingPromo={checkingPromo}
                      applyPromo={() => applyPromo()}
                      removePromo={removePromo}
                      privacyPolicyUrl={privacyPolicyUrl}
                    />

                    <Review t={t} lang={lang} form={form} ticket={selectedTicket} promo={appliedPromo} priceCents={priceCents} onEdit={goToStep} />
                  </>
                )}
              </div>

              {/* Honeypot: hidden from people and screen readers; bots fill it in. */}
              <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
                <label>
                  Website
                  <input tabIndex={-1} autoComplete="off" value={form.website} onChange={(e) => update("website", e.target.value)} />
                </label>
              </div>

              {step === LAST_STEP && turnstileSiteKey && <div ref={turnstileBox} className="min-h-16" />}

              {step < LAST_STEP ? (
                <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center">
                  {step > 0 && (
                    <Button variant="outline" size="lg" onClick={() => goToStep(step - 1)}>
                      {t.back}
                    </Button>
                  )}
                  <Button type="submit" variant="primary" size="lg" className="sm:ml-auto sm:min-w-44" loading={checkingEmail}>
                    {t.next}
                  </Button>
                </div>
              ) : (
                <div className="space-y-3">
                  {/* Checkout and the API enforce the same agreement requirements. */}
                  {!agreementsComplete && (
                    <p id="agree-first" className="flex items-start justify-center gap-1.5 text-center text-sm font-medium text-ink-2">
                      <IconAlert className="mt-0.5 h-4 w-4 shrink-0 text-gold-ink" />
                      <span>
                        {t.agreeFirst}{" "}
                        <button
                          type="button"
                          className={linkClass}
                          onClick={() => {
                            const box = document.querySelector<HTMLInputElement>(`#field-${missingAgreement} input`);
                            box?.scrollIntoView({ behavior: "smooth", block: "center" });
                            box?.focus({ preventScroll: true });
                          }}
                        >
                          {t.agreeFirstLink}
                        </button>
                      </span>
                    </p>
                  )}
                  <Button
                    type="submit"
                    variant="primary"
                    size="lg"
                    className="w-full"
                    loading={busy}
                    disabled={!agreementsComplete}
                    aria-describedby={agreementsComplete ? undefined : "agree-first"}
                  >
                    {submitLabel}
                  </Button>
                  <Button variant="ghost" size="lg" className="w-full" onClick={() => goToStep(step - 1)} disabled={busy}>
                    {t.back}
                  </Button>
                  <p className="text-center text-sm text-ink-3">{t.securePayment}</p>
                </div>
              )}
            </form>
          </>
        )}
      </div>
    </main>
  );
}
