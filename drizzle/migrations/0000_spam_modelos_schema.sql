CREATE OR REPLACE FUNCTION public.is_mfa_verified() RETURNS boolean
LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT coalesce((auth.jwt() ->> 'aal') = 'aal2', false)
$$;

CREATE TABLE public.models (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid(),
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 80),
  position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, owner_id)
);
CREATE INDEX models_owner_position_idx ON public.models (owner_id, position);

CREATE TABLE public.accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid(),
  model_id uuid NOT NULL,
  position integer NOT NULL DEFAULT 0,
  name text NOT NULL DEFAULT '' CHECK (char_length(name) <= 255),
  username text NOT NULL DEFAULT '' CHECK (char_length(username) <= 255),
  email text NOT NULL DEFAULT '' CHECK (char_length(email) <= 320),
  credential_reference text NOT NULL DEFAULT '' CHECK (
    char_length(credential_reference) <= 2048
    AND (credential_reference = '' OR credential_reference ~* '^(https://|bitwarden://|onepassword://|otpauth://)')
  ),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (model_id, owner_id) REFERENCES public.models (id, owner_id) ON DELETE CASCADE
);
CREATE INDEX accounts_model_position_idx ON public.accounts (model_id, owner_id, position);
CREATE INDEX accounts_owner_idx ON public.accounts (owner_id);

CREATE TABLE public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_logs_user_created_idx ON public.audit_logs (user_id, created_at DESC);

CREATE TABLE public.owner_bootstrap (
  owner_id uuid PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.models TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.accounts TO authenticated;
GRANT SELECT ON public.audit_logs TO authenticated;
GRANT ALL ON public.models, public.accounts, public.audit_logs, public.owner_bootstrap TO service_role;

ALTER TABLE public.models ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.owner_bootstrap ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owner reads models" ON public.models FOR SELECT TO authenticated
  USING (owner_id = (select auth.uid()) AND (select public.is_mfa_verified()));
CREATE POLICY "Owner inserts models" ON public.models FOR INSERT TO authenticated
  WITH CHECK (owner_id = (select auth.uid()) AND (select public.is_mfa_verified()));
CREATE POLICY "Owner updates models" ON public.models FOR UPDATE TO authenticated
  USING (owner_id = (select auth.uid()) AND (select public.is_mfa_verified()))
  WITH CHECK (owner_id = (select auth.uid()) AND (select public.is_mfa_verified()));
CREATE POLICY "Owner deletes models" ON public.models FOR DELETE TO authenticated
  USING (owner_id = (select auth.uid()) AND (select public.is_mfa_verified()));

CREATE POLICY "Owner reads accounts" ON public.accounts FOR SELECT TO authenticated
  USING (owner_id = (select auth.uid()) AND (select public.is_mfa_verified()));
CREATE POLICY "Owner inserts accounts" ON public.accounts FOR INSERT TO authenticated
  WITH CHECK (owner_id = (select auth.uid()) AND (select public.is_mfa_verified()));
CREATE POLICY "Owner updates accounts" ON public.accounts FOR UPDATE TO authenticated
  USING (owner_id = (select auth.uid()) AND (select public.is_mfa_verified()))
  WITH CHECK (owner_id = (select auth.uid()) AND (select public.is_mfa_verified()));
CREATE POLICY "Owner deletes accounts" ON public.accounts FOR DELETE TO authenticated
  USING (owner_id = (select auth.uid()) AND (select public.is_mfa_verified()));

CREATE POLICY "Owner reads audit" ON public.audit_logs FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()) AND (select public.is_mfa_verified()));

CREATE OR REPLACE FUNCTION public.touch_updated_at() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END $$;
CREATE TRIGGER models_touch BEFORE UPDATE ON public.models FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER accounts_touch BEFORE UPDATE ON public.accounts FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE OR REPLACE FUNCTION public.write_audit() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := coalesce(auth.uid(), CASE WHEN TG_OP = 'DELETE' THEN OLD.owner_id ELSE NEW.owner_id END);
DECLARE act text;
BEGIN
  IF TG_OP = 'INSERT' THEN act := 'create';
  ELSIF TG_OP = 'DELETE' THEN act := 'delete';
  ELSE
    IF TG_TABLE_NAME = 'models' AND NEW.name IS DISTINCT FROM OLD.name THEN act := 'rename';
    ELSIF TG_TABLE_NAME = 'accounts' AND NEW.credential_reference IS DISTINCT FROM OLD.credential_reference THEN act := 'credential_reference_change';
    ELSE RETURN NEW; END IF;
  END IF;
  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id)
  VALUES (uid, act, TG_TABLE_NAME, CASE WHEN TG_OP = 'DELETE' THEN OLD.id ELSE NEW.id END);
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END $$;
REVOKE EXECUTE ON FUNCTION public.write_audit() FROM public, anon, authenticated;
CREATE TRIGGER models_audit AFTER INSERT OR UPDATE OR DELETE ON public.models FOR EACH ROW EXECUTE FUNCTION public.write_audit();
CREATE TRIGGER accounts_audit AFTER INSERT OR UPDATE OR DELETE ON public.accounts FOR EACH ROW EXECUTE FUNCTION public.write_audit();

CREATE OR REPLACE FUNCTION public.ensure_initial_models() RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := auth.uid(); i int; mid uuid;
BEGIN
  IF uid IS NULL OR NOT public.is_mfa_verified() THEN RAISE EXCEPTION 'not authorized'; END IF;
  INSERT INTO public.owner_bootstrap (owner_id) VALUES (uid) ON CONFLICT DO NOTHING;
  IF NOT FOUND THEN RETURN false; END IF;
  FOR i IN 1..14 LOOP
    INSERT INTO public.models (owner_id, name, position) VALUES (uid, 'MODELO ' || lpad(i::text, 2, '0'), i) RETURNING id INTO mid;
    INSERT INTO public.accounts (owner_id, model_id, position) SELECT uid, mid, g FROM generate_series(1, 10) g;
  END LOOP;
  RETURN true;
END $$;
REVOKE EXECUTE ON FUNCTION public.ensure_initial_models() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.ensure_initial_models() TO authenticated;