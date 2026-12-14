-- =====================================================================
-- Marque blanche : nom, couleur et réglages de la structure (une seule ligne).
-- Lisible par tous (nom et couleur affichés sur la page de connexion), modifiable par l'administrateur.
-- La période courante (« 2026 », ou « 2026-2027 » en année scolaire) sert de filtre par défaut : une cotisation appartient à une période.
-- =====================================================================

create table if not exists structure (
  id int primary key default 1 check (id = 1),
  nom text not null default 'Mon association',
  ville text not null default '',
  contact text not null default '',
  couleur text not null default '#0f766e',
  type_periode text not null default 'annee_civile' check (type_periode in ('annee_scolaire', 'annee_civile')),
  periode_courante text not null default extract(year from now())::int::text,
  montant_indicatif numeric(10,2) check (montant_indicatif is null or montant_indicatif >= 0),  -- simple indication, jamais imposé
  modes text[] not null default array['Espèces', 'Chèque', 'Virement', 'Virement permanent', 'Carte', 'HelloAsso'],
  lien_paiement text not null default '',   -- lien HelloAsso (ou autre) cité dans les relances
  iban text not null default '',
  modele_relance text not null default 'Assalamou alaykoum {prenom}. La cotisation {periode} de {structure} est ouverte : chacun donne selon ses moyens. {lien}Merci pour votre soutien.',
  signature text not null default '',
  maj_le timestamptz not null default now()
);
insert into structure (id) values (1) on conflict do nothing;
alter table structure enable row level security;
drop policy if exists structure_lecture on structure;
create policy structure_lecture on structure for select to anon, authenticated using (true);
grant select on structure to anon, authenticated;
revoke insert, update, delete on structure from anon, authenticated;

create or replace function modifier_structure(p jsonb) returns text
language plpgsql security definer set search_path = public as $$
declare m text[];
begin
  if not est_admin() then raise exception 'Réservé à l''administrateur'; end if;
  if p ? 'couleur' and (p->>'couleur') !~ '^#[0-9a-fA-F]{6}$' then return 'Couleur invalide (format #RRGGBB).'; end if;
  if p ? 'nom' and length(trim(p->>'nom')) = 0 then return 'Le nom est obligatoire.'; end if;
  if p ? 'periode_courante' and (p->>'periode_courante') !~ '^\d{4}(-\d{4})?$' then return 'Période invalide (ex. 2026-2027 ou 2026).'; end if;
  if p ? 'type_periode' and (p->>'type_periode') not in ('annee_scolaire', 'annee_civile') then return 'Type de période invalide.'; end if;
  if p ? 'lien_paiement' and length(p->>'lien_paiement') > 0 and (p->>'lien_paiement') !~ '^https://' then return 'Le lien de paiement doit commencer par https://'; end if;
  if p ? 'modes' then
    select array_agg(distinct left(trim(x), 30)) into m from jsonb_array_elements_text(p->'modes') x where length(trim(x)) > 0;
    if m is null then return 'Indiquez au moins un mode de paiement.'; end if;
  end if;
  update structure set
    nom = coalesce(left(trim(p->>'nom'), 80), nom),
    ville = coalesce(left(trim(p->>'ville'), 80), ville),
    contact = coalesce(left(trim(p->>'contact'), 160), contact),
    couleur = coalesce(p->>'couleur', couleur),
    type_periode = coalesce(p->>'type_periode', type_periode),
    periode_courante = coalesce(p->>'periode_courante', periode_courante),
    montant_indicatif = case when p ? 'montant_indicatif' then nullif(p->>'montant_indicatif', '')::numeric else montant_indicatif end,
    modes = coalesce(m, modes),
    lien_paiement = coalesce(left(trim(p->>'lien_paiement'), 300), lien_paiement),
    iban = coalesce(left(upper(regexp_replace(p->>'iban', '\s', '', 'g')), 34), iban),
    modele_relance = coalesce(left(p->>'modele_relance', 1000), modele_relance),
    signature = coalesce(left(trim(p->>'signature'), 120), signature),
    maj_le = now()
  where id = 1;
  return 'ok';
end $$;
revoke all on function modifier_structure(jsonb) from public, anon;
grant execute on function modifier_structure(jsonb) to authenticated;
