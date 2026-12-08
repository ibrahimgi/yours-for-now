-- The main borrower in the demo is now Julia (she was Maya).
-- The app already shows Julia from its own list of people; this keeps the database in step.
update public.people set first_name = 'Julia' where id = 'aaaaaaaa-0000-4000-8000-000000000001';
