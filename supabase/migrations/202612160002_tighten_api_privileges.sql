-- Tighten default API privileges without changing application-level RLS behavior.
-- These privileges are not needed by the browser client and can bypass row-level policies.
REVOKE TRUNCATE, REFERENCES, TRIGGER ON ALL TABLES IN SCHEMA public FROM anon, authenticated;

-- This function is invoked by the existing auth.users trigger, not by browser RPC.
-- Trigger execution does not require the caller to have EXECUTE at runtime.
REVOKE ALL ON FUNCTION public.handle_new_chess_legends_user() FROM PUBLIC, anon, authenticated;

-- Keep the admin RPC unavailable to anonymous users. Its body independently checks
-- private.admin_users membership before returning any administrative data.
REVOKE ALL ON FUNCTION public.get_admin_dashboard() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_admin_dashboard() TO authenticated;
