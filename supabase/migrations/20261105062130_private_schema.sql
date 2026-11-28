-- A schema the API doesn't expose. Security definer functions that policies and other functions rely on
-- live here, so they can't be called as /rest/v1/rpc endpoints but still work inside the database.
create schema if not exists private;
grant usage on schema private to anon, authenticated, service_role;
