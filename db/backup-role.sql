-- The login the nightly backup uses. It can read everything and change nothing.
-- Run once, as the database owner, with the password in the variable `password`.
CREATE ROLE backup LOGIN BYPASSRLS PASSWORD :'password' IN ROLE pg_read_all_data;
ALTER ROLE backup SET default_transaction_read_only = on;
