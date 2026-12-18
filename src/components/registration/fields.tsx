import type { ReactNode } from "react";
import CountryCombobox from "@/components/CountryCombobox";
import { Card, cx, describedBy, Field, FieldError, inputClass } from "@/components/ui";

// The kinds of question the registration form asks.

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card className="space-y-5 p-5 sm:p-6">
      <h2 className="font-display text-xl font-bold text-blue">{title}</h2>
      {children}
    </Card>
  );
}

export function TextField({
  name,
  label,
  value,
  onChange,
  onBlur,
  error,
  hint,
  optionalLabel,
  type = "text",
  autoComplete,
  inputMode,
}: {
  name: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  onBlur?: () => void;
  error?: string;
  hint?: string;
  optionalLabel?: string;
  type?: string;
  autoComplete?: string;
  inputMode?: "email" | "tel" | "text";
}) {
  const id = `field-${name}`;
  return (
    <Field id={id} label={label} optionalLabel={optionalLabel} required={!optionalLabel} hint={hint} error={error}>
      <input
        id={id}
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur}
        autoComplete={autoComplete}
        inputMode={inputMode}
        className={inputClass(!!error)}
        aria-invalid={!!error}
        aria-describedby={describedBy(id, { hint, error })}
        required={!optionalLabel}
      />
    </Field>
  );
}

export function CountryField({
  name,
  label,
  value,
  onChange,
  options,
  placeholder,
  noMatch,
  error,
  hint,
  autoComplete,
}: {
  name: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { code: string; name: string }[];
  placeholder: string;
  noMatch: (query: string) => string;
  error?: string;
  hint?: string;
  autoComplete?: string;
}) {
  const id = `field-${name}`;
  return (
    <Field id={id} label={label} required hint={hint} error={error}>
      <CountryCombobox
        id={id}
        value={value}
        onChange={onChange}
        options={options}
        placeholder={placeholder}
        noMatch={noMatch}
        invalid={!!error}
        describedBy={describedBy(id, { hint, error })}
        autoComplete={autoComplete === "country" ? "country-name" : undefined}
      />
    </Field>
  );
}

export function RadioGroup({
  name,
  label,
  value,
  onChange,
  options,
  error,
  hint,
  inline,
  columns,
}: {
  name: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  error?: string;
  hint?: string;
  inline?: boolean;
  columns?: boolean;
}) {
  return (
    <fieldset id={`field-${name}`} className="space-y-2" aria-describedby={describedBy(`field-${name}`, { hint, error })}>
      <legend className="mb-1.5 text-sm font-semibold text-ink">
        {label}
        <span className="ml-0.5 text-gold-ink" aria-hidden="true">
          *
        </span>
      </legend>
      {hint && (
        <p id={`field-${name}-hint`} className="-mt-1 text-sm text-ink-3">
          {hint}
        </p>
      )}
      <div className={inline ? "flex flex-wrap gap-2" : columns ? "grid gap-2 sm:grid-cols-2" : "grid gap-2"}>
        {options.map((o) => {
          const checked = value === o.value;
          return (
            <label
              key={o.value}
              className={cx(
                "flex min-h-12 cursor-pointer items-center gap-3 rounded-md border bg-surface px-4 py-2.5 text-base transition-colors duration-150 has-[:focus-visible]:border-blue has-[:focus-visible]:ring-1 has-[:focus-visible]:ring-blue",
                checked ? "border-ink text-ink ring-1 ring-ink" : error ? "border-danger text-ink-2" : "border-line-strong text-ink-2 hover:border-ink-3 hover:bg-canvas",
                inline && "min-w-28"
              )}
            >
              <input
                type="radio"
                required
                name={name}
                value={o.value}
                checked={checked}
                onChange={() => onChange(o.value)}
                className="h-5 w-5 shrink-0 focus-visible:outline-none"
              />
              {o.label}
            </label>
          );
        })}
      </div>
      {error && <FieldError id={`field-${name}-error`}>{error}</FieldError>}
    </fieldset>
  );
}

function Checkbox({
  checked,
  onChange,
  children,
  invalid,
  describedBy,
  required,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  children: ReactNode;
  invalid?: boolean;
  describedBy?: string;
  /** Shows the gold * like other required fields. */
  required?: boolean;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3 py-1 text-base leading-snug text-ink-2">
      <input
        type="checkbox"
        required={required}
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className={cx("mt-0.5 h-5 w-5 shrink-0", invalid && "outline-2 outline-offset-1 outline-danger")}
        aria-invalid={invalid || undefined}
        aria-describedby={invalid ? describedBy : undefined}
        aria-required={required || undefined}
      />
      <span>
        {children}
        {required && (
          <span className="ml-0.5 text-gold-ink" aria-hidden="true">
            *
          </span>
        )}
      </span>
    </label>
  );
}

/** A box that must be ticked, with its message when it isn't. */
export function Agreement({
  name,
  checked,
  onChange,
  error,
  children,
}: {
  name: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  error?: string;
  children: ReactNode;
}) {
  const id = `field-${name}`;
  return (
    <div id={id} className="space-y-1.5">
      <Checkbox required checked={checked} onChange={onChange} invalid={!!error} describedBy={`${id}-error`}>
        {children}
      </Checkbox>
      {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
    </div>
  );
}
