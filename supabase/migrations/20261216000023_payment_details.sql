-- How the landlord wants to be paid (Bit number, bank transfer...). Written once in the settings and added to the message sent to renters.
alter table public.org_settings
  add column payment_details text not null default '' check (char_length(payment_details) <= 500);
