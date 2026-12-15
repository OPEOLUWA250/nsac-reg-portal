"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useAdmin } from "@/components/admin/AdminContext";
import {
  AdminPage,
  Alert,
  Button,
  ButtonAnchor,
  Card,
  EmptyState,
  Field,
  inputClass,
  LoadingLabel,
  PageHeader,
  Skeleton,
} from "@/components/ui";
import { IconDownload, IconRefresh, IconSearch } from "@/components/icons";
import { usePopup } from "@/components/Popup";

type ReviewStatus = "pending" | "reviewing" | "approved" | "rejected";

interface Application {
  id: string;
  email: string;
  name: string;
  job_title: string;
  organization: string;
  organization_website: string;
  professional_address: string;
  city: string;
  country: string;
  residence_country: string;
  nationality: string;
  /** Super admins only. */
  passport_number?: string;
  attended_before: boolean;
  attendance_year: string | null;
  covered_space_industry: boolean;
  published_work_links: string | null;
  plans_to_interview: boolean;
  status: ReviewStatus;
  created_at: string;
  updated_at: string;
}

const STATUS_LABEL: Record<ReviewStatus, string> = {
  pending: "Pending review",
  reviewing: "In review",
  approved: "Approved",
  rejected: "Rejected",
};

function yesNo(value: boolean) {
  return value ? "Yes" : "No";
}

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-semibold uppercase tracking-wider text-ink-3">{label}</dt>
      <dd className="mt-1 break-words text-sm text-ink">{children || "Not provided"}</dd>
    </div>
  );
}

export default function MediaAccreditationPanel() {
  const { apiCall, me } = useAdmin();
  // Other admins see the applications, without the documents, and can't review them.
  const isSuper = me?.role === "super_admin";
  const { notify, popup } = usePopup();
  const [applications, setApplications] = useState<Application[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [query, setQuery] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      const json = await apiCall("/api/admin/media-accreditation");
      setApplications(json.applications as Application[]);
      setLoadError("");
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Couldn't load media accreditation applications.");
    } finally {
      setRefreshing(false);
    }
  }, [apiCall]);

  useEffect(() => {
    const timer = setTimeout(() => void load(), 0);
    return () => clearTimeout(timer);
  }, [load]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!applications || !q) return applications ?? [];
    return applications.filter((app) =>
      [app.name, app.email, app.organization, app.city, app.country]
        .some((value) => value.toLowerCase().includes(q))
    );
  }, [applications, query]);

  async function changeStatus(application: Application, status: ReviewStatus) {
    setBusyId(application.id);
    try {
      const json = await apiCall("/api/admin/media-accreditation", {
        method: "PATCH",
        body: JSON.stringify({ id: application.id, status }),
      });
      const updated = json.application as { id: string; status: ReviewStatus; updated_at: string };
      setApplications((list) => (list ?? []).map((item) =>
        item.id === updated.id ? { ...item, status: updated.status, updated_at: updated.updated_at } : item
      ));
    } catch (err) {
      void notify({
        title: "Couldn't update the application",
        body: err instanceof Error ? err.message : "Try again in a moment.",
        tone: "danger",
      });
    } finally {
      setBusyId(null);
    }
  }

  const date = (value: string) =>
    new Date(value).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

  return (
    <AdminPage>
      {popup}
      <PageHeader
        eyebrow="Applications"
        title="Media accreditation"
        description={isSuper ? "Review press applications and their supporting documents." : "Press applications and where each one stands. Super admins review them."}
        actions={
          <div className="flex items-center gap-2">
            {isSuper && (
              <ButtonAnchor href="/api/admin/media-accreditation/export" variant="primary">
                <IconDownload /> Download Excel
              </ButtonAnchor>
            )}
            <Button variant="outline" onClick={() => void load()} disabled={refreshing} aria-label="Refresh applications" title="Refresh" className="px-3">
              <IconRefresh className={refreshing ? "h-4 w-4 animate-spin" : "h-4 w-4"} />
            </Button>
          </div>
        }
      />

      <Field id="media-search" label="Search applications">
        <div className="relative">
          <IconSearch className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" />
          <input
            id="media-search"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Name, email or organisation"
            className={inputClass(false, "pl-10")}
          />
        </div>
      </Field>

      {loadError && (
        <Alert tone="error" title="Couldn't load applications">
          {loadError}{" "}
          <button type="button" className="font-semibold underline" onClick={() => void load()}>Try again</button>
        </Alert>
      )}
      {!applications && !loadError && (
        <div className="space-y-3" aria-label="Loading media applications">
          <LoadingLabel>Loading media accreditation applications</LoadingLabel>
          <Skeleton className="h-36 rounded-lg" />
          <Skeleton className="h-36 rounded-lg" />
        </div>
      )}
      {applications && !applications.length && (
        <EmptyState title="No applications yet" body="New media accreditation applications will appear here." />
      )}
      {applications && applications.length > 0 && !visible.length && (
        <EmptyState title="No matching applications" body="Try a different name, email or organisation." />
      )}
      {visible.length > 0 && (
        <div className="space-y-4">
          <p className="text-sm text-ink-3" aria-live="polite">
            {visible.length} {visible.length === 1 ? "application" : "applications"}
            {applications && visible.length !== applications.length ? ` of ${applications.length}` : ""}
          </p>
          {visible.map((app) => (
            <Card key={app.id} className="space-y-5 p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-4">
                <div className="min-w-0 space-y-1">
                  <h2 className="font-display text-xl font-bold text-blue">{app.name}</h2>
                  <p className="text-sm text-ink-2">{app.job_title} at {app.organization}</p>
                  <a className="text-sm font-semibold text-blue underline underline-offset-2" href={`mailto:${app.email}`}>{app.email}</a>
                  <p className="text-xs text-ink-3">Submitted {date(app.created_at)}</p>
                </div>
                {!isSuper && (
                  <dl>
                    <Detail label="Review status">
                      <span className="font-semibold">{STATUS_LABEL[app.status]}</span>
                    </Detail>
                  </dl>
                )}
                {isSuper && (
                  <Field id={`status-${app.id}`} label="Review status">
                    <select
                      id={`status-${app.id}`}
                      value={app.status}
                      disabled={busyId === app.id}
                      onChange={(event) => void changeStatus(app, event.target.value as ReviewStatus)}
                      className={inputClass(false, "min-w-48")}
                      aria-label={`Review status for ${app.name}`}
                    >
                      {Object.entries(STATUS_LABEL).map(([value, label]) => (
                        <option key={value} value={value}>{label}</option>
                      ))}
                    </select>
                  </Field>
                )}
              </div>

              <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
                <Detail label="Organisation website">
                  <a href={app.organization_website} target="_blank" rel="noreferrer" className="break-all font-semibold text-blue underline underline-offset-2">{app.organization_website}</a>
                </Detail>
                <Detail label="Professional address">{app.professional_address}</Detail>
                <Detail label="City and country">{[app.city, app.country].join(", ")}</Detail>
                <Detail label="Country of residence">{app.residence_country}</Detail>
                <Detail label="Nationality">{app.nationality}</Detail>
                {isSuper && <Detail label="Passport number">{app.passport_number}</Detail>}
                <Detail label="Attended before">{yesNo(app.attended_before)}</Detail>
                {app.attended_before && <Detail label="Attendance year">{app.attendance_year}</Detail>}
                <Detail label="Covered African space industry">{yesNo(app.covered_space_industry)}</Detail>
                {app.covered_space_industry && (
                  <Detail label="Published work">
                    <span className="flex flex-col gap-1">
                      {(app.published_work_links ?? "").split(/\s+/).filter(Boolean).map((url) => (
                        <a key={url} href={url} target="_blank" rel="noreferrer" className="break-all font-semibold text-blue underline underline-offset-2">{url}</a>
                      ))}
                    </span>
                  </Detail>
                )}
                <Detail label="Plans to interview">{yesNo(app.plans_to_interview)}</Detail>
              </dl>

              {isSuper && (
                <div className="flex flex-wrap gap-2 border-t border-line pt-4">
                  <ButtonAnchor
                    href={`/api/admin/media-accreditation/document?id=${encodeURIComponent(app.id)}&type=press-card`}
                    target="_blank"
                    rel="noreferrer"
                    variant="outline"
                    size="sm"
                  >
                    Download press card
                  </ButtonAnchor>
                  <ButtonAnchor
                    href={`/api/admin/media-accreditation/document?id=${encodeURIComponent(app.id)}&type=passport`}
                    target="_blank"
                    rel="noreferrer"
                    variant="outline"
                    size="sm"
                  >
                    Download passport
                  </ButtonAnchor>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
    </AdminPage>
  );
}
