-- Media accreditation applications and their supporting documents.
-- Run in the Supabase SQL Editor before deploying the media accreditation form.

create table if not exists public.media_accreditations (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  name text not null,
  job_title text not null,
  organization text not null,
  organization_website text not null,
  professional_address text not null,
  city text not null,
  country text not null,
  press_card_path text not null,
  residence_country text not null,
  nationality text not null,
  passport_number text not null,
  passport_path text not null,
  attended_before boolean not null,
  attendance_year text,
  covered_space_industry boolean not null,
  published_work_links text,
  plans_to_interview boolean not null,
  status text not null default 'pending'
    check (status in ('pending', 'reviewing', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint media_accreditations_attendance_year check (
    (attended_before and attendance_year is not null) or
    (not attended_before and attendance_year is null)
  ),
  constraint media_accreditations_published_links check (
    (covered_space_industry and published_work_links is not null) or
    (not covered_space_industry and published_work_links is null)
  )
);

create unique index if not exists media_accreditations_email_lower_key
  on public.media_accreditations (lower(email));
create index if not exists media_accreditations_created_at_idx
  on public.media_accreditations (created_at desc);

alter table public.media_accreditations enable row level security;
grant all on table public.media_accreditations to service_role;

-- Private and readable only through short-lived links issued to super admins.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'media-accreditation', 'media-accreditation', false, 2097152,
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
on conflict (id) do nothing;
