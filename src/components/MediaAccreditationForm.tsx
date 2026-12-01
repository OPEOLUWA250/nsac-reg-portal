"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  Alert,
  Button,
  Card,
  describedBy,
  Eyebrow,
  Field,
  inputClass,
  LanguageSwitch,
  linkClass,
} from "@/components/ui";
import Link from "next/link";
import CountryCombobox from "@/components/CountryCombobox";
import { setSiteLanguage, useSiteLanguage, type SiteLanguage } from "@/lib/site-language";
import { MEDIA_ACCREDITATION_COPY } from "@/lib/media-accreditation-copy";
import { MEDIA_DOCUMENT_MAX_BYTES, MEDIA_DOCUMENT_MIME_TYPES } from "@/lib/media-accreditation";
import { EVENT_INFO } from "@/lib/event-info";
import { shrinkPhoto } from "@/lib/shrink-photo";
import { COUNTRY_CODES } from "@/lib/countries";

declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, opts: Record<string, unknown>) => string;
      reset: (id?: string) => void;
      remove: (id?: string) => void;
    };
  }
}

interface Props {
  turnstileSiteKey?: string;
}

type Answer = "" | "yes" | "no";
type FieldErrors = Record<string, string>;

const ERROR_TEXT: Record<string, keyof (typeof MEDIA_ACCREDITATION_COPY)["en"]> = {
  required: "required",
  invalid_email: "invalidEmail",
  invalid_url: "invalidUrl",
  invalid_choice: "invalidChoice",
  invalid_country: "invalidCountry",
  too_long: "tooLong",
  invalid_file: "invalidFile",
  file_too_large: "fileSize",
};

function bytesLabel(bytes: number, lang: SiteLanguage): string {
  return new Intl.NumberFormat(lang === "fr" ? "fr-FR" : "en-GB", { maximumFractionDigits: 1 }).format(bytes / 1024 / 1024) + " MB";
}

export default function MediaAccreditationForm({ turnstileSiteKey }: Props) {
  const lang = useSiteLanguage();
  const t = MEDIA_ACCREDITATION_COPY[lang];
  const formRef = useRef<HTMLFormElement>(null);
  const turnstileEl = useRef<HTMLDivElement>(null);
  const turnstileWidget = useRef<string | undefined>(undefined);
  const turnstileToken = useRef("");
  const [attendedBefore, setAttendedBefore] = useState<Answer>("");
  const [coveredSpaceIndustry, setCoveredSpaceIndustry] = useState<Answer>("");
  const [country, setCountry] = useState("");
  const [residenceCountry, setResidenceCountry] = useState("");
  const [nationality, setNationality] = useState("");
  const [countryOptions, setCountryOptions] = useState<{ code: string; name: string }[]>([]);
  const [pressCard, setPressCard] = useState<File | null>(null);
  const [passport, setPassport] = useState<File | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const names = new Intl.DisplayNames([lang], { type: "region" });
    const options = COUNTRY_CODES.map((code) => ({ code, name: names.of(code) ?? code }));
    options.sort((a, b) => a.name.localeCompare(b.name, lang));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- derived from the browser's localized country names
    setCountryOptions(options);
  }, [lang]);

  useEffect(() => {
    if (!Object.keys(fieldErrors).length) return;
    requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
  }, [fieldErrors]);

  useEffect(() => {
    if (!turnstileSiteKey || !turnstileEl.current) return;
    const el = turnstileEl.current;
    let cancelled = false;
    const render = () => {
      if (!window.turnstile || cancelled || turnstileWidget.current !== undefined) return;
      turnstileWidget.current = window.turnstile.render(el, {
        sitekey: turnstileSiteKey,
        callback: (token: string) => (turnstileToken.current = token),
        "expired-callback": () => (turnstileToken.current = ""),
        "error-callback": () => (turnstileToken.current = ""),
      });
    };
    if (window.turnstile) {
      render();
    } else {
      const script = document.createElement("script");
      script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      script.async = true;
      script.defer = true;
      script.addEventListener("load", render);
      document.head.appendChild(script);
    }
    return () => {
      cancelled = true;
      if (turnstileWidget.current !== undefined) window.turnstile?.remove(turnstileWidget.current);
      turnstileWidget.current = undefined;
      turnstileToken.current = "";
    };
  }, [turnstileSiteKey]);

  function chooseLanguage(next: SiteLanguage) {
    setSiteLanguage(next, { remember: true });
  }

  // Photos are shrunk as soon as they're chosen, so the 2 MB limit applies to
  // what we store, not to the phone's original photo.
  const filePick = useRef({ pressCard: 0, passport: 0 });
  async function chooseFile(name: "pressCard" | "passport", chosen: File | null) {
    const pick = ++filePick.current[name];
    const setFile = name === "pressCard" ? setPressCard : setPassport;
    const file = chosen ? await shrinkPhoto(chosen) : null;
    if (pick !== filePick.current[name]) return; // another file was chosen meanwhile
    setFile(file);
    setFieldErrors((current) => ({ ...current, [name]: file && file.size > MEDIA_DOCUMENT_MAX_BYTES ? "file_too_large" : "" }));
  }

  /** The file to send: the shrunk one, prepared again if the visitor was quicker than the shrinking. */
  async function fileToSend(form: HTMLFormElement, name: "pressCard" | "passport"): Promise<File | null> {
    const input = form.elements.namedItem(name);
    const chosen = input instanceof HTMLInputElement ? input.files?.[0] ?? null : null;
    return chosen ? shrinkPhoto(chosen) : null;
  }

  function messageFor(code: string | undefined) {
    const key = code ? ERROR_TEXT[code] : undefined;
    return key ? t[key] as string : undefined;
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setFieldErrors({});
    if (turnstileSiteKey && !turnstileToken.current) {
      setError(t.turnstileError);
      return;
    }
    const form = event.currentTarget;
    setSubmitting(true);
    try {
      const [pressCardFile, passportFile] = await Promise.all([fileToSend(form, "pressCard"), fileToSend(form, "passport")]);
      if (pressCardFile && pressCardFile.size > MEDIA_DOCUMENT_MAX_BYTES) {
        setFieldErrors({ pressCard: "file_too_large" });
        return;
      }
      if (passportFile && passportFile.size > MEDIA_DOCUMENT_MAX_BYTES) {
        setFieldErrors({ passport: "file_too_large" });
        return;
      }

      const body = new FormData(form);
      body.set("country", country);
      body.set("residenceCountry", residenceCountry);
      body.set("nationality", nationality);
      if (pressCardFile) body.set("pressCard", pressCardFile);
      if (passportFile) body.set("passport", passportFile);
      body.set("turnstileToken", turnstileToken.current);
      const response = await fetch("/api/media-accreditation", { method: "POST", body });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (result.fields && typeof result.fields === "object") {
          setFieldErrors(result.fields as FieldErrors);
        }
        if (result.error === "duplicate_email") setError(t.duplicate);
        else if (result.error === "spam_check_failed") setError(t.turnstileError);
        else setError(t.genericError);
        if (turnstileWidget.current !== undefined) window.turnstile?.reset(turnstileWidget.current);
        turnstileToken.current = "";
        return;
      }

      setSubmitted(true);
      // A Turnstile token works once: get a fresh one for any further application.
      if (turnstileWidget.current !== undefined) window.turnstile?.reset(turnstileWidget.current);
      turnstileToken.current = "";
      formRef.current?.reset();
      setPressCard(null);
      setPassport(null);
      setCountry("");
      setResidenceCountry("");
      setNationality("");
      setAttendedBefore("");
      setCoveredSpaceIndustry("");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      setError(t.genericError);
    } finally {
      setSubmitting(false);
    }
  }

  const intro = t.introduction
    .replace("{event}", EVENT_INFO.name[lang])
    .replace("{date}", EVENT_INFO.dateInSentence[lang])
    .replace(
      "{place}",
      lang === "fr" ? EVENT_INFO.place.fr.replace(", Sénégal", ", au Sénégal") : EVENT_INFO.place.en
    );
  const aria = (id: string, key: string, hint = false) => ({
    "aria-invalid": Boolean(fieldErrors[key]),
    "aria-describedby": describedBy(id, { hint, error: fieldErrors[key] }),
  });
  const fileTypes = MEDIA_DOCUMENT_MIME_TYPES.join(",");

  return (
    <main id="main" className="w-full px-4 py-8 sm:px-6 sm:py-12">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 space-y-2">
            <Eyebrow>{lang === "fr" ? "Presse" : "Press"}</Eyebrow>
            <h1 className="font-display text-3xl font-extrabold text-blue sm:text-4xl">{t.title}</h1>
          </div>
          <LanguageSwitch lang={lang} onChange={chooseLanguage} />
        </div>

        <Card className="space-y-4 p-5 sm:p-6">
          <p className="text-base leading-relaxed text-ink">{intro}</p>
          <p className="text-base leading-relaxed text-ink">{t.invitation}</p>
          <p className="border-t border-line pt-4 text-sm font-semibold text-ink-2">{t.freeNote}</p>
        </Card>

        {submitted && (
          <Alert tone="success" title={t.successTitle}>
            {t.successMessage}
          </Alert>
        )}
        {error && (
          <Alert tone="error" title={t.errorTitle}>
            {error}
          </Alert>
        )}

        <form ref={formRef} onSubmit={submit} className="space-y-6">
          <Card className="space-y-5 p-5 sm:p-6">
            <h2 className="font-display text-xl font-bold text-blue">{t.personalDetails}</h2>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field id="name" label={t.name} required error={messageFor(fieldErrors.name)}>
                <input id="name" name="name" autoComplete="name" required maxLength={120} className={inputClass(Boolean(fieldErrors.name))} {...aria("name", "name")} />
              </Field>
              <Field id="email" label={t.email} required error={messageFor(fieldErrors.email)}>
                <input id="email" name="email" type="email" autoComplete="email" required maxLength={254} className={inputClass(Boolean(fieldErrors.email))} {...aria("email", "email")} />
              </Field>
              <Field id="jobTitle" label={t.jobTitle} required error={messageFor(fieldErrors.jobTitle)}>
                <input id="jobTitle" name="jobTitle" autoComplete="organization-title" required maxLength={120} className={inputClass(Boolean(fieldErrors.jobTitle))} {...aria("jobTitle", "jobTitle")} />
              </Field>
              <Field id="organization" label={t.organization} required error={messageFor(fieldErrors.organization)}>
                <input id="organization" name="organization" autoComplete="organization" required maxLength={160} className={inputClass(Boolean(fieldErrors.organization))} {...aria("organization", "organization")} />
              </Field>
              <Field id="organizationWebsite" label={t.organizationWebsite} required error={messageFor(fieldErrors.organizationWebsite)}>
                <input id="organizationWebsite" name="organizationWebsite" type="text" inputMode="url" autoComplete="url" placeholder="example.com" required maxLength={2048} className={inputClass(Boolean(fieldErrors.organizationWebsite))} {...aria("organizationWebsite", "organizationWebsite")} />
              </Field>
              <Field id="professionalAddress" label={t.professionalAddress} required error={messageFor(fieldErrors.professionalAddress)}>
                <input id="professionalAddress" name="professionalAddress" autoComplete="street-address" required maxLength={300} className={inputClass(Boolean(fieldErrors.professionalAddress))} {...aria("professionalAddress", "professionalAddress")} />
              </Field>
              <Field id="city" label={t.city} required error={messageFor(fieldErrors.city)}>
                <input id="city" name="city" autoComplete="address-level2" required maxLength={100} className={inputClass(Boolean(fieldErrors.city))} {...aria("city", "city")} />
              </Field>
              <Field id="country" label={t.country} required error={messageFor(fieldErrors.country)}>
                <CountryCombobox
                  id="country"
                  value={country}
                  onChange={setCountry}
                  options={countryOptions}
                  placeholder={t.countryPlaceholder}
                  noMatch={(query) => t.noCountry.replace("{query}", query)}
                  required
                  invalid={Boolean(fieldErrors.country)}
                  describedBy={describedBy("country", { error: messageFor(fieldErrors.country) })}
                  autoComplete="country-name"
                />
              </Field>
            </div>
          </Card>

          <Card className="space-y-5 p-5 sm:p-6">
            <h2 className="font-display text-xl font-bold text-blue">{t.supportingDocuments}</h2>
            <Field id="pressCard" label={t.pressCard} required hint={t.pressCardHint} error={messageFor(fieldErrors.pressCard)}>
              <input
                id="pressCard"
                name="pressCard"
                type="file"
                accept={fileTypes}
                required
                onChange={(event) => void chooseFile("pressCard", event.currentTarget.files?.[0] ?? null)}
                className="block min-h-12 w-full rounded-md border border-line-strong bg-surface text-base text-ink focus-visible:outline-2 focus-visible:outline-blue focus-visible:outline-offset-2 file:mr-4 file:min-h-12 file:border-0 file:border-r file:border-line-strong file:bg-subtle file:px-4 file:font-semibold file:text-blue"
                {...aria("pressCard", "pressCard", true)}
              />
              {pressCard && <p className="text-sm text-ink-3">{pressCard.name} · {bytesLabel(pressCard.size, lang)}</p>}
            </Field>
            <Field id="residenceCountry" label={t.residenceCountry} required error={messageFor(fieldErrors.residenceCountry)}>
              <CountryCombobox
                id="residenceCountry"
                value={residenceCountry}
                onChange={setResidenceCountry}
                options={countryOptions}
                placeholder={t.countryPlaceholder}
                noMatch={(query) => t.noCountry.replace("{query}", query)}
                required
                invalid={Boolean(fieldErrors.residenceCountry)}
                describedBy={describedBy("residenceCountry", { error: messageFor(fieldErrors.residenceCountry) })}
                autoComplete="country-name"
              />
            </Field>
            <Field id="nationality" label={t.nationality} required error={messageFor(fieldErrors.nationality)}>
              <CountryCombobox
                id="nationality"
                value={nationality}
                onChange={setNationality}
                options={countryOptions}
                placeholder={t.countryPlaceholder}
                noMatch={(query) => t.noCountry.replace("{query}", query)}
                required
                invalid={Boolean(fieldErrors.nationality)}
                describedBy={describedBy("nationality", { error: messageFor(fieldErrors.nationality) })}
              />
            </Field>
            <Field id="passportNumber" label={t.passportNumber} required error={messageFor(fieldErrors.passportNumber)}>
              <input id="passportNumber" name="passportNumber" autoComplete="off" required maxLength={80} className={inputClass(Boolean(fieldErrors.passportNumber))} {...aria("passportNumber", "passportNumber")} />
            </Field>
            <Field id="passport" label={t.passport} required hint={t.passportHint} error={messageFor(fieldErrors.passport)}>
              <input
                id="passport"
                name="passport"
                type="file"
                accept={fileTypes}
                required
                onChange={(event) => void chooseFile("passport", event.currentTarget.files?.[0] ?? null)}
                className="block min-h-12 w-full rounded-md border border-line-strong bg-surface text-base text-ink focus-visible:outline-2 focus-visible:outline-blue focus-visible:outline-offset-2 file:mr-4 file:min-h-12 file:border-0 file:border-r file:border-line-strong file:bg-subtle file:px-4 file:font-semibold file:text-blue"
                {...aria("passport", "passport", true)}
              />
              {passport && <p className="text-sm text-ink-3">{passport.name} · {bytesLabel(passport.size, lang)}</p>}
            </Field>
          </Card>

          <Card className="space-y-5 p-5 sm:p-6">
            <h2 className="font-display text-xl font-bold text-blue">{t.journalismExperience}</h2>
            <Field id="attendedBefore" label={t.attendedBefore} required error={messageFor(fieldErrors.attendedBefore)}>
              <select id="attendedBefore" name="attendedBefore" required value={attendedBefore} onChange={(event) => setAttendedBefore(event.target.value as Answer)} className={inputClass(Boolean(fieldErrors.attendedBefore))} {...aria("attendedBefore", "attendedBefore")}>
                <option value="">{t.chooseAnswer}</option>
                <option value="yes">{t.yes}</option>
                <option value="no">{t.no}</option>
              </select>
            </Field>
            {attendedBefore === "yes" && (
              <Field id="attendanceYear" label={t.attendanceYear} required error={messageFor(fieldErrors.attendanceYear)}>
                <input id="attendanceYear" name="attendanceYear" required maxLength={80} className={inputClass(Boolean(fieldErrors.attendanceYear))} {...aria("attendanceYear", "attendanceYear")} />
              </Field>
            )}
            <Field id="coveredSpaceIndustry" label={t.coveredIndustry} required error={messageFor(fieldErrors.coveredSpaceIndustry)}>
              <select id="coveredSpaceIndustry" name="coveredSpaceIndustry" required value={coveredSpaceIndustry} onChange={(event) => setCoveredSpaceIndustry(event.target.value as Answer)} className={inputClass(Boolean(fieldErrors.coveredSpaceIndustry))} {...aria("coveredSpaceIndustry", "coveredSpaceIndustry")}>
                <option value="">{t.chooseAnswer}</option>
                <option value="yes">{t.yes}</option>
                <option value="no">{t.no}</option>
              </select>
            </Field>
            {coveredSpaceIndustry === "yes" && (
              <Field id="publishedWorkLinks" label={t.publishedWorkLinks} required hint={t.publishedWorkLinksHint} error={messageFor(fieldErrors.publishedWorkLinks)}>
                <textarea id="publishedWorkLinks" name="publishedWorkLinks" required rows={4} maxLength={4000} className={inputClass(Boolean(fieldErrors.publishedWorkLinks), "min-h-28")} {...aria("publishedWorkLinks", "publishedWorkLinks", true)} />
              </Field>
            )}
            <Field id="plansToInterview" label={t.interviewPlans} required error={messageFor(fieldErrors.plansToInterview)}>
              <select id="plansToInterview" name="plansToInterview" required defaultValue="" className={inputClass(Boolean(fieldErrors.plansToInterview))} {...aria("plansToInterview", "plansToInterview")}>
                <option value="">{t.chooseAnswer}</option>
                <option value="yes">{t.yes}</option>
                <option value="no">{t.no}</option>
              </select>
            </Field>
          </Card>

          <div className="space-y-4">
            <div aria-hidden="true" className="absolute -left-[10000px] top-auto h-px w-px overflow-hidden">
              <label htmlFor="website">{t.honeypot}</label>
              <input id="website" name="website" type="text" tabIndex={-1} autoComplete="off" />
            </div>
            {turnstileSiteKey && <div ref={turnstileEl} className="min-h-16" />}
            <p className="text-sm text-ink-3">
              <Link href={`/privacy?lang=${lang}`} className={linkClass}>{t.privacyNotice}</Link>
            </p>
            <Button type="submit" variant="primary" size="lg" loading={submitting} className="w-full">
              {submitting ? t.submitting : t.submit}
            </Button>
          </div>
        </form>
      </div>
    </main>
  );
}
