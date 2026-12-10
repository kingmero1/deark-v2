-- Uploaded letterheads: a header image (and optional footer image) printed on exports instead of the
-- standard header. Stored under "<workspace>/brand/" like the logo. Each document can switch it off.
alter table public.workspaces
  add column if not exists letterhead_path text,
  add column if not exists letterhead_footer_path text;
alter table public.documents
  add column if not exists use_letterhead boolean not null default true;
