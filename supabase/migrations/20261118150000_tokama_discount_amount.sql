-- Discount codes can be a percentage or a fixed amount (redesign 2026-11).
alter table public.tokama_discount_codes
  add column if not exists discount_type text not null default 'percent',
  add column if not exists discount_amount_cents integer not null default 0;

alter table public.tokama_discount_codes
  drop constraint if exists tokama_discount_codes_percent_check,
  drop constraint if exists tokama_discount_codes_discount_percent_check,
  drop constraint if exists tokama_discount_codes_type_check,
  drop constraint if exists tokama_discount_codes_value_check;

alter table public.tokama_discount_codes
  add constraint tokama_discount_codes_type_check check (discount_type in ('percent', 'amount')),
  add constraint tokama_discount_codes_value_check check (
    (discount_type = 'percent' and discount_percent between 1 and 100)
    or (discount_type = 'amount' and discount_amount_cents > 0 and discount_percent = 0)
  );
