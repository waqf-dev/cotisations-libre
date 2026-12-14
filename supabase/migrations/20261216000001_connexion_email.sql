-- =====================================================================
-- Connexion par e-mail OU par numéro de téléphone.
--  * Un identifiant contenant « @ » est une adresse e-mail (gardée telle quelle, en minuscules) ;
--    sinon c'est un numéro, rangé comme avant en 06XXXXXXXX@cotisations.invalid.
--  * Les comptes de l'outil sont reconnus par leur rôle (admin / responsable), posé uniquement par ces fonctions
--    (raw_app_meta_data n'est pas modifiable par l'utilisateur), et non plus par le domaine de l'adresse.
--  * Aucun e-mail n'est envoyé : l'adresse sert seulement d'identifiant.
-- =====================================================================

create or replace function _ident(p text) returns text
language sql immutable as $$
  select case when position('@' in coalesce(p, '')) > 0 then lower(trim(p))
              else _tel_norm(p) || '@cotisations.invalid' end;
$$;

create or replace function _est_compte(u auth.users) returns boolean
language sql stable as $$ select coalesce(u.raw_app_meta_data->>'role', '') in ('admin', 'responsable'); $$;

create or replace function est_responsable() returns boolean
language sql stable security definer set search_path = public, auth as $$
  select exists (select 1 from auth.users u where u.id = auth.uid() and _est_compte(u));
$$;

create or replace function est_admin() returns boolean
language sql stable security definer set search_path = public, auth as $$
  select exists (select 1 from auth.users u where u.id = auth.uid() and u.raw_app_meta_data->>'role' = 'admin');
$$;

create or replace function _creer_compte(p_tel text, p_nom text, p_mdp text, p_admin boolean)
returns text
language plpgsql security definer set search_path = public, auth, extensions as $$
declare em text := _ident(p_tel); uid uuid := gen_random_uuid();
begin
  if position('@' in coalesce(p_tel, '')) > 0 then
    if em !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(em) > 120 then return 'Adresse e-mail invalide.'; end if;
  elsif length(_tel_norm(p_tel)) <> 10 then return 'Indiquez une adresse e-mail ou un numéro de téléphone (10 chiffres).';
  end if;
  if length(coalesce(p_mdp, '')) < 8 then return 'Mot de passe trop court (8 caractères minimum).'; end if;
  if exists (select 1 from auth.users where lower(email) = em) then return 'Cet identifiant a déjà un compte.'; end if;
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, email_change, email_change_token_new, recovery_token)
  values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', em,
    extensions.crypt(p_mdp, extensions.gen_salt('bf')), now(),
    jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email'), 'role', case when p_admin then 'admin' else 'responsable' end),
    jsonb_build_object('nom', left(trim(coalesce(p_nom, '')), 80)), now(), now(), '', '', '', '');
  insert into auth.identities (id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), uid, jsonb_build_object('sub', uid::text, 'email', em, 'email_verified', true), 'email', uid::text, now(), now(), now());
  return 'ok';
end $$;

create or replace function besoin_premier_compte() returns boolean
language sql stable security definer set search_path = public, auth as $$
  select not exists (select 1 from auth.users u where _est_compte(u));
$$;

create or replace function liste_responsables()
returns table (id uuid, tel text, nom text, admin boolean, derniere_connexion timestamptz)
language plpgsql security definer set search_path = public, auth as $$
begin
  if not est_responsable() then raise exception 'Connexion requise'; end if;
  return query
    select u.id, (case when u.email like '%@cotisations.invalid' then split_part(u.email, '@', 1) else u.email end)::text,
      coalesce(u.raw_user_meta_data->>'nom', '')::text, u.raw_app_meta_data->>'role' = 'admin', u.last_sign_in_at
    from auth.users u where _est_compte(u) order by 4 desc, 3, 2;
end $$;

create or replace function changer_mdp_responsable(p_id uuid, p_mdp text)
returns text
language plpgsql security definer set search_path = public, auth, extensions as $$
begin
  if not (est_admin() or (est_responsable() and p_id = auth.uid())) then raise exception 'Non autorisé'; end if;
  if length(coalesce(p_mdp, '')) < 8 then return 'Mot de passe trop court (8 caractères minimum).'; end if;
  update auth.users u set encrypted_password = extensions.crypt(p_mdp, extensions.gen_salt('bf')), updated_at = now()
  where u.id = p_id and _est_compte(u);
  return 'ok';
end $$;

create or replace function supprimer_responsable(p_id uuid)
returns text
language plpgsql security definer set search_path = public, auth as $$
begin
  if not est_admin() then raise exception 'Réservé à l''administrateur'; end if;
  if p_id = auth.uid() then return 'Vous ne pouvez pas supprimer votre propre compte.'; end if;
  delete from auth.users u where u.id = p_id and _est_compte(u);
  return 'ok';
end $$;

revoke all on function _ident(text) from public, anon, authenticated;
revoke all on function _est_compte(auth.users) from public, anon, authenticated;
