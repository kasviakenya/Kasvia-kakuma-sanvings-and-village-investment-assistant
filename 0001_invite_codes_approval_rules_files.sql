ALTER TABLE public.members ADD COLUMN email TEXT NOT NULL DEFAULT '', ADD COLUMN next_of_kin_phone TEXT NOT NULL DEFAULT '';

ALTER TABLE public.group_invites DROP CONSTRAINT IF EXISTS group_invites_status_check;
ALTER TABLE public.group_invites ADD CONSTRAINT group_invites_status_check CHECK (status IN ('pending','awaiting_approval','accepted','rejected'));
ALTER TABLE public.group_invites ADD COLUMN code_hash TEXT, ADD COLUMN code_expires_at TIMESTAMPTZ, ADD COLUMN code_attempts INTEGER NOT NULL DEFAULT 0, ADD COLUMN verified_user_id UUID, ADD COLUMN verified_at TIMESTAMPTZ, ADD COLUMN reviewed_by UUID, ADD COLUMN reviewed_at TIMESTAMPTZ;
CREATE UNIQUE INDEX group_invites_code_hash_idx ON public.group_invites (code_hash) WHERE code_hash IS NOT NULL;
DROP INDEX IF EXISTS group_invites_pending_email_idx;
CREATE UNIQUE INDEX group_invites_open_email_idx ON public.group_invites (group_id, email_normalized) WHERE status IN ('pending','awaiting_approval');

-- No more automatic access on email confirmation or by email lookup
DROP TRIGGER IF EXISTS group_invites_apply_after_confirmation ON auth.users;
REVOKE EXECUTE ON FUNCTION public.assign_group_role_by_verified_email(UUID,TEXT,TEXT) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.create_group_invitation(UUID,TEXT,TEXT,TEXT,TEXT) FROM authenticated;

-- Role rows change only through protected functions
DROP POLICY IF EXISTS roles_insert ON public.user_roles;
DROP POLICY IF EXISTS roles_update ON public.user_roles;
DROP POLICY IF EXISTS roles_delete ON public.user_roles;
REVOKE INSERT, UPDATE, DELETE ON public.user_roles FROM authenticated;

-- Officers can see the names of fellow officers
CREATE POLICY profiles_read_group_peers ON public.profiles FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.user_roles a JOIN public.user_roles b ON a.group_id=b.group_id WHERE a.user_id=(SELECT auth.uid()) AND b.user_id=profiles.user_id));

CREATE OR REPLACE FUNCTION public.create_group_invitation_with_code(_group_id UUID, _email TEXT, _full_name TEXT, _role TEXT, _welcome_details TEXT, _code_hash TEXT)
RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _actor UUID := auth.uid(); _e TEXT := lower(trim(_email)); _id UUID;
BEGIN
  IF _actor IS NULL OR NOT public.can_group_action(_group_id,'users_manage') THEN RAISE EXCEPTION 'Only a group Administrator can invite officers'; END IF;
  IF _role NOT IN ('admin','treasurer','secretary') THEN RAISE EXCEPTION 'Choose a valid group role'; END IF;
  IF NULLIF(trim(_full_name),'') IS NULL OR length(trim(_full_name))>120 THEN RAISE EXCEPTION 'Enter a valid name'; END IF;
  IF length(_e)>254 OR _e !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' THEN RAISE EXCEPTION 'Enter a valid email address'; END IF;
  IF length(COALESCE(_welcome_details,''))>2000 THEN RAISE EXCEPTION 'Welcome details must be 2,000 characters or fewer'; END IF;
  IF _code_hash !~ '^[0-9a-f]{64}$' THEN RAISE EXCEPTION 'Invalid registration code'; END IF;
  INSERT INTO public.group_invites (group_id,email,email_normalized,full_name,role,welcome_details,invited_by,code_hash,code_expires_at)
  VALUES (_group_id,_e,_e,trim(_full_name),_role,COALESCE(_welcome_details,''),_actor,_code_hash,now()+interval '14 days')
  ON CONFLICT (group_id,email_normalized) WHERE status IN ('pending','awaiting_approval')
  DO UPDATE SET full_name=EXCLUDED.full_name, role=EXCLUDED.role, welcome_details=EXCLUDED.welcome_details, invited_by=EXCLUDED.invited_by, created_at=now(),
    code_hash=EXCLUDED.code_hash, code_expires_at=EXCLUDED.code_expires_at, code_attempts=0, status='pending', verified_user_id=NULL, verified_at=NULL, sent_at=NULL
  RETURNING id INTO _id;
  RETURN _id;
END $$;
REVOKE ALL ON FUNCTION public.create_group_invitation_with_code(UUID,TEXT,TEXT,TEXT,TEXT,TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_group_invitation_with_code(UUID,TEXT,TEXT,TEXT,TEXT,TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.verify_group_invite_code(_code_hash TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth AS $$
DECLARE _uid UUID := auth.uid(); _email TEXT; _inv public.group_invites%ROWTYPE; _admin_email TEXT; _group_name TEXT;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'Sign in before entering your code'; END IF;
  SELECT lower(email) INTO _email FROM auth.users WHERE id=_uid AND email_confirmed_at IS NOT NULL;
  IF _email IS NULL THEN RAISE EXCEPTION 'Confirm your account email first'; END IF;
  SELECT * INTO _inv FROM public.group_invites WHERE code_hash=_code_hash AND status='pending' FOR UPDATE;
  IF NOT FOUND OR _inv.email_normalized<>_email OR _inv.code_expires_at<now() THEN
    UPDATE public.group_invites SET code_attempts=code_attempts+1 WHERE status='pending' AND email_normalized=_email;
    UPDATE public.group_invites SET code_hash=NULL WHERE status='pending' AND email_normalized=_email AND code_attempts>=5;
    RAISE EXCEPTION 'This code is not valid for your account, or it has expired';
  END IF;
  UPDATE public.group_invites SET status='awaiting_approval', code_hash=NULL, verified_user_id=_uid, verified_at=now() WHERE id=_inv.id;
  SELECT email INTO _admin_email FROM auth.users WHERE id=_inv.invited_by;
  SELECT name INTO _group_name FROM public.groups WHERE id=_inv.group_id;
  RETURN jsonb_build_object('invitation_id',_inv.id,'group_name',_group_name,'full_name',_inv.full_name,'role',_inv.role,'admin_email',_admin_email);
END $$;
REVOKE ALL ON FUNCTION public.verify_group_invite_code(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.verify_group_invite_code(TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.review_group_invite(_invitation_id UUID, _approve BOOLEAN)
RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _inv public.group_invites%ROWTYPE;
BEGIN
  SELECT * INTO _inv FROM public.group_invites WHERE id=_invitation_id FOR UPDATE;
  IF NOT FOUND OR NOT public.can_group_action(_inv.group_id,'users_manage') THEN RAISE EXCEPTION 'Invitation not found or Administrator access required'; END IF;
  IF _inv.status<>'awaiting_approval' THEN RAISE EXCEPTION 'This invitation is not waiting for approval'; END IF;
  IF _approve THEN
    INSERT INTO public.user_roles(group_id,user_id,role) VALUES(_inv.group_id,_inv.verified_user_id,_inv.role) ON CONFLICT(group_id,user_id) DO UPDATE SET role=EXCLUDED.role;
    UPDATE public.group_invites SET status='accepted', accepted_user_id=_inv.verified_user_id, accepted_at=now(), reviewed_by=auth.uid(), reviewed_at=now() WHERE id=_inv.id;
    RETURN 'accepted';
  END IF;
  UPDATE public.group_invites SET status='rejected', reviewed_by=auth.uid(), reviewed_at=now() WHERE id=_inv.id;
  RETURN 'rejected';
END $$;
REVOKE ALL ON FUNCTION public.review_group_invite(UUID,BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.review_group_invite(UUID,BOOLEAN) TO authenticated;

CREATE OR REPLACE FUNCTION public.cancel_group_invite(_invitation_id UUID)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.group_invites SET status='rejected', code_hash=NULL, reviewed_by=auth.uid(), reviewed_at=now()
  WHERE id=_invitation_id AND status IN ('pending','awaiting_approval') AND public.can_group_action(group_id,'users_manage');
  IF NOT FOUND THEN RAISE EXCEPTION 'Invitation not found or Administrator access required'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.cancel_group_invite(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_group_invite(UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.set_group_officer_role(_group_id UUID, _user_id UUID, _role TEXT)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _current TEXT;
BEGIN
  IF NOT public.can_group_action(_group_id,'users_manage') THEN RAISE EXCEPTION 'Only a group Administrator can change roles'; END IF;
  IF _role NOT IN ('admin','treasurer','secretary') THEN RAISE EXCEPTION 'Choose a valid group role'; END IF;
  PERFORM 1 FROM public.user_roles WHERE group_id=_group_id FOR UPDATE;
  SELECT role INTO _current FROM public.user_roles WHERE group_id=_group_id AND user_id=_user_id;
  IF _current IS NULL THEN RAISE EXCEPTION 'This person is not an officer of the group'; END IF;
  IF _current='admin' AND _role<>'admin' AND (SELECT count(*) FROM public.user_roles WHERE group_id=_group_id AND role='admin')<=1 THEN
    RAISE EXCEPTION 'The group must keep at least one Administrator'; END IF;
  UPDATE public.user_roles SET role=_role WHERE group_id=_group_id AND user_id=_user_id;
END $$;
REVOKE ALL ON FUNCTION public.set_group_officer_role(UUID,UUID,TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_group_officer_role(UUID,UUID,TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.remove_group_officer(_group_id UUID, _user_id UUID)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _current TEXT;
BEGIN
  IF NOT public.can_group_action(_group_id,'users_manage') THEN RAISE EXCEPTION 'Only a group Administrator can remove officers'; END IF;
  PERFORM 1 FROM public.user_roles WHERE group_id=_group_id FOR UPDATE;
  SELECT role INTO _current FROM public.user_roles WHERE group_id=_group_id AND user_id=_user_id;
  IF _current IS NULL THEN RAISE EXCEPTION 'This person is not an officer of the group'; END IF;
  IF _current='admin' AND (SELECT count(*) FROM public.user_roles WHERE group_id=_group_id AND role='admin')<=1 THEN
    RAISE EXCEPTION 'The group must keep at least one Administrator'; END IF;
  DELETE FROM public.user_roles WHERE group_id=_group_id AND user_id=_user_id;
END $$;
REVOKE ALL ON FUNCTION public.remove_group_officer(UUID,UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.remove_group_officer(UUID,UUID) TO authenticated;

CREATE TABLE public.group_rule_files (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  storage_path TEXT NOT NULL UNIQUE,
  mime_type TEXT NOT NULL CHECK (mime_type IN ('application/pdf','image/jpeg','image/png')),
  size_bytes INTEGER NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 10485760),
  uploaded_by UUID NOT NULL DEFAULT auth.uid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, DELETE ON public.group_rule_files TO authenticated;
GRANT ALL ON public.group_rule_files TO service_role;
ALTER TABLE public.group_rule_files ENABLE ROW LEVEL SECURITY;
CREATE POLICY rule_files_read ON public.group_rule_files FOR SELECT TO authenticated USING (public.is_group_member(group_id));
CREATE POLICY rule_files_insert ON public.group_rule_files FOR INSERT TO authenticated WITH CHECK (public.has_group_role(group_id,'admin') AND uploaded_by=(SELECT auth.uid()) AND split_part(storage_path,'/',1)=group_id::text);
CREATE POLICY rule_files_delete ON public.group_rule_files FOR DELETE TO authenticated USING (public.has_group_role(group_id,'admin'));

CREATE OR REPLACE FUNCTION public.storage_path_group(_name TEXT) RETURNS UUID LANGUAGE plpgsql IMMUTABLE AS $$
BEGIN RETURN split_part(_name,'/',1)::uuid; EXCEPTION WHEN others THEN RETURN NULL; END $$;

CREATE POLICY group_rules_read ON storage.objects FOR SELECT TO authenticated USING (bucket_id='group-rules' AND public.is_group_member(public.storage_path_group(name)));
CREATE POLICY group_rules_insert ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id='group-rules' AND public.has_group_role(public.storage_path_group(name),'admin'));
CREATE POLICY group_rules_delete ON storage.objects FOR DELETE TO authenticated USING (bucket_id='group-rules' AND public.has_group_role(public.storage_path_group(name),'admin'));