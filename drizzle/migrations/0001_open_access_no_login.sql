ALTER TABLE public.accounts DROP CONSTRAINT IF EXISTS accounts_model_id_owner_id_fkey;
ALTER TABLE public.accounts ADD CONSTRAINT accounts_model_id_fkey FOREIGN KEY (model_id) REFERENCES public.models(id) ON DELETE CASCADE;
ALTER TABLE public.models ALTER COLUMN owner_id DROP NOT NULL;
ALTER TABLE public.accounts ALTER COLUMN owner_id DROP NOT NULL;
ALTER TABLE public.audit_logs ALTER COLUMN user_id DROP NOT NULL;

DROP POLICY "Owner reads models" ON public.models;
DROP POLICY "Owner inserts models" ON public.models;
DROP POLICY "Owner updates models" ON public.models;
DROP POLICY "Owner deletes models" ON public.models;
DROP POLICY "Owner reads accounts" ON public.accounts;
DROP POLICY "Owner inserts accounts" ON public.accounts;
DROP POLICY "Owner updates accounts" ON public.accounts;
DROP POLICY "Owner deletes accounts" ON public.accounts;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.models, public.accounts TO anon;

CREATE POLICY "Open read models" ON public.models FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Open insert models" ON public.models FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "Open update models" ON public.models FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Open delete models" ON public.models FOR DELETE TO anon, authenticated USING (true);
CREATE POLICY "Open read accounts" ON public.accounts FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Open insert accounts" ON public.accounts FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "Open update accounts" ON public.accounts FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Open delete accounts" ON public.accounts FOR DELETE TO anon, authenticated USING (true);

CREATE OR REPLACE FUNCTION public.ensure_initial_models() RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE i int; mid uuid;
BEGIN
  INSERT INTO public.owner_bootstrap (owner_id) VALUES ('00000000-0000-0000-0000-000000000000') ON CONFLICT DO NOTHING;
  IF NOT FOUND THEN RETURN false; END IF;
  FOR i IN 1..14 LOOP
    INSERT INTO public.models (name, position) VALUES ('MODELO ' || lpad(i::text, 2, '0'), i) RETURNING id INTO mid;
    INSERT INTO public.accounts (model_id, position) SELECT mid, g FROM generate_series(1, 10) g;
  END LOOP;
  RETURN true;
END $$;
GRANT EXECUTE ON FUNCTION public.ensure_initial_models() TO anon, authenticated;