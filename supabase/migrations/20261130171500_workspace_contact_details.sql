alter table public.workspaces
  add column if not exists address text check (char_length(address) <= 300),
  add column if not exists phone text check (char_length(phone) <= 40),
  add column if not exists email text check (char_length(email) <= 200),
  add column if not exists website text check (char_length(website) <= 200);
