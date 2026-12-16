-- Clan membership and invitation hardening.
GRANT INSERT, UPDATE ON TABLE public.clan_members TO authenticated;
CREATE UNIQUE INDEX IF NOT EXISTS clan_members_one_clan_per_user_idx
  ON public.clan_members(user_id);

ALTER TABLE public.clan_members DROP CONSTRAINT IF EXISTS clan_members_role_check;
ALTER TABLE public.clan_members ADD CONSTRAINT clan_members_role_check
  CHECK (role IN ('member','officer','vice_leader','leader'));

DROP POLICY IF EXISTS "Clan leaders manage officer roles" ON public.clan_members;
CREATE POLICY "Clan leaders manage officer roles" ON public.clan_members
FOR UPDATE TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.clans c
  WHERE c.id = clan_members.clan_id AND c.creator_id = (SELECT auth.uid())
))
WITH CHECK (role IN ('member','officer','vice_leader') AND user_id <> (SELECT auth.uid()));

DROP POLICY IF EXISTS "Clan leaders and officers update chat history policy" ON public.clans;
CREATE POLICY "Clan leaders and officers update chat history policy" ON public.clans
FOR UPDATE TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.clan_members cm
  WHERE cm.clan_id=clans.id AND cm.user_id=(SELECT auth.uid())
    AND cm.role IN ('leader','vice_leader','officer')
))
WITH CHECK (EXISTS (
  SELECT 1 FROM public.clan_members cm
  WHERE cm.clan_id=clans.id AND cm.user_id=(SELECT auth.uid())
    AND cm.role IN ('leader','vice_leader','officer')
));

CREATE TABLE IF NOT EXISTS public.clan_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clan_id uuid NOT NULL REFERENCES public.clans(id) ON DELETE CASCADE,
  invited_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  invited_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','declined','cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  responded_at timestamptz,
  CONSTRAINT clan_invites_not_self CHECK (invited_user_id <> invited_by)
);
CREATE UNIQUE INDEX IF NOT EXISTS clan_invites_one_pending_per_user_idx
  ON public.clan_invites(clan_id,invited_user_id) WHERE status='pending';
CREATE INDEX IF NOT EXISTS clan_invites_inbox_idx
  ON public.clan_invites(invited_user_id,status,created_at DESC);
ALTER TABLE public.clan_invites ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON public.clan_invites TO authenticated;
REVOKE TRUNCATE, REFERENCES, TRIGGER ON TABLE public.clan_invites FROM anon, authenticated;

CREATE POLICY "Players see relevant clan invites" ON public.clan_invites
FOR SELECT TO authenticated USING (
  invited_user_id = (SELECT auth.uid())
  OR EXISTS (SELECT 1 FROM public.clan_members cm
    WHERE cm.clan_id = clan_invites.clan_id AND cm.user_id = (SELECT auth.uid())
      AND cm.role IN ('leader','vice_leader','officer'))
);
CREATE POLICY "Clan leaders and officers send invites" ON public.clan_invites
FOR INSERT TO authenticated WITH CHECK (
  invited_by = (SELECT auth.uid())
  AND EXISTS (SELECT 1 FROM public.clan_members cm
    WHERE cm.clan_id = clan_invites.clan_id AND cm.user_id = (SELECT auth.uid())
      AND cm.role IN ('leader','vice_leader','officer'))
  AND NOT EXISTS (SELECT 1 FROM public.clan_members existing
    WHERE existing.user_id = invited_user_id)
);
CREATE POLICY "Invitees respond to clan invites" ON public.clan_invites
FOR UPDATE TO authenticated
USING (invited_user_id = (SELECT auth.uid()) AND status = 'pending')
WITH CHECK (invited_user_id = (SELECT auth.uid()) AND status IN ('accepted','declined'));
CREATE POLICY "Inviters cancel clan invites" ON public.clan_invites
FOR UPDATE TO authenticated
USING (invited_by = (SELECT auth.uid()) AND status = 'pending')
WITH CHECK (invited_by = (SELECT auth.uid()) AND status = 'cancelled');

CREATE OR REPLACE FUNCTION public.accept_clan_invite(p_invite_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE invite_row public.clan_invites%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'You must be signed in to accept a clan invitation.'; END IF;
  SELECT * INTO invite_row FROM public.clan_invites
  WHERE id=p_invite_id AND invited_user_id=auth.uid() AND status='pending' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'This invitation is no longer available.'; END IF;
  IF EXISTS (SELECT 1 FROM public.clan_members WHERE user_id=auth.uid()) THEN
    RAISE EXCEPTION 'You are already in a clan. Leave your current clan before joining another.';
  END IF;
  INSERT INTO public.clan_members(clan_id,user_id,role)
  VALUES(invite_row.clan_id,auth.uid(),'member');
  UPDATE public.clan_invites SET status='accepted',responded_at=now() WHERE id=invite_row.id;
END;
$$;
REVOKE ALL ON FUNCTION public.accept_clan_invite(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_clan_invite(uuid) TO authenticated;
