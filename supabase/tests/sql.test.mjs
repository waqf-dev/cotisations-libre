// Tests de la base (PGlite, sans Supabase) : toutes les migrations s'appliquent dans l'ordre, puis contrôles d'accès.
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
import { readFileSync, readdirSync } from 'node:fs'

const MIG = new URL('../migrations', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
const db = new PGlite({ extensions: { pgcrypto } })
await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create schema extensions; create extension pgcrypto schema extensions;
  create schema auth;
  create table auth.users (instance_id uuid, id uuid primary key, aud text, role text, email text, encrypted_password text,
    email_confirmed_at timestamptz, raw_app_meta_data jsonb default '{}', raw_user_meta_data jsonb default '{}',
    created_at timestamptz, updated_at timestamptz, last_sign_in_at timestamptz, confirmation_token text, email_change text,
    email_change_token_new text, recovery_token text);
  create table auth.identities (id uuid, user_id uuid, identity_data jsonb, provider text, provider_id text,
    last_sign_in_at timestamptz, created_at timestamptz, updated_at timestamptz);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.sub', true), '')::uuid $$;
  create schema storage;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid default gen_random_uuid(), bucket_id text, name text);
  alter table storage.objects enable row level security;
  create function storage.foldername(name text) returns text[] language sql as $$ select string_to_array(name, '/') $$;
  create publication supabase_realtime;
  grant usage on schema public, auth, extensions, storage to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
  alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
`)
for (const f of readdirSync(MIG).sort()) {
  try { await db.exec(readFileSync(`${MIG}/${f}`, 'utf8')); console.log('OK migration', f) }
  catch (e) { console.error('ÉCHEC migration', f, e.message); process.exit(1) }
}
await db.exec(`grant execute on function auth.uid() to anon, authenticated;`)

let echecs = 0
async function as(uid, sql, params) {
  await db.exec(`set role ${uid ? 'authenticated' : 'anon'}; select set_config('request.jwt.sub', '${uid ?? ''}', false);`)
  try { return await db.query(sql, params) } finally { await db.exec(`reset role; select set_config('request.jwt.sub', '', false)`) }
}
async function ok(nom, fn) {
  try { const r = await fn(); if (r === false) throw new Error('assertion fausse'); console.log('  ✓', nom) }
  catch (e) { echecs++; console.log('  ✗', nom, '→', e.message) }
}
async function refuse(nom, fn) {
  try { await fn(); echecs++; console.log('  ✗', nom, '→ aurait dû être refusé') }
  catch (e) { console.log('  ✓', nom, `(refusé : ${e.message.slice(0, 70)})`) }
}
const un = async (r) => (await r).rows[0]
const q1 = async (uid, sql, params) => (await as(uid, sql, params)).rows[0]

console.log('\nComptes')
let admin, resp, resp2
await ok('premier compte = administrateur', async () => {
  const r = await q1(null, `select premier_compte('06 11 22 33 44', 'Admin', 'motdepasse1') as m`)
  admin = await un(db.query(`select id, email from auth.users`))
  return r.m === 'ok' && admin.email === '0611223344@cotisations.invalid' && (await q1(admin.id, `select est_admin() a`)).a === true
})
await ok('second premier compte refusé', async () => (await q1(null, `select premier_compte('0699999999', 'X', 'motdepasse1') m`)).m.includes('existe déjà'))
await ok("l'admin crée deux responsables", async () => {
  await q1(admin.id, `select creer_responsable('0622334455', 'Resp', 'motdepasse2') m`)
  await q1(admin.id, `select creer_responsable('0633445566', 'Resp2', 'motdepasse3') m`)
  resp = await un(db.query(`select id from auth.users where email = '0622334455@cotisations.invalid'`))
  resp2 = await un(db.query(`select id from auth.users where email = '0633445566@cotisations.invalid'`))
  return (await q1(resp.id, `select est_admin() a`)).a === false && (await q1(resp.id, `select est_responsable() a`)).a === true
})
await ok("compte par adresse e-mail (identifiant au choix)", async () => {
  const m = (await q1(admin.id, `select creer_responsable(' Tresorier@Exemple.fr ', 'Trésorier', 'motdepasse4') m`)).m
  const u = await un(db.query(`select id from auth.users where email = 'tresorier@exemple.fr'`))
  const l = (await as(admin.id, `select tel from liste_responsables()`)).rows.map((r) => r.tel)
  return m === 'ok' && (await q1(u.id, `select est_responsable() a`)).a === true && l.includes('tresorier@exemple.fr') && l.includes('0622334455')
    && (await q1(admin.id, `select creer_responsable('tresorier@exemple.fr', 'X', 'motdepasse4') m`)).m.includes('déjà')
    && (await q1(admin.id, `select creer_responsable('pas-un-mail@', 'X', 'motdepasse4') m`)).m.includes('invalide')
})
await ok("un utilisateur Supabase sans rôle n'est pas responsable", async () => {
  await db.query(`insert into auth.users (id, email, raw_app_meta_data) values ('00000000-0000-0000-0000-0000000000aa', 'intrus@x.fr', '{}')`)
  return (await q1('00000000-0000-0000-0000-0000000000aa', `select est_responsable() a`)).a === false
})
await refuse('un responsable ne modifie pas la structure', () => as(resp.id, `select modifier_structure('{"nom":"Pirate"}')`))
await ok("l'admin règle la structure (période, lien, modes)", async () =>
  (await q1(admin.id, `select modifier_structure('{"nom":"Asso test","type_periode":"annee_civile","periode_courante":"2026","lien_paiement":"https://www.helloasso.com/x","modes":["Espèces","Virement permanent","HelloAsso"]}') m`)).m === 'ok'
  && (await q1(null, `select periode_courante p from structure`)).p === '2026')
await ok('période invalide refusée', async () => (await q1(admin.id, `select modifier_structure('{"periode_courante":"26"}') m`)).m.includes('invalide'))
await ok('lien non https refusé', async () => (await q1(admin.id, `select modifier_structure('{"lien_paiement":"http://x"}') m`)).m.includes('https'))

console.log('\nAdhérents')
let a1, a2
await ok('un responsable crée des adhérents (téléphone normalisé)', async () => {
  a1 = (await q1(resp.id, `insert into adherents (nom, prenom, tel) values ('Exemple', 'Amina', '+33 6 00 00 00 01') returning id, tel`))
  a2 = (await q1(resp.id, `insert into adherents (nom, prenom, tel, email) values ('Démo', 'Karim', '06.00.00.00.02', 'KARIM@Exemple.fr') returning id, email`))
  return a1.tel === '0600000001' && a2.email === 'karim@exemple.fr'
})
await refuse('téléphone invalide refusé', () => as(resp.id, `insert into adherents (nom, tel) values ('X', '12345')`))
await refuse('le public ne lit pas les adhérents', async () => { const r = await as(null, `select * from adherents`); if (!r.rows.length) throw new Error('aucune ligne visible') })
await ok('un responsable modifie une fiche', async () => (await as(resp.id, `update adherents set ville = 'Ville A' where id = $1`, [a1.id])).affectedRows === 1)

console.log('\nEngagements et versements')
await ok('engagement mensuel 35 € par virement permanent', async () =>
  !!(await q1(resp.id, `insert into engagements (adherent_id, periode, frequence, montant, mode) values ($1, '2026', 'mensuel', 35, 'Virement permanent') returning id`, [a1.id])))
await ok('engagement annuel libre', async () =>
  !!(await q1(resp.id, `insert into engagements (adherent_id, periode, frequence) values ($1, '2026', 'libre') returning id`, [a2.id])))
let v1
await ok('un versement est enregistré (n° de reçu attribué, saisi_par = moi)', async () => {
  v1 = await q1(resp.id, `insert into cotisations (adherent_id, periode, mois, montant, mode, recu_par) values ($1, '2026', 1, 35, 'Virement permanent', 'Trésorier') returning id, recu_numero, saisi_par`, [a1.id])
  return v1.recu_numero >= 1 && v1.saisi_par === resp.id
})
await refuse('montant nul refusé', () => as(resp.id, `insert into cotisations (adherent_id, periode, montant, mode) values ($1, '2026', 0, 'Espèces')`, [a2.id]))
await refuse('mois 13 refusé', () => as(resp.id, `insert into cotisations (adherent_id, periode, mois, montant, mode) values ($1, '2026', 13, 10, 'Espèces')`, [a2.id]))
await refuse('versement au nom d\'un autre responsable refusé', () => as(resp.id, `insert into cotisations (adherent_id, periode, montant, mode, saisi_par) values ($1, '2026', 10, 'Espèces', $2)`, [a2.id, resp2.id]))
await refuse('un versement ne se modifie pas', async () => { const r = await as(resp.id, `update cotisations set montant = 1 where id = $1`, [v1.id]); if (!r.affectedRows) throw new Error('0 ligne') })
await refuse('un versement ne se supprime pas (même admin)', async () => { const r = await as(admin.id, `delete from cotisations where id = $1`, [v1.id]); if (!r.affectedRows) throw new Error('0 ligne') })
await ok('annulation sans motif refusée', async () => (await q1(resp.id, `select annuler_cotisation($1, '') m`, [v1.id])).m.includes('motif'))
await ok('annulation avec motif : la ligne reste, barrée', async () =>
  (await q1(resp.id, `select annuler_cotisation($1, 'Saisie en double') m`, [v1.id])).m === 'ok'
  && (await q1(resp.id, `select annule, annule_motif from cotisations where id = $1`, [v1.id])).annule === true)

console.log('\nPointage mensuel des virements')
await ok('pointer janvier : 1 versement créé (35 €, mode de l\'engagement)', async () => {
  const n = (await q1(resp.id, `select pointer_mois('2026', 1, '2026-01-10', array[$1::uuid, $2::uuid], 'Banque') n`, [a1.id, a2.id])).n
  const c = await q1(resp.id, `select montant, mode from cotisations where adherent_id = $1 and mois = 1 and not annule`, [a1.id])
  return n === 1 && Number(c.montant) === 35 && c.mode === 'Virement permanent'
})
await ok('pointer deux fois le même mois ne crée pas de doublon', async () =>
  (await q1(resp.id, `select pointer_mois('2026', 1, '2026-01-10', array[$1::uuid], '') n`, [a1.id])).n === 0)
await refuse('le public ne pointe pas', () => as(null, `select pointer_mois('2026', 2, null, array[$1::uuid], '')`, [a1.id]))

console.log('\nTableau de saisie (croix sans montant)')
await ok('une croix (versement sans montant) est acceptée', async () => !!(await q1(resp.id, `insert into cotisations (adherent_id, periode, mois, montant, mode) values ($1, '2026', 3, null, 'Espèces') returning id`, [a1.id])))
await refuse('un montant nul reste refusé', () => as(resp.id, `insert into cotisations (adherent_id, periode, mois, montant, mode) values ($1, '2026', 4, 0, 'Espèces')`, [a1.id]))

console.log('\nRelances')
await ok('une relance est notée', async () => !!(await q1(resp.id, `insert into relances (adherent_id, periode, canal, par_nom) values ($1, '2026', 'whatsapp', 'Resp') returning id`, [a2.id])))
await refuse('relance au nom d\'un autre refusée', () => as(resp.id, `insert into relances (adherent_id, periode, canal, par) values ($1, '2026', 'sms', $2)`, [a2.id, resp2.id]))

console.log('\nSuppression')
await refuse('un responsable ne supprime pas un adhérent', async () => { const r = await as(resp.id, `delete from adherents where id = $1`, [a2.id]); if (!r.affectedRows) throw new Error('0 ligne') })
await refuse("l'admin ne supprime pas un adhérent qui a des versements", () => as(admin.id, `delete from adherents where id = $1`, [a1.id]))
await ok("l'admin supprime un adhérent sans versement (engagement et relances avec)", async () =>
  (await as(admin.id, `delete from adherents where id = $1`, [a2.id])).affectedRows === 1
  && (await q1(admin.id, `select count(*)::int n from relances where adherent_id = $1`, [a2.id])).n === 0)

console.log(echecs ? `\n${echecs} échec(s)` : '\nTous les tests passent.')
process.exit(echecs ? 1 : 0)
