-- Private notification inbox for friend requests, clan invites, PvP challenges and DMs.
CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  type text NOT NULL CHECK (type IN ('friend_request','clan_invite','challenge','direct_message','system')),
  entity_id uuid,
  title text NOT NULL,
  body text NOT NULL,
  href text NOT NULL DEFAULT '/notifications',
  created_at timestamptz NOT NULL DEFAULT now(),
  read_at timestamptz
);
CREATE INDEX IF NOT EXISTS notifications_inbox_idx ON public.notifications(recipient_id,created_at DESC);
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.notifications FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.notifications TO authenticated;
GRANT UPDATE (read_at) ON public.notifications TO authenticated;
CREATE POLICY "Players read their own notifications" ON public.notifications
FOR SELECT TO authenticated USING (recipient_id=(SELECT auth.uid()));
CREATE POLICY "Players mark their own notifications read" ON public.notifications
FOR UPDATE TO authenticated USING (recipient_id=(SELECT auth.uid()))
WITH CHECK (recipient_id=(SELECT auth.uid()));
-- Trigger functions live in the non-exposed private schema and cannot be called as RPCs.
CREATE OR REPLACE FUNCTION private.notify_friend_request()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
BEGIN
 IF NEW.status='pending' THEN
  INSERT INTO public.notifications(recipient_id,actor_id,type,entity_id,title,body,href)
  VALUES(NEW.recipient_id,NEW.sender_id,'friend_request',NEW.id,'New friend request','A player wants to add you as a friend.','/friends');
 END IF;
 RETURN NEW;
END; $$;
CREATE OR REPLACE FUNCTION private.notify_clan_invite()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE clan_name text;
BEGIN
 SELECT name INTO clan_name FROM public.clans WHERE id=NEW.clan_id;
 INSERT INTO public.notifications(recipient_id,actor_id,type,entity_id,title,body,href)
 VALUES(NEW.invited_user_id,NEW.invited_by,'clan_invite',NEW.id,'Clan invitation','You have been invited to join '||coalesce(clan_name,'a clan')||'.','/clans');
 RETURN NEW;
END; $$;
CREATE OR REPLACE FUNCTION private.notify_challenge()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
BEGIN
 IF NEW.status='pending' THEN
  INSERT INTO public.notifications(recipient_id,actor_id,type,entity_id,title,body,href)
  VALUES(NEW.challenged_id,NEW.challenger_id,'challenge',NEW.id,'Chess challenge','A player challenged you to a game.','/play');
 END IF;
 RETURN NEW;
END; $$;
CREATE OR REPLACE FUNCTION private.notify_direct_message()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
BEGIN
 INSERT INTO public.notifications(recipient_id,actor_id,type,entity_id,title,body,href)
 VALUES(NEW.recipient_id,NEW.sender_id,'direct_message',NEW.id,'New private message','You received a new message.','/messages');
 RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION private.notify_friend_request() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION private.notify_clan_invite() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION private.notify_challenge() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION private.notify_direct_message() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER friend_request_notification AFTER INSERT ON public.friend_requests
FOR EACH ROW EXECUTE FUNCTION private.notify_friend_request();
CREATE TRIGGER clan_invite_notification AFTER INSERT ON public.clan_invites
FOR EACH ROW EXECUTE FUNCTION private.notify_clan_invite();
CREATE TRIGGER challenge_notification AFTER INSERT ON public.challenges
FOR EACH ROW EXECUTE FUNCTION private.notify_challenge();
CREATE TRIGGER direct_message_notification AFTER INSERT ON public.direct_messages
FOR EACH ROW EXECUTE FUNCTION private.notify_direct_message();
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname='supabase_realtime')
 AND NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname='supabase_realtime' AND schemaname='public' AND tablename='notifications') THEN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
 END IF;
END $$;
