"use client";

import { useState } from "react";
import { Alert, Button, Card, describedBy, Field, inputClass } from "@/components/ui";
import { useAdmin } from "@/components/admin/AdminContext";
import { isEmail } from "@/lib/formats";
import { roleLabel } from "@/lib/role-style";
import { ATTENDEE_ROLES } from "@/lib/types";

// "Add walk-in": registers someone at the desk, without payment. Super admins only.

interface RegisterForm {
  fullName: string;
  email: string;
  role: string;
  organization: string;
  phone: string;
}

const EMPTY_FORM: RegisterForm = { fullName: "", email: "", role: "delegate", organization: "", phone: "" };

export default function WalkInForm({ onRegistered }: { onRegistered: () => void }) {
  const { apiCall } = useAdmin();
  const [form, setForm] = useState<RegisterForm>(EMPTY_FORM);
  const [formErrors, setFormErrors] = useState<Partial<Record<keyof RegisterForm, string>>>({});
  const [registering, setRegistering] = useState(false);
  const [registerError, setRegisterError] = useState("");
  const [registerDone, setRegisterDone] = useState("");

  function updateForm<K extends keyof RegisterForm>(key: K, value: RegisterForm[K]) {
    setForm((f) => ({ ...f, [key]: value }));
    setFormErrors((e) => ({ ...e, [key]: undefined }));
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    const errs: typeof formErrors = {};
    if (!form.fullName.trim()) errs.fullName = "Enter their full name.";
    if (!form.email.trim()) errs.email = "Enter their email address. Their QR code is sent there.";
    else if (!isEmail(form.email.trim())) errs.email = "This doesn't look like an email address.";
    setFormErrors(errs);
    if (Object.keys(errs).length) {
      document.getElementById(`walkin-${Object.keys(errs)[0]}`)?.focus();
      return;
    }
    setRegistering(true);
    setRegisterError("");
    setRegisterDone("");
    try {
      await apiCall("/api/admin/register", { method: "POST", body: JSON.stringify(form) });
      setRegisterDone(`${form.fullName.trim()} is registered. Their QR code was emailed to ${form.email.trim()}.`);
      setForm(EMPTY_FORM);
      onRegistered();
    } catch (err) {
      setRegisterError(err instanceof Error ? err.message : "Registration failed.");
    } finally {
      setRegistering(false);
    }
  }

  return (
    <Card id="walkin-panel" className="space-y-4 p-5 transition-opacity duration-200 starting:opacity-0 sm:p-6">
      <div className="space-y-1">
        <h2 className="font-display text-xl font-bold text-blue">Walk-in registration</h2>
        <p className="text-sm text-ink-3">
          For speakers, staff, guests or people registering at the desk. No payment is needed and their QR code is emailed straight away.
        </p>
      </div>
      {registerDone && <Alert tone="success">{registerDone}</Alert>}
      {registerError && <Alert tone="error">{registerError}</Alert>}
      <form onSubmit={handleRegister} noValidate className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Field id="walkin-fullName" label="Full name" required error={formErrors.fullName}>
          <input id="walkin-fullName" className={inputClass(!!formErrors.fullName)} value={form.fullName} onChange={(e) => updateForm("fullName", e.target.value)} aria-invalid={!!formErrors.fullName} aria-describedby={describedBy("walkin-fullName", { error: formErrors.fullName })} autoComplete="off" />
        </Field>
        <Field id="walkin-email" label="Email" required error={formErrors.email}>
          <input id="walkin-email" type="email" inputMode="email" className={inputClass(!!formErrors.email)} value={form.email} onChange={(e) => updateForm("email", e.target.value)} aria-invalid={!!formErrors.email} aria-describedby={describedBy("walkin-email", { error: formErrors.email })} autoComplete="off" />
        </Field>
        <Field id="walkin-role" label="Role">
          <select id="walkin-role" className={inputClass()} value={form.role} onChange={(e) => updateForm("role", e.target.value)}>
            {ATTENDEE_ROLES.map((role) => (
              <option key={role} value={role}>{roleLabel(role)}</option>
            ))}
          </select>
        </Field>
        <Field id="walkin-organization" label="Organisation" optionalLabel="optional">
          <input id="walkin-organization" className={inputClass()} value={form.organization} onChange={(e) => updateForm("organization", e.target.value)} autoComplete="off" />
        </Field>
        <Field id="walkin-phone" label="Phone" optionalLabel="optional">
          <input id="walkin-phone" type="tel" inputMode="tel" className={inputClass()} value={form.phone} onChange={(e) => updateForm("phone", e.target.value)} autoComplete="off" />
        </Field>
        <div className="flex items-end">
          <Button type="submit" variant="secondary" className="w-full" loading={registering}>
            {registering ? "Registering" : "Register and send QR code"}
          </Button>
        </div>
      </form>
    </Card>
  );
}
