-- Whether the landlord's own house (the "main house") gets the discounted water quota when its cost is worked out.
-- false (default): no quota, all its water is priced at the higher rate. true: its own quota applies, like a rented unit.
alter table public.tariffs add column own_house_water_quota boolean not null default false;
