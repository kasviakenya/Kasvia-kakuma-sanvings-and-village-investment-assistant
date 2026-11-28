CREATE TABLE public.profiles (user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE, display_name TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '', created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now());
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.groups (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), name TEXT NOT NULL, location TEXT NOT NULL DEFAULT '', currency TEXT NOT NULL DEFAULT 'KES', savings_settings JSONB NOT NULL DEFAULT '{"minWeekly":100,"maxWeekly":null,"meetingFrequency":"Weekly","shareValue":100}'::jsonb, loan_settings JSONB NOT NULL DEFAULT '{"interestRate":10,"interestMethod":"Flat interest","defaultDurationMonths":3,"maxLoanMultiplier":3}'::jsonb, current_cycle_id UUID, created_by UUID NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now());
GRANT SELECT, INSERT, UPDATE ON public.groups TO authenticated;
GRANT ALL ON public.groups TO service_role;
ALTER TABLE public.groups ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.user_roles (group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE, user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE, role TEXT NOT NULL CHECK (role IN ('admin','treasurer','secretary')), created_at TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY(group_id,user_id));
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.members (id TEXT NOT NULL, group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE, full_name TEXT NOT NULL, gender TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '', alt_phone TEXT NOT NULL DEFAULT '', dob DATE, community TEXT NOT NULL DEFAULT '', refugee_status TEXT NOT NULL DEFAULT '', date_joined DATE NOT NULL DEFAULT CURRENT_DATE, emergency_contact TEXT NOT NULL DEFAULT '', next_of_kin TEXT NOT NULL DEFAULT '', notes TEXT NOT NULL DEFAULT '', membership_status TEXT NOT NULL DEFAULT 'Active', created_by UUID NOT NULL DEFAULT auth.uid(), created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY(group_id,id));
GRANT SELECT, INSERT, UPDATE ON public.members TO authenticated;
GRANT ALL ON public.members TO service_role;
ALTER TABLE public.members ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.savings (id TEXT NOT NULL, group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE, member_id TEXT NOT NULL, member_name TEXT NOT NULL DEFAULT '', type TEXT NOT NULL DEFAULT 'Regular savings', amount NUMERIC(14,2) NOT NULL CHECK(amount>=0), date DATE NOT NULL DEFAULT CURRENT_DATE, meeting_number TEXT NOT NULL DEFAULT '', notes TEXT NOT NULL DEFAULT '', voided BOOLEAN NOT NULL DEFAULT false, created_by UUID NOT NULL DEFAULT auth.uid(), created_at TIMESTAMPTZ NOT NULL DEFAULT now(), voided_by UUID, voided_at TIMESTAMPTZ, PRIMARY KEY(group_id,id), FOREIGN KEY(group_id,member_id) REFERENCES public.members(group_id,id));
GRANT SELECT, INSERT, UPDATE ON public.savings TO authenticated;
GRANT ALL ON public.savings TO service_role;
ALTER TABLE public.savings ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.shares (id TEXT NOT NULL, group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE, member_id TEXT NOT NULL, member_name TEXT NOT NULL DEFAULT '', number_of_shares INTEGER NOT NULL CHECK(number_of_shares>0), share_value NUMERIC(14,2) NOT NULL CHECK(share_value>0), amount NUMERIC(14,2) NOT NULL, date DATE NOT NULL DEFAULT CURRENT_DATE, voided BOOLEAN NOT NULL DEFAULT false, created_by UUID NOT NULL DEFAULT auth.uid(), created_at TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY(group_id,id), FOREIGN KEY(group_id,member_id) REFERENCES public.members(group_id,id));
GRANT SELECT, INSERT, UPDATE ON public.shares TO authenticated;
GRANT ALL ON public.shares TO service_role;
ALTER TABLE public.shares ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.loans (id TEXT NOT NULL, group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE, member_id TEXT NOT NULL, member_name TEXT NOT NULL DEFAULT '', application_date DATE NOT NULL DEFAULT CURRENT_DATE, amount NUMERIC(14,2) NOT NULL CHECK(amount>0), purpose TEXT NOT NULL DEFAULT '', repayment_period INTEGER NOT NULL DEFAULT 3, guarantors TEXT NOT NULL DEFAULT '', notes TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'Pending', interest_rate NUMERIC(8,3) NOT NULL DEFAULT 10, interest_method TEXT NOT NULL DEFAULT 'Flat interest', interest_amount NUMERIC(14,2) NOT NULL DEFAULT 0, total_repayable NUMERIC(14,2) NOT NULL DEFAULT 0, balance NUMERIC(14,2) NOT NULL DEFAULT 0, interest_paid_so_far NUMERIC(14,2) NOT NULL DEFAULT 0, approved_by TEXT NOT NULL DEFAULT '', approved_date DATE, disbursed_date DATE, disbursed_by TEXT NOT NULL DEFAULT '', created_by UUID NOT NULL DEFAULT auth.uid(), created_at TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY(group_id,id), FOREIGN KEY(group_id,member_id) REFERENCES public.members(group_id,id));
GRANT SELECT, INSERT ON public.loans TO authenticated;
GRANT ALL ON public.loans TO service_role;
ALTER TABLE public.loans ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.repayments (id TEXT NOT NULL, group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE, loan_id TEXT NOT NULL, member_id TEXT NOT NULL, member_name TEXT NOT NULL DEFAULT '', amount_paid NUMERIC(14,2) NOT NULL CHECK(amount_paid>0), principal_portion NUMERIC(14,2) NOT NULL DEFAULT 0, interest_portion NUMERIC(14,2) NOT NULL DEFAULT 0, date DATE NOT NULL DEFAULT CURRENT_DATE, method TEXT NOT NULL DEFAULT 'Cash', mpesa_code TEXT NOT NULL DEFAULT '', receipt_number TEXT NOT NULL DEFAULT '', created_by UUID NOT NULL DEFAULT auth.uid(), created_at TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY(group_id,id), FOREIGN KEY(group_id,loan_id) REFERENCES public.loans(group_id,id), FOREIGN KEY(group_id,member_id) REFERENCES public.members(group_id,id));
GRANT SELECT ON public.repayments TO authenticated;
GRANT ALL ON public.repayments TO service_role;
ALTER TABLE public.repayments ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.fines (id TEXT NOT NULL, group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE, member_id TEXT NOT NULL, member_name TEXT NOT NULL DEFAULT '', fine_type TEXT NOT NULL, amount NUMERIC(14,2) NOT NULL CHECK(amount>=0), date DATE NOT NULL DEFAULT CURRENT_DATE, reason TEXT NOT NULL DEFAULT '', voided BOOLEAN NOT NULL DEFAULT false, created_by UUID NOT NULL DEFAULT auth.uid(), created_at TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY(group_id,id), FOREIGN KEY(group_id,member_id) REFERENCES public.members(group_id,id));
GRANT SELECT, INSERT ON public.fines TO authenticated;
GRANT ALL ON public.fines TO service_role;
ALTER TABLE public.fines ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.welfare (id TEXT NOT NULL, group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE, member_id TEXT NOT NULL, member_name TEXT NOT NULL DEFAULT '', type TEXT NOT NULL CHECK(type IN ('Contribution','Payment')), amount NUMERIC(14,2) NOT NULL CHECK(amount>=0), date DATE NOT NULL DEFAULT CURRENT_DATE, notes TEXT NOT NULL DEFAULT '', voided BOOLEAN NOT NULL DEFAULT false, created_by UUID NOT NULL DEFAULT auth.uid(), created_at TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY(group_id,id), FOREIGN KEY(group_id,member_id) REFERENCES public.members(group_id,id));
GRANT SELECT, INSERT ON public.welfare TO authenticated;
GRANT ALL ON public.welfare TO service_role;
ALTER TABLE public.welfare ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.expenses (id TEXT NOT NULL, group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE, description TEXT NOT NULL, category TEXT NOT NULL, amount NUMERIC(14,2) NOT NULL CHECK(amount>=0), date DATE NOT NULL DEFAULT CURRENT_DATE, method TEXT NOT NULL DEFAULT 'Cash', authorized_by TEXT NOT NULL DEFAULT '', notes TEXT NOT NULL DEFAULT '', voided BOOLEAN NOT NULL DEFAULT false, created_by UUID NOT NULL DEFAULT auth.uid(), created_at TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY(group_id,id));
GRANT SELECT, INSERT ON public.expenses TO authenticated;
GRANT ALL ON public.expenses TO service_role;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.meetings (id TEXT NOT NULL, group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE, date DATE NOT NULL DEFAULT CURRENT_DATE, location TEXT NOT NULL DEFAULT '', present TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[], absent TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[], notes TEXT NOT NULL DEFAULT '', secretary_remarks TEXT NOT NULL DEFAULT '', created_by UUID NOT NULL DEFAULT auth.uid(), created_at TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY(group_id,id));
GRANT SELECT, INSERT ON public.meetings TO authenticated;
GRANT ALL ON public.meetings TO service_role;
ALTER TABLE public.meetings ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.cycles (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE, start_date DATE NOT NULL DEFAULT CURRENT_DATE, end_date DATE, status TEXT NOT NULL DEFAULT 'Open', closed_by TEXT NOT NULL DEFAULT '', created_at TIMESTAMPTZ NOT NULL DEFAULT now());
GRANT SELECT, INSERT, UPDATE ON public.cycles TO authenticated;
GRANT ALL ON public.cycles TO service_role;
ALTER TABLE public.cycles ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.audit_logs (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE, actor_id UUID, action TEXT NOT NULL, table_name TEXT NOT NULL, record_id TEXT NOT NULL DEFAULT '', old_data JSONB, new_data JSONB, created_at TIMESTAMPTZ NOT NULL DEFAULT now());
GRANT SELECT ON public.audit_logs TO authenticated;
GRANT ALL ON public.audit_logs TO service_role;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.alerts (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE, type TEXT NOT NULL, message TEXT NOT NULL, severity TEXT NOT NULL DEFAULT 'warning', date TIMESTAMPTZ NOT NULL DEFAULT now(), acknowledged BOOLEAN NOT NULL DEFAULT false, created_at TIMESTAMPTZ NOT NULL DEFAULT now());
GRANT SELECT, UPDATE ON public.alerts TO authenticated;
GRANT ALL ON public.alerts TO service_role;
ALTER TABLE public.alerts ENABLE ROW LEVEL SECURITY;
CREATE OR REPLACE FUNCTION public.is_group_member(_group_id UUID) RETURNS BOOLEAN LANGUAGE SQL STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT EXISTS(SELECT 1 FROM public.user_roles WHERE group_id=_group_id AND user_id=(SELECT auth.uid())) $$;
CREATE OR REPLACE FUNCTION public.has_group_role(_group_id UUID,_role TEXT) RETURNS BOOLEAN LANGUAGE SQL STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT EXISTS(SELECT 1 FROM public.user_roles WHERE group_id=_group_id AND user_id=(SELECT auth.uid()) AND role=_role) $$;
CREATE OR REPLACE FUNCTION public.can_group_action(_group_id UUID,_action TEXT) RETURNS BOOLEAN LANGUAGE SQL STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT EXISTS(SELECT 1 FROM public.user_roles ur WHERE ur.group_id=_group_id AND ur.user_id=(SELECT auth.uid()) AND CASE _action WHEN 'members_create' THEN ur.role IN ('admin','secretary') WHEN 'members_edit' THEN ur.role IN ('admin','secretary') WHEN 'members_deactivate' THEN ur.role='admin' WHEN 'savings_record' THEN ur.role IN ('admin','treasurer') WHEN 'savings_void' THEN ur.role='admin' WHEN 'loans_apply' THEN ur.role IN ('admin','secretary','treasurer') WHEN 'loans_approve' THEN ur.role='admin' WHEN 'loans_disburse' THEN ur.role IN ('admin','treasurer') WHEN 'repayments_record' THEN ur.role IN ('admin','treasurer') WHEN 'fines_record' THEN ur.role IN ('admin','treasurer') WHEN 'welfare_record' THEN ur.role IN ('admin','treasurer') WHEN 'expenses_record' THEN ur.role IN ('admin','treasurer') WHEN 'meetings_record' THEN ur.role IN ('admin','secretary') WHEN 'reports_view' THEN ur.role IN ('admin','treasurer','secretary') WHEN 'reports_financial' THEN ur.role IN ('admin','treasurer') WHEN 'cycles_manage' THEN ur.role='admin' WHEN 'users_manage' THEN ur.role='admin' WHEN 'settings_manage' THEN ur.role='admin' WHEN 'audit_view' THEN ur.role='admin' ELSE false END) $$;
REVOKE EXECUTE ON FUNCTION public.is_group_member(UUID) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.has_group_role(UUID,TEXT) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.can_group_action(UUID,TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_group_member(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_group_role(UUID,TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_group_action(UUID,TEXT) TO authenticated;
CREATE OR REPLACE FUNCTION public.create_profile_for_new_auth_user() RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN INSERT INTO public.profiles(user_id,display_name,phone) VALUES(NEW.id,COALESCE(NEW.raw_user_meta_data->>'display_name',''),COALESCE(NEW.raw_user_meta_data->>'phone','')) ON CONFLICT(user_id) DO NOTHING; RETURN NEW; END $$;
CREATE TRIGGER on_auth_user_created_profile AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.create_profile_for_new_auth_user();
CREATE OR REPLACE FUNCTION public.bootstrap_group_admin() RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN INSERT INTO public.user_roles(group_id,user_id,role) VALUES(NEW.id,NEW.created_by,'admin'); RETURN NEW; END $$;
CREATE TRIGGER on_group_created_assign_admin AFTER INSERT ON public.groups FOR EACH ROW EXECUTE FUNCTION public.bootstrap_group_admin();
CREATE OR REPLACE FUNCTION public.assign_group_role_by_verified_email(_group_id UUID,_email TEXT,_role TEXT) RETURNS BOOLEAN LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,auth AS $$ DECLARE _target UUID; BEGIN IF NOT public.has_group_role(_group_id,'admin') OR _role NOT IN ('admin','treasurer','secretary') THEN RETURN FALSE; END IF; SELECT id INTO _target FROM auth.users WHERE lower(email)=lower(trim(_email)) AND email_confirmed_at IS NOT NULL LIMIT 1; IF _target IS NULL THEN RETURN FALSE; END IF; INSERT INTO public.user_roles(group_id,user_id,role) VALUES(_group_id,_target,_role) ON CONFLICT(group_id,user_id) DO UPDATE SET role=EXCLUDED.role; RETURN TRUE; END $$;
REVOKE EXECUTE ON FUNCTION public.assign_group_role_by_verified_email(UUID,TEXT,TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.assign_group_role_by_verified_email(UUID,TEXT,TEXT) TO authenticated;
CREATE OR REPLACE FUNCTION public.log_group_record_change() RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE _group_id UUID; _record_id TEXT; BEGIN IF TG_OP='DELETE' THEN _group_id:=OLD.group_id; _record_id:=OLD.id::text; ELSE _group_id:=NEW.group_id; _record_id:=NEW.id::text; END IF; INSERT INTO public.audit_logs(group_id,actor_id,action,table_name,record_id,old_data,new_data) VALUES(_group_id,(SELECT auth.uid()),lower(TG_OP),TG_TABLE_NAME,_record_id,CASE WHEN TG_OP='INSERT' THEN NULL ELSE to_jsonb(OLD) END,CASE WHEN TG_OP='DELETE' THEN NULL ELSE to_jsonb(NEW) END); IF TG_OP='DELETE' THEN RETURN OLD; END IF; RETURN NEW; END $$;
CREATE TRIGGER audit_members AFTER INSERT OR UPDATE OR DELETE ON public.members FOR EACH ROW EXECUTE FUNCTION public.log_group_record_change();
CREATE TRIGGER audit_savings AFTER INSERT OR UPDATE OR DELETE ON public.savings FOR EACH ROW EXECUTE FUNCTION public.log_group_record_change();
CREATE TRIGGER audit_shares AFTER INSERT OR UPDATE OR DELETE ON public.shares FOR EACH ROW EXECUTE FUNCTION public.log_group_record_change();
CREATE TRIGGER audit_loans AFTER INSERT OR UPDATE OR DELETE ON public.loans FOR EACH ROW EXECUTE FUNCTION public.log_group_record_change();
CREATE TRIGGER audit_repayments AFTER INSERT OR UPDATE OR DELETE ON public.repayments FOR EACH ROW EXECUTE FUNCTION public.log_group_record_change();
CREATE TRIGGER audit_fines AFTER INSERT OR UPDATE OR DELETE ON public.fines FOR EACH ROW EXECUTE FUNCTION public.log_group_record_change();
CREATE TRIGGER audit_welfare AFTER INSERT OR UPDATE OR DELETE ON public.welfare FOR EACH ROW EXECUTE FUNCTION public.log_group_record_change();
CREATE TRIGGER audit_expenses AFTER INSERT OR UPDATE OR DELETE ON public.expenses FOR EACH ROW EXECUTE FUNCTION public.log_group_record_change();
CREATE TRIGGER audit_meetings AFTER INSERT OR UPDATE OR DELETE ON public.meetings FOR EACH ROW EXECUTE FUNCTION public.log_group_record_change();
CREATE TRIGGER audit_cycles AFTER INSERT OR UPDATE OR DELETE ON public.cycles FOR EACH ROW EXECUTE FUNCTION public.log_group_record_change();
CREATE POLICY profiles_read_self ON public.profiles FOR SELECT TO authenticated USING(user_id=(SELECT auth.uid()));
CREATE POLICY profiles_insert_self ON public.profiles FOR INSERT TO authenticated WITH CHECK(user_id=(SELECT auth.uid()));
CREATE POLICY profiles_update_self ON public.profiles FOR UPDATE TO authenticated USING(user_id=(SELECT auth.uid())) WITH CHECK(user_id=(SELECT auth.uid()));
CREATE POLICY groups_read ON public.groups FOR SELECT TO authenticated USING(public.is_group_member(id));
CREATE POLICY groups_insert ON public.groups FOR INSERT TO authenticated WITH CHECK(created_by=(SELECT auth.uid()));
CREATE POLICY groups_update ON public.groups FOR UPDATE TO authenticated USING(public.has_group_role(id,'admin')) WITH CHECK(public.has_group_role(id,'admin'));
CREATE POLICY roles_read ON public.user_roles FOR SELECT TO authenticated USING(public.is_group_member(group_id));
CREATE POLICY roles_insert ON public.user_roles FOR INSERT TO authenticated WITH CHECK(public.has_group_role(group_id,'admin'));
CREATE POLICY roles_update ON public.user_roles FOR UPDATE TO authenticated USING(public.has_group_role(group_id,'admin')) WITH CHECK(public.has_group_role(group_id,'admin'));
CREATE POLICY roles_delete ON public.user_roles FOR DELETE TO authenticated USING(public.has_group_role(group_id,'admin') AND user_id<>(SELECT auth.uid()));
CREATE POLICY members_read ON public.members FOR SELECT TO authenticated USING(public.is_group_member(group_id));
CREATE POLICY members_insert ON public.members FOR INSERT TO authenticated WITH CHECK(public.can_group_action(group_id,'members_create') AND created_by=(SELECT auth.uid()));
CREATE POLICY members_update ON public.members FOR UPDATE TO authenticated USING(public.can_group_action(group_id,'members_edit') OR public.can_group_action(group_id,'members_deactivate')) WITH CHECK(public.can_group_action(group_id,'members_edit') OR public.can_group_action(group_id,'members_deactivate'));
CREATE POLICY savings_read ON public.savings FOR SELECT TO authenticated USING(public.is_group_member(group_id));
CREATE POLICY savings_insert ON public.savings FOR INSERT TO authenticated WITH CHECK(public.can_group_action(group_id,'savings_record') AND created_by=(SELECT auth.uid()));
CREATE POLICY shares_read ON public.shares FOR SELECT TO authenticated USING(public.is_group_member(group_id));
CREATE POLICY shares_insert ON public.shares FOR INSERT TO authenticated WITH CHECK(public.can_group_action(group_id,'savings_record') AND created_by=(SELECT auth.uid()));
CREATE POLICY loans_read ON public.loans FOR SELECT TO authenticated USING(public.can_group_action(group_id,'loans_apply'));
CREATE POLICY loans_insert ON public.loans FOR INSERT TO authenticated WITH CHECK(public.can_group_action(group_id,'loans_apply') AND created_by=(SELECT auth.uid()));
CREATE POLICY repayments_read ON public.repayments FOR SELECT TO authenticated USING(public.can_group_action(group_id,'reports_financial'));
CREATE POLICY fines_read ON public.fines FOR SELECT TO authenticated USING(public.can_group_action(group_id,'reports_financial'));
CREATE POLICY fines_insert ON public.fines FOR INSERT TO authenticated WITH CHECK(public.can_group_action(group_id,'fines_record') AND created_by=(SELECT auth.uid()));
CREATE POLICY welfare_read ON public.welfare FOR SELECT TO authenticated USING(public.can_group_action(group_id,'reports_financial'));
CREATE POLICY welfare_insert ON public.welfare FOR INSERT TO authenticated WITH CHECK(public.can_group_action(group_id,'welfare_record') AND created_by=(SELECT auth.uid()));
CREATE POLICY expenses_read ON public.expenses FOR SELECT TO authenticated USING(public.can_group_action(group_id,'reports_financial'));
CREATE POLICY expenses_insert ON public.expenses FOR INSERT TO authenticated WITH CHECK(public.can_group_action(group_id,'expenses_record') AND created_by=(SELECT auth.uid()));
CREATE POLICY meetings_read ON public.meetings FOR SELECT TO authenticated USING(public.can_group_action(group_id,'reports_view'));
CREATE POLICY meetings_insert ON public.meetings FOR INSERT TO authenticated WITH CHECK(public.can_group_action(group_id,'meetings_record') AND created_by=(SELECT auth.uid()));
CREATE POLICY cycles_read ON public.cycles FOR SELECT TO authenticated USING(public.can_group_action(group_id,'reports_view'));
CREATE POLICY cycles_insert ON public.cycles FOR INSERT TO authenticated WITH CHECK(public.can_group_action(group_id,'cycles_manage'));
CREATE POLICY cycles_update ON public.cycles FOR UPDATE TO authenticated USING(public.can_group_action(group_id,'cycles_manage')) WITH CHECK(public.can_group_action(group_id,'cycles_manage'));
CREATE POLICY audit_read ON public.audit_logs FOR SELECT TO authenticated USING(public.can_group_action(group_id,'audit_view'));
CREATE POLICY alerts_read ON public.alerts FOR SELECT TO authenticated USING(public.can_group_action(group_id,'audit_view'));
CREATE POLICY alerts_update ON public.alerts FOR UPDATE TO authenticated USING(public.can_group_action(group_id,'audit_view')) WITH CHECK(public.can_group_action(group_id,'audit_view'));
CREATE OR REPLACE FUNCTION public.record_group_loan_repayment(_group_id UUID, _loan_id TEXT, _repayment_id TEXT, _amount_paid NUMERIC, _payment_date DATE, _method TEXT, _mpesa_code TEXT DEFAULT '')
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _loan public.loans%ROWTYPE; _member public.members%ROWTYPE; _interest NUMERIC(14,2); _principal NUMERIC(14,2); _balance NUMERIC(14,2);
BEGIN
  IF NOT public.can_group_action(_group_id, 'repayments_record') THEN RAISE EXCEPTION 'Not allowed to record repayments for this group'; END IF;
  SELECT * INTO _loan FROM public.loans WHERE group_id = _group_id AND id = _loan_id FOR UPDATE;
  IF NOT FOUND OR _loan.status NOT IN ('Active','Disbursed') THEN RAISE EXCEPTION 'This loan is not open for repayment'; END IF;
  IF _amount_paid IS NULL OR _amount_paid <= 0 OR _amount_paid > _loan.balance + 0.01 THEN RAISE EXCEPTION 'Repayment must be positive and no greater than the remaining balance'; END IF;
  SELECT * INTO _member FROM public.members WHERE group_id = _group_id AND id = _loan.member_id;
  _interest := LEAST(_amount_paid, GREATEST(0, _loan.total_repayable - _loan.amount - _loan.interest_paid_so_far));
  _principal := _amount_paid - _interest;
  _balance := GREATEST(0, ROUND(_loan.balance - _amount_paid, 2));
  INSERT INTO public.repayments(id, group_id, loan_id, member_id, member_name, amount_paid, principal_portion, interest_portion, date, method, mpesa_code, receipt_number, created_by)
  VALUES (_repayment_id, _group_id, _loan.id, _loan.member_id, _member.full_name, _amount_paid, ROUND(_principal,2), ROUND(_interest,2), _payment_date, _method, COALESCE(_mpesa_code,''), _repayment_id, auth.uid());
  UPDATE public.loans SET balance = CASE WHEN _balance <= 0.50 THEN 0 ELSE _balance END,
    interest_paid_so_far = interest_paid_so_far + _interest,
    status = CASE WHEN _balance <= 0.50 THEN 'Fully Paid' ELSE status END
  WHERE group_id = _group_id AND id = _loan_id;
  RETURN jsonb_build_object('id',_repayment_id,'amount_paid',_amount_paid,'interest_portion',ROUND(_interest,2),'principal_portion',ROUND(_principal,2),'balance',CASE WHEN _balance <= 0.50 THEN 0 ELSE _balance END);
END
$$;
REVOKE EXECUTE ON FUNCTION public.record_group_loan_repayment(UUID,TEXT,TEXT,NUMERIC,DATE,TEXT,TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_group_loan_repayment(UUID,TEXT,TEXT,NUMERIC,DATE,TEXT,TEXT) TO authenticated;
CREATE OR REPLACE FUNCTION public.transition_group_loan_status(_group_id UUID, _loan_id TEXT, _new_status TEXT)
RETURNS BOOLEAN LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth AS $$
DECLARE _loan public.loans%ROWTYPE; _actor TEXT;
BEGIN
  IF _new_status NOT IN ('Approved', 'Rejected', 'Active') THEN RAISE EXCEPTION 'Unsupported loan status transition'; END IF;
  SELECT * INTO _loan FROM public.loans WHERE group_id = _group_id AND id = _loan_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Loan application not found'; END IF;
  IF _loan.status = 'Pending' AND _new_status IN ('Approved', 'Rejected') THEN
    IF NOT public.can_group_action(_group_id, 'loans_approve') THEN RAISE EXCEPTION 'Only an Administrator can approve or reject a loan'; END IF;
    SELECT COALESCE(NULLIF(display_name, ''), (SELECT email FROM auth.users WHERE id = auth.uid()), 'Administrator') INTO _actor FROM public.profiles WHERE user_id = auth.uid();
    UPDATE public.loans SET status = _new_status,
      approved_by = CASE WHEN _new_status = 'Approved' THEN COALESCE(_actor, 'Administrator') ELSE approved_by END,
      approved_date = CASE WHEN _new_status = 'Approved' THEN CURRENT_DATE ELSE approved_date END
      WHERE group_id = _group_id AND id = _loan_id;
    RETURN TRUE;
  END IF;
  IF _loan.status = 'Approved' AND _new_status = 'Active' THEN
    IF NOT public.can_group_action(_group_id, 'loans_disburse') THEN RAISE EXCEPTION 'Only an Administrator or Treasurer can disburse a loan'; END IF;
    SELECT COALESCE(NULLIF(display_name, ''), (SELECT email FROM auth.users WHERE id = auth.uid()), 'Treasurer') INTO _actor FROM public.profiles WHERE user_id = auth.uid();
    UPDATE public.loans SET status = 'Active', disbursed_date = CURRENT_DATE, disbursed_by = COALESCE(_actor, 'Treasurer') WHERE group_id = _group_id AND id = _loan_id;
    RETURN TRUE;
  END IF;
  RAISE EXCEPTION 'This loan cannot move from % to %', _loan.status, _new_status;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.transition_group_loan_status(UUID, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.transition_group_loan_status(UUID, TEXT, TEXT) TO authenticated;
CREATE OR REPLACE FUNCTION public.void_group_financial_entry(_group_id UUID, _table_name TEXT, _record_id TEXT)
RETURNS BOOLEAN LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _updated INTEGER;
BEGIN
  IF NOT public.can_group_action(_group_id, 'savings_void') THEN RAISE EXCEPTION 'Only an Administrator can void group financial entries'; END IF;
  CASE _table_name
    WHEN 'savings' THEN UPDATE public.savings SET voided = TRUE, voided_by = auth.uid(), voided_at = now() WHERE group_id = _group_id AND id = _record_id AND NOT voided;
    WHEN 'shares' THEN UPDATE public.shares SET voided = TRUE WHERE group_id = _group_id AND id = _record_id AND NOT voided;
    WHEN 'fines' THEN UPDATE public.fines SET voided = TRUE WHERE group_id = _group_id AND id = _record_id AND NOT voided;
    WHEN 'welfare' THEN UPDATE public.welfare SET voided = TRUE WHERE group_id = _group_id AND id = _record_id AND NOT voided;
    WHEN 'expenses' THEN UPDATE public.expenses SET voided = TRUE WHERE group_id = _group_id AND id = _record_id AND NOT voided;
    ELSE RAISE EXCEPTION 'Unsupported financial entry type';
  END CASE;
  GET DIAGNOSTICS _updated = ROW_COUNT;
  IF _updated <> 1 THEN RAISE EXCEPTION 'Financial entry was not found or has already been voided'; END IF;
  RETURN TRUE;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.void_group_financial_entry(UUID, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.void_group_financial_entry(UUID, TEXT, TEXT) TO authenticated;
CREATE OR REPLACE FUNCTION public.guard_member_status_changes()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF OLD.membership_status IS DISTINCT FROM NEW.membership_status AND NOT public.can_group_action(OLD.group_id, 'members_deactivate') THEN
    RAISE EXCEPTION 'Only an Administrator can change a member status';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER guard_member_status_changes BEFORE UPDATE ON public.members FOR EACH ROW EXECUTE FUNCTION public.guard_member_status_changes();
CREATE OR REPLACE FUNCTION public.create_group_for_current_user(_name TEXT, _location TEXT DEFAULT '')
RETURNS public.groups LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth AS $$
DECLARE _user_id UUID := auth.uid(); _created_group public.groups%ROWTYPE; _cycle_id UUID;
BEGIN
  IF _user_id IS NULL THEN RAISE EXCEPTION 'Sign in before creating a group'; END IF;
  IF NULLIF(BTRIM(_name), '') IS NULL THEN RAISE EXCEPTION 'A group name is required'; END IF;
  INSERT INTO public.groups (name, location, created_by) VALUES (BTRIM(_name), COALESCE(BTRIM(_location), ''), _user_id) RETURNING * INTO _created_group;
  INSERT INTO public.cycles (group_id, start_date, status) VALUES (_created_group.id, CURRENT_DATE, 'Open') RETURNING id INTO _cycle_id;
  UPDATE public.groups SET current_cycle_id = _cycle_id WHERE id = _created_group.id RETURNING * INTO _created_group;
  RETURN _created_group;
END;
$$;
REVOKE ALL ON FUNCTION public.create_group_for_current_user(TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_group_for_current_user(TEXT, TEXT) TO authenticated;
CREATE TABLE public.group_invites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  email TEXT NOT NULL, email_normalized TEXT NOT NULL, full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin', 'treasurer', 'secretary')),
  welcome_details TEXT NOT NULL DEFAULT '', invited_by UUID NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted')),
  accepted_user_id UUID, accepted_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  sent_at TIMESTAMPTZ, gmail_message_id TEXT
);
GRANT SELECT ON public.group_invites TO authenticated;
GRANT ALL ON public.group_invites TO service_role;
ALTER TABLE public.group_invites ENABLE ROW LEVEL SECURITY;
CREATE POLICY group_invites_admin_read ON public.group_invites FOR SELECT TO authenticated USING (public.can_group_action(group_id, 'users_manage'));
CREATE UNIQUE INDEX group_invites_pending_email_idx ON public.group_invites (group_id, email_normalized) WHERE status = 'pending';
CREATE OR REPLACE FUNCTION public.create_group_invitation(_group_id UUID, _email TEXT, _full_name TEXT, _role TEXT, _welcome_details TEXT DEFAULT '')
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth AS $$
DECLARE _actor UUID := auth.uid(); _normalized_email TEXT := lower(trim(_email)); _invitation_id UUID; _target_user UUID; _status TEXT := 'pending';
BEGIN
  IF _actor IS NULL OR NOT public.can_group_action(_group_id, 'users_manage') THEN RAISE EXCEPTION 'Only a group Administrator can invite officers'; END IF;
  IF _role NOT IN ('admin', 'treasurer', 'secretary') THEN RAISE EXCEPTION 'Choose a valid group role'; END IF;
  IF NULLIF(trim(_full_name), '') IS NULL OR length(trim(_full_name)) > 120 THEN RAISE EXCEPTION 'Enter a valid name'; END IF;
  IF length(_normalized_email) > 254 OR _normalized_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' THEN RAISE EXCEPTION 'Enter a valid email address'; END IF;
  IF length(COALESCE(_welcome_details, '')) > 2000 THEN RAISE EXCEPTION 'Welcome details must be 2,000 characters or fewer'; END IF;
  INSERT INTO public.group_invites (group_id, email, email_normalized, full_name, role, welcome_details, invited_by)
  VALUES (_group_id, _normalized_email, _normalized_email, trim(_full_name), _role, COALESCE(_welcome_details, ''), _actor)
  ON CONFLICT (group_id, email_normalized) WHERE status = 'pending'
  DO UPDATE SET email = EXCLUDED.email, full_name = EXCLUDED.full_name, role = EXCLUDED.role, welcome_details = EXCLUDED.welcome_details, invited_by = EXCLUDED.invited_by, created_at = now()
  RETURNING id INTO _invitation_id;
  SELECT id INTO _target_user FROM auth.users WHERE lower(email) = _normalized_email AND email_confirmed_at IS NOT NULL ORDER BY created_at DESC LIMIT 1;
  IF _target_user IS NOT NULL THEN
    INSERT INTO public.user_roles (group_id, user_id, role) VALUES (_group_id, _target_user, _role) ON CONFLICT (group_id, user_id) DO UPDATE SET role = EXCLUDED.role;
    UPDATE public.group_invites SET status = 'accepted', accepted_user_id = _target_user, accepted_at = now() WHERE id = _invitation_id;
    _status := 'accepted';
  END IF;
  RETURN jsonb_build_object('invitation_id', _invitation_id, 'status', _status);
END;
$$;
REVOKE ALL ON FUNCTION public.create_group_invitation(UUID, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_group_invitation(UUID, TEXT, TEXT, TEXT, TEXT) TO authenticated;
CREATE OR REPLACE FUNCTION public.apply_group_invites_for_confirmed_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth AS $$
BEGIN
  IF NEW.email_confirmed_at IS NULL OR NEW.email IS NULL THEN RETURN NEW; END IF;
  INSERT INTO public.user_roles (group_id, user_id, role)
  SELECT invitations.group_id, NEW.id, invitations.role FROM public.group_invites AS invitations
  WHERE invitations.status = 'pending' AND invitations.email_normalized = lower(NEW.email)
  ON CONFLICT (group_id, user_id) DO UPDATE SET role = EXCLUDED.role;
  UPDATE public.group_invites SET status = 'accepted', accepted_user_id = NEW.id, accepted_at = now()
  WHERE status = 'pending' AND email_normalized = lower(NEW.email);
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.apply_group_invites_for_confirmed_user() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER group_invites_apply_after_confirmation AFTER INSERT OR UPDATE OF email_confirmed_at ON auth.users FOR EACH ROW EXECUTE FUNCTION public.apply_group_invites_for_confirmed_user();
CREATE OR REPLACE FUNCTION public.mark_group_invitation_sent(_invitation_id UUID, _gmail_message_id TEXT)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _actor UUID := auth.uid();
BEGIN
  IF _actor IS NULL OR NULLIF(trim(_gmail_message_id), '') IS NULL THEN RAISE EXCEPTION 'A valid email delivery reference is required'; END IF;
  UPDATE public.group_invites AS invitations SET sent_at = now(), gmail_message_id = trim(_gmail_message_id)
  WHERE invitations.id = _invitation_id AND public.can_group_action(invitations.group_id, 'users_manage');
  IF NOT FOUND THEN RAISE EXCEPTION 'Invitation not found or Administrator access required'; END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.mark_group_invitation_sent(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mark_group_invitation_sent(UUID, TEXT) TO authenticated;