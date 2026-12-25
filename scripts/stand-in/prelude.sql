-- What Supabase provides around supabase/schema/schema.sql, in its smallest form.
create role anon nologin noinherit; create role authenticated nologin noinherit; create role service_role nologin noinherit bypassrls;
create role authenticator login noinherit password 'stand-in'; grant anon, authenticated, service_role to authenticator;
create role supabase_admin superuser;
create schema auth; create schema extensions;
grant usage on schema auth, extensions to anon, authenticated, service_role;
create table auth.users(id uuid primary key, email text, raw_user_meta_data jsonb default '{}');
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claims', true)::jsonb->>'sub','')::uuid $$;
create function auth.role() returns text language sql stable as $$ select current_setting('request.jwt.claims', true)::jsonb->>'role' $$;
create publication supabase_realtime;
