-- Fairway Duo — give signed-in users access to the tables (row-level security still
-- decides which rows each person can see or change). Newer Supabase projects no longer
-- grant this automatically to tables created in the SQL editor. Safe to run more than once.
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.profiles, public.teams, public.team_members, public.team_invites, public.docs to authenticated;
grant execute on function public.is_team_member(uuid), public.shares_team_with(uuid), public.jsonb_deep_merge(jsonb, jsonb) to authenticated;
grant execute on function public.create_team(text), public.create_invite(uuid), public.accept_invite(text), public.merge_doc(uuid, text, jsonb) to authenticated;
