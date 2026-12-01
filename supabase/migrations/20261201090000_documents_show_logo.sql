-- Per-document choice to show the workspace logo on exports and client links.
alter table public.documents add column if not exists show_logo boolean not null default true;
