-- Meter serial number and who owns the meter (shown beside each meter on the property page).
alter table public.meters
  add column meter_number text check (meter_number is null or char_length(meter_number) <= 40),
  add column owner text check (owner is null or owner in ('utility', 'landlord', 'renter', 'other'));
