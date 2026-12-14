-- Booking mailbox (SMTP) used to send guest e-mails from booking@tokama.pl.
-- The password is stored encrypted (AES-256-GCM, key in TOKAMA_MAIL_SECRET); it is never returned to the browser.
alter table tokama_booking_settings
  add column if not exists mail_smtp_enabled boolean not null default false,
  add column if not exists mail_smtp_host text,
  add column if not exists mail_smtp_port integer,
  add column if not exists mail_smtp_secure boolean not null default true,
  add column if not exists mail_smtp_user text,
  add column if not exists mail_smtp_password_enc text,
  add column if not exists mail_from_name text,
  add column if not exists mail_smtp_verified_at timestamptz;
