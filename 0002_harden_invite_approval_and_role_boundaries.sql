CREATE OR REPLACE FUNCTION public.verify_group_invite_code(_code_hash TEXT, _user_id UUID)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,auth AS $$
DECLARE _email TEXT; _inv public.group_invites%ROWTYPE; _admin_email TEXT; _group_name TEXT;
BEGIN
  SELECT lower(email) INTO _email FROM auth.users WHERE id=_user_id AND email_confirmed_at IS NOT NULL;
  IF _email IS NULL THEN RETURN jsonb_build_object('error','Confirm your account email first'); END IF;
  PERFORM 1 FROM public.group_invites WHERE email_normalized=_email AND status='pending' ORDER BY id FOR UPDATE;
  SELECT * INTO _inv FROM public.group_invites WHERE code_hash=_code_hash AND status='pending' AND email_normalized=_email;
  IF NOT FOUND OR _inv.code_expires_at<now() OR _inv.code_attempts>=5 THEN
    UPDATE public.group_invites SET code_attempts=code_attempts+1 WHERE status='pending' AND email_normalized=_email;
    UPDATE public.group_invites SET code_hash=NULL WHERE status='pending' AND email_normalized=_email AND code_attempts>=5;
    RETURN jsonb_build_object('error','This code is invalid, used, locked or expired. Ask your Administrator for a new invitation.');
  END IF;
  UPDATE public.group_invites SET status='awaiting_approval',code_hash=NULL,verified_user_id=_user_id,verified_at=now() WHERE id=_inv.id;
  SELECT email INTO _admin_email FROM auth.users WHERE id=_inv.invited_by;
  SELECT name INTO _group_name FROM public.groups WHERE id=_inv.group_id;
  RETURN jsonb_build_object('invitation_id',_inv.id,'group_name',_group_name,'full_name',_inv.full_name,'role',_inv.role,'admin_email',_admin_email);
END $$;
REVOKE ALL ON FUNCTION public.verify_group_invite_code(TEXT,UUID) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.verify_group_invite_code(TEXT,UUID) TO service_role;
REVOKE ALL ON FUNCTION public.verify_group_invite_code(TEXT) FROM PUBLIC,anon,authenticated;
COMMENT ON FUNCTION public.verify_group_invite_code(TEXT) IS 'DEPRECATED: use server-only verify_group_invite_code(TEXT,UUID)';

CREATE OR REPLACE FUNCTION public.review_group_invite(_invitation_id UUID, _approve BOOLEAN)
RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _inv public.group_invites%ROWTYPE;
BEGIN
  SELECT * INTO _inv FROM public.group_invites WHERE id=_invitation_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Invitation not found'; END IF;
  PERFORM 1 FROM public.groups WHERE id=_inv.group_id FOR UPDATE;
  IF NOT public.can_group_action(_inv.group_id,'users_manage') THEN RAISE EXCEPTION 'Administrator access required'; END IF;
  IF _inv.status<>'awaiting_approval' OR _inv.verified_user_id IS NULL THEN RAISE EXCEPTION 'This invitation is not waiting for approval'; END IF;
  IF _approve THEN
    INSERT INTO public.user_roles(group_id,user_id,role) VALUES(_inv.group_id,_inv.verified_user_id,_inv.role) ON CONFLICT(group_id,user_id) DO NOTHING;
    UPDATE public.group_invites SET status='accepted',accepted_user_id=_inv.verified_user_id,accepted_at=now(),reviewed_by=auth.uid(),reviewed_at=now() WHERE id=_inv.id;
    RETURN 'accepted';
  END IF;
  UPDATE public.group_invites SET status='rejected',reviewed_by=auth.uid(),reviewed_at=now() WHERE id=_inv.id;
  RETURN 'rejected';
END $$;
CREATE OR REPLACE FUNCTION public.set_group_officer_role(_group_id UUID, _user_id UUID, _role TEXT)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE _current TEXT;
BEGIN
  PERFORM 1 FROM public.groups WHERE id=_group_id FOR UPDATE;
  IF NOT public.can_group_action(_group_id,'users_manage') THEN RAISE EXCEPTION 'Only a group Administrator can change roles'; END IF;
  IF _role IS NULL OR _role NOT IN ('admin','treasurer','secretary') THEN RAISE EXCEPTION 'Choose a valid group role'; END IF;
  SELECT role INTO _current FROM public.user_roles WHERE group_id=_group_id AND user_id=_user_id;
  IF _current IS NULL THEN RAISE EXCEPTION 'This person is not an officer of the group'; END IF;
  IF _current='admin' AND _role<>'admin' AND (SELECT count(*) FROM public.user_roles WHERE group_id=_group_id AND role='admin')<=1 THEN RAISE EXCEPTION 'The group must keep at least one Administrator'; END IF;
  UPDATE public.user_roles SET role=_role WHERE group_id=_group_id AND user_id=_user_id;
END $$;
CREATE OR REPLACE FUNCTION public.remove_group_officer(_group_id UUID, _user_id UUID)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE _current TEXT;
BEGIN
  PERFORM 1 FROM public.groups WHERE id=_group_id FOR UPDATE;
  IF NOT public.can_group_action(_group_id,'users_manage') THEN RAISE EXCEPTION 'Only a group Administrator can remove officers'; END IF;
  SELECT role INTO _current FROM public.user_roles WHERE group_id=_group_id AND user_id=_user_id;
  IF _current IS NULL THEN RAISE EXCEPTION 'This person is not an officer of the group'; END IF;
  IF _current='admin' AND (SELECT count(*) FROM public.user_roles WHERE group_id=_group_id AND role='admin')<=1 THEN RAISE EXCEPTION 'The group must keep at least one Administrator'; END IF;
  DELETE FROM public.user_roles WHERE group_id=_group_id AND user_id=_user_id;
END $$;