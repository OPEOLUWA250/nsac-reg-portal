import { Button, buttonClass, describedBy, Field, inputClass } from "@/components/ui";
import { CountryField, RadioGroup, Section, TextField } from "@/components/registration/fields";
import type { StepProps } from "@/components/registration/form-state";
import { JOB_FUNCTIONS, PASSPORT_MIME_TYPES, PROFESSIONAL_CATEGORIES } from "@/lib/registration-fields";

/** Step 2: their organisation, passport and travel. */
export default function OrganizationStep({
  t,
  form,
  update,
  err,
  countryOptions,
  passportFile,
  onPassportChange,
}: StepProps & {
  countryOptions: { code: string; name: string }[];
  passportFile: File | null;
  onPassportChange: (chosen: File | null) => Promise<void>;
}) {
  return (
    <>
      <Section title={t.sections.organization}>
        <TextField name="organization" label={t.fields.organization} value={form.organization} onChange={(v) => update("organization", v)} error={err("organization")} autoComplete="organization" />
        <CountryField name="organizationCountry" label={t.fields.organizationCountry} value={form.organizationCountry} onChange={(v) => update("organizationCountry", v)} options={countryOptions} placeholder={t.selectPlaceholder} noMatch={t.noCountry} error={err("organizationCountry")} />
        <RadioGroup
          name="professionalCategory"
          label={t.fields.professionalCategory}
          value={form.professionalCategory}
          onChange={(v) => update("professionalCategory", v)}
          options={PROFESSIONAL_CATEGORIES.map((c) => ({ value: c, label: t.professionalCategories[c] }))}
          error={err("professionalCategory")}
          columns
        />
        <RadioGroup
          name="jobFunction"
          label={t.fields.jobFunction}
          value={form.jobFunction}
          onChange={(v) => update("jobFunction", v)}
          options={JOB_FUNCTIONS.map((c) => ({ value: c, label: t.jobFunctions[c] }))}
          error={err("jobFunction")}
        />
      </Section>

      <Section title={t.sections.travel}>
        <RadioGroup
          name="invitationLetter"
          label={t.fields.invitationLetter}
          value={form.invitationLetter}
          onChange={(v) => update("invitationLetter", v)}
          options={[
            { value: "yes", label: t.yes },
            { value: "no", label: t.no },
          ]}
          error={err("invitationLetter")}
          inline
        />
        <Field id="field-passport" as="div" label={t.fields.passport} required hint={t.fields.passportHint} error={err("passport")}>
          <div className="flex flex-wrap items-center gap-3">
            <label className={buttonClass("outline", "md", "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-blue")}>
              {t.fields.passportChoose}
              <input
                id="field-passport"
                type="file"
                accept={PASSPORT_MIME_TYPES.join(",")}
                className="sr-only"
                onChange={(e) => void onPassportChange(e.target.files?.[0] ?? null)}
                aria-describedby={describedBy("field-passport", { hint: true, error: err("passport") })}
              />
            </label>
            {passportFile && (
              <span className="flex min-w-0 items-center gap-2 text-sm text-ink-2">
                <span className="max-w-56 truncate">{passportFile.name}</span>
                <span className="text-ink-3">({(passportFile.size / 1_048_576).toFixed(1)} MB)</span>
                <Button variant="ghost" size="sm" onClick={() => void onPassportChange(null)}>
                  {t.fields.passportRemove}
                </Button>
              </span>
            )}
          </div>
        </Field>
        <Field id="field-foodAllergies" label={t.fields.foodAllergies} required hint={t.fields.foodAllergiesHint} error={err("foodAllergies")}>
          <textarea
            id="field-foodAllergies"
            rows={2}
            maxLength={500}
            className={inputClass(!!err("foodAllergies"))}
            value={form.foodAllergies}
            onChange={(e) => update("foodAllergies", e.target.value)}
            aria-invalid={!!err("foodAllergies")}
            aria-describedby={describedBy("field-foodAllergies", { hint: true, error: err("foodAllergies") })}
          />
        </Field>
      </Section>
    </>
  );
}
