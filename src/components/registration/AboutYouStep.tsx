import { CountryField, RadioGroup, Section, TextField } from "@/components/registration/fields";
import type { StepProps } from "@/components/registration/form-state";
import type { FieldName } from "@/lib/registration-fields";
import { REGISTRATION_CATEGORIES } from "@/lib/types";

/** Step 1: who is coming. */
export default function AboutYouStep({
  t,
  form,
  update,
  err,
  checkField,
  countryOptions,
}: StepProps & {
  /** Checks a field as soon as the visitor leaves it. */
  checkField: (name: FieldName) => void;
  countryOptions: { code: string; name: string }[];
}) {
  return (
    <Section title={t.sections.you}>
      <RadioGroup
        name="category"
        label={t.fields.category}
        hint={t.fields.categoryHint}
        value={form.category}
        onChange={(v) => update("category", v)}
        options={REGISTRATION_CATEGORIES.map((c) => ({ value: c, label: t.categories[c] }))}
        error={err("category")}
        columns
      />
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField name="firstName" label={t.fields.firstName} value={form.firstName} onChange={(v) => update("firstName", v)} error={err("firstName")} autoComplete="given-name" />
        <TextField name="lastName" label={t.fields.lastName} value={form.lastName} onChange={(v) => update("lastName", v)} error={err("lastName")} autoComplete="family-name" />
      </div>
      <TextField name="email" type="email" label={t.fields.email} hint={t.fields.emailHint} value={form.email} onChange={(v) => update("email", v)} onBlur={() => checkField("email")} error={err("email")} autoComplete="email" inputMode="email" />
      <TextField name="jobTitle" label={t.fields.jobTitle} value={form.jobTitle} onChange={(v) => update("jobTitle", v)} error={err("jobTitle")} autoComplete="organization-title" />
      <TextField name="phone" type="tel" label={t.fields.phone} hint={t.fields.phoneHint} value={form.phone} onChange={(v) => update("phone", v)} onBlur={() => checkField("phone")} error={err("phone")} autoComplete="tel" inputMode="tel" />
      <div className="grid gap-5 sm:grid-cols-2">
        <CountryField name="nationality" label={t.fields.nationality} value={form.nationality} onChange={(v) => update("nationality", v)} options={countryOptions} placeholder={t.selectPlaceholder} noMatch={t.noCountry} error={err("nationality")} />
        <CountryField name="residenceCountry" label={t.fields.residenceCountry} hint={t.fields.residenceHint} value={form.residenceCountry} onChange={(v) => update("residenceCountry", v)} options={countryOptions} placeholder={t.selectPlaceholder} noMatch={t.noCountry} error={err("residenceCountry")} autoComplete="country" />
      </div>
    </Section>
  );
}
