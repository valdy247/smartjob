create table vmv_viral.cartoon_lab_import_tickets (
 token_hash text primary key check (token_hash ~ '^[a-f0-9]{64}$'),
 expires_at timestamptz not null,
 source_url text not null check (length(source_url) <= 300),
 sha256 text not null check (sha256 ~ '^[a-f0-9]{64}$'),
 bytes integer not null check (bytes between 1024 and 52428800),
 title text not null check (char_length(title) between 1 and 160),
 caption text not null default '' check (char_length(caption) <= 5000),
 duration numeric not null check (duration > 0 and duration <= 600),
 width integer not null check (width between 1 and 4096),
 height integer not null check (height between 1 and 4096)
);
alter table vmv_viral.cartoon_lab_import_tickets enable row level security;
revoke all on vmv_viral.cartoon_lab_import_tickets from public, anon, authenticated;
grant select, delete on vmv_viral.cartoon_lab_import_tickets to service_role;
