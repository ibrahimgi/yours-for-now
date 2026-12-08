-- Seed data for the demo: 3 buildings, walking times, 17 people and 29 items.
-- Run after 01_schema.sql and 02_functions.sql.

insert into public.buildings (id, name) values ('cl','99 Claremont'), ('jj','John Jay'), ('sz','Sulzberger');

insert into public.walk_minutes (from_building, to_building, minutes) values
  ('cl','cl',1), ('jj','jj',1), ('sz','sz',1), ('cl','sz',6), ('sz','cl',6), ('cl','jj',11), ('jj','cl',11), ('sz','jj',7), ('jj','sz',7);

insert into public.people (id, first_name, building_id, role) values
  ('aaaaaaaa-0000-4000-8000-000000000001','Julia','cl','borrow'),
  ('aaaaaaaa-0000-4000-8000-000000000002','Sam','cl','both'),
  ('aaaaaaaa-0000-4000-8000-000000000003','Dana','cl','lend'),
  ('aaaaaaaa-0000-4000-8000-000000000004','Leo','sz','lend'),
  ('aaaaaaaa-0000-4000-8000-000000000005','Omar','jj','both'),
  ('aaaaaaaa-0000-4000-8000-000000000006','Priya','jj','lend'),
  ('aaaaaaaa-0000-4000-8000-000000000007','Grace','sz','lend'),
  ('aaaaaaaa-0000-4000-8000-000000000008','Jun','cl','both'),
  ('aaaaaaaa-0000-4000-8000-000000000009','Zoe','cl','lend'),
  ('aaaaaaaa-0000-4000-8000-000000000010','Ben','jj','lend'),
  ('aaaaaaaa-0000-4000-8000-000000000011','Theo','cl','both'),
  ('aaaaaaaa-0000-4000-8000-000000000012','Ava','jj','lend'),
  ('aaaaaaaa-0000-4000-8000-000000000013','Lila','sz','lend'),
  ('aaaaaaaa-0000-4000-8000-000000000014','Mia','jj','lend'),
  ('aaaaaaaa-0000-4000-8000-000000000015','Noah','sz','lend'),
  ('aaaaaaaa-0000-4000-8000-000000000016','Jordan','jj','borrow'),
  ('aaaaaaaa-0000-4000-8000-000000000017','Alex','sz','borrow');

insert into public.items (owner_id, kind, name, category, price_type, price_cents, deposit_cents) values
  ('aaaaaaaa-0000-4000-8000-000000000009','board games','Catan and Codenames','Games','free',0,0),
  ('aaaaaaaa-0000-4000-8000-000000000011','board games','Board game bundle','Games','free',0,0),
  ('aaaaaaaa-0000-4000-8000-000000000013','calculator','Graphing calculator','Study','free',0,2000),
  ('aaaaaaaa-0000-4000-8000-000000000014','calculator','Graphing calculator','Study','free',0,2000),
  ('aaaaaaaa-0000-4000-8000-000000000008','calculator','Scientific calculator','Study','flat',300,0),
  ('aaaaaaaa-0000-4000-8000-000000000015','dolly','Folding hand truck','Moving','free',0,2000),
  ('aaaaaaaa-0000-4000-8000-000000000005','dolly','Moving dolly','Moving','flat',500,2000),
  ('aaaaaaaa-0000-4000-8000-000000000010','fog machine','Fog machine','Party and hosting','flat',800,4000),
  ('aaaaaaaa-0000-4000-8000-000000000015','fog machine','Fog machine with remote','Party and hosting','flat',1000,4000),
  ('aaaaaaaa-0000-4000-8000-000000000010','folding chairs','4 folding chairs','Party and hosting','free',0,0),
  ('aaaaaaaa-0000-4000-8000-000000000012','instant camera','Instant camera','Electronics','per_night',800,6000),
  ('aaaaaaaa-0000-4000-8000-000000000014','instant camera','Instant camera with film','Electronics','per_night',600,4000),
  ('aaaaaaaa-0000-4000-8000-000000000006','ipad','iPad with Apple Pencil','Study','per_night',1000,10000),
  ('aaaaaaaa-0000-4000-8000-000000000011','ipad','iPad','Study','per_night',1200,10000),
  ('aaaaaaaa-0000-4000-8000-000000000002','projector','Mini projector with HDMI cable','Electronics','per_night',1800,10000),
  ('aaaaaaaa-0000-4000-8000-000000000003','projector','Portable projector','Electronics','per_night',1500,10000),
  ('aaaaaaaa-0000-4000-8000-000000000004','projector','Projector and pull-down screen','Electronics','flat',2500,15000),
  ('aaaaaaaa-0000-4000-8000-000000000005','projector','HD projector','Electronics','per_night',1400,8000),
  ('aaaaaaaa-0000-4000-8000-000000000007','ring light','Ring light with tripod','Electronics','flat',500,2000),
  ('aaaaaaaa-0000-4000-8000-000000000009','ring light','Desk ring light','Electronics','flat',400,0),
  ('aaaaaaaa-0000-4000-8000-000000000008','speaker','Bluetooth speaker','Party and hosting','free',0,2000),
  ('aaaaaaaa-0000-4000-8000-000000000006','speaker','Party speaker','Party and hosting','flat',500,2000),
  ('aaaaaaaa-0000-4000-8000-000000000007','speaker','Waterproof speaker','Party and hosting','per_night',500,2000),
  ('aaaaaaaa-0000-4000-8000-000000000009','speaker','Small speaker','Party and hosting','pwyw',0,2000),
  ('aaaaaaaa-0000-4000-8000-000000000010','speaker','Speaker with mic','Party and hosting','flat',600,4000),
  ('aaaaaaaa-0000-4000-8000-000000000003','string lights','Warm string lights','Party and hosting','free',0,0),
  ('aaaaaaaa-0000-4000-8000-000000000013','string lights','String lights, 10 m','Party and hosting','flat',300,0),
  ('aaaaaaaa-0000-4000-8000-000000000011','switch','Nintendo Switch with 2 controllers','Games','per_night',1000,8000),
  ('aaaaaaaa-0000-4000-8000-000000000012','switch','Nintendo Switch','Games','per_night',1000,8000),
  ('aaaaaaaa-0000-4000-8000-000000000008','ps5','PS5 with GTA 6 and 2 controllers','Games','per_night',2000,15000),
  ('aaaaaaaa-0000-4000-8000-000000000011','ps5','PS5 Slim with GTA 6','Games','per_night',2500,15000),
  ('aaaaaaaa-0000-4000-8000-000000000005','ps5','PS5 with GTA 6','Games','per_night',2000,15000),
  ('aaaaaaaa-0000-4000-8000-000000000009','ps5','PS5 Pro with GTA 6','Games','flat',3000,20000);

-- Priya is busy for the next 3 days, so the "free the whole time" rule has something to filter.
insert into public.owner_busy (owner_id, starts_at, ends_at) values ('aaaaaaaa-0000-4000-8000-000000000006', now(), now() + interval '3 days');
