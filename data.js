// Couche de données : Supabase si configuré (config.js), sinon mode démo (données fictives dans ce navigateur).
// Le mode démo applique les mêmes règles que la base (versements non modifiables, annulation motivée, pointage sans doublon).
(function () {
  "use strict";
  const cfg = window.COTISATIONS_CONFIG || {};
  const live = !!(cfg.supabaseUrl && cfg.supabaseAnonKey && window.supabase);
  const sb = live ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey) : null;
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2));
  const maintenant = () => new Date().toISOString();
  const auj = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  // Réception des suggestions par les auteurs de l'outil (même service que les autres outils libres)
  const SUGGESTION_URL = "https://vevwvvqmhfpufrgilyav.supabase.co/functions/v1/suggestion-externe";
  const an = new Date().getFullYear();
  const STR_DEFAUT = { nom: "Mon association", ville: "", contact: "", couleur: "#0f766e", type_periode: "annee_civile", periode_courante: String(an),
    montant_indicatif: null, modes: ["Espèces", "Chèque", "Virement", "Virement permanent", "Carte", "HelloAsso"], lien_paiement: "", iban: "",
    modele_relance: "Assalamou alaykoum {prenom}. La cotisation {periode} de {structure} est ouverte : chacun donne selon ses moyens. {lien}Merci pour votre soutien.", signature: "" };

  const err = (e) => { if (e) throw new Error(traduire(e.message || String(e))); };
  const traduire = (m) => /adherents_tel_check/.test(m) ? "Téléphone invalide (10 chiffres, ou +indicatif pour l'étranger)."
    : /adherents_email_check/.test(m) ? "E-mail invalide." : /foreign key/.test(m) ? "Impossible : cet adhérent a des versements (désactivez-le plutôt)."
    : /montant_check/.test(m) ? "Montant invalide." : /date_paiement_check/.test(m) ? "Date dans le futur." : /row-level security|permission denied/.test(m) ? "Action non autorisée pour ce compte." : m;
  async function rpc(nom, args) { const { data, error } = await sb.rpc(nom, args); err(error); return data; }
  const msgOk = (m) => { if (m !== "ok") throw new Error(m); };
  async function toutLire(table, filtre) {
    const l = [];
    for (let de = 0; ; de += 1000) {
      let q = sb.from(table).select("*").range(de, de + 999); if (filtre) q = filtre(q);
      const { data, error } = await q; err(error); l.push(...data); if (data.length < 1000) return l;
    }
  }

  // ---------------------------------------------------------------- Mode démo
  const KEY = "cotisations_demo_v1";
  function charger() {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(KEY)); } catch (e) { d = null; }
    if (!d) { d = graine(); sauver(d); }
    return d;
  }
  function sauver(d) { localStorage.setItem(KEY, JSON.stringify(d)); }
  function graine() {
    const p = String(an), mc = new Date().getMonth() + 1;
    const ex = [["EXEMPLE", "Amina", "0600000001", "mensuel", 35, "Virement permanent", mc], ["EXEMPLE", "Youssef", "0600000002", "mensuel", 20, "Virement permanent", Math.max(0, mc - 2)],
      ["DÉMO", "Fatima", "0600000003", "annuel", 120, "Chèque", 1], ["DÉMO", "Karim", "0600000004", "libre", null, "Espèces", 0], ["TEST", "Nadia", "0600000005", "mensuel", 10, "HelloAsso", mc],
      ["TEST", "Ibrahim", "0600000006", "libre", null, "Espèces", 1], ["ESSAI", "Leïla", "0600000007", "mensuel", 50, "Virement permanent", Math.max(0, mc - 1)], ["ESSAI", "Omar", "0600000008", "annuel", 200, "Virement", 0]];
    const d = { structure: { ...STR_DEFAUT, nom: "Association (exemple)" }, comptes: [{ id: "moi", tel: "0600000000", nom: "Vous (démo)", admin: true, derniere_connexion: null }],
      adherents: [], engagements: [], cotisations: [], relances: [], n: 0, r: 0 };
    ex.forEach(([nom, prenom, tel, freq, mt, mode, nbm], i) => {
      const a = { id: uid(), numero: i + 1, nom, prenom, tel, email: "", adresse: "", code_postal: "", ville: "Ville A", date_adhesion: `${an - 2}-0${1 + (i % 9)}-15`, actif: true, note: "", cree_le: maintenant(), modifie_le: maintenant() };
      d.adherents.push(a);
      d.engagements.push({ id: uid(), adherent_id: a.id, periode: p, frequence: freq, montant: mt, mode, modifie_le: maintenant() });
      if (freq === "mensuel") for (let m = 1; m <= nbm; m++) d.cotisations.push(vers(d, a.id, p, m, mt, mode, `${an}-${String(m).padStart(2, "0")}-10`, "Banque"));
      else if (nbm) d.cotisations.push(vers(d, a.id, p, null, mt || 50, mode, `${an}-01-${String(10 + i).padStart(2, "0")}`, "Permanence du vendredi"));
    });
    return d;
  }
  function vers(d, adherent_id, periode, mois, montant, mode, date_paiement, recu_par, note = "") {
    return { id: uid(), adherent_id, periode, mois, montant: montant === null ? null : Number(montant), mode, date_paiement, recu_par, note, recu_numero: ++d.r, saisi_par: "moi", saisi_le: maintenant(), annule: false, annule_le: null, annule_par: null, annule_motif: "" };
  }
  // Identifiant de connexion : une adresse e-mail, ou un numéro (rangé en 06XXXXXXXX@cotisations.invalid)
  const identifiant = (v) => {
    v = String(v || "").trim();
    if (v.includes("@")) { if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) throw new Error("Adresse e-mail invalide."); return v.toLowerCase(); }
    const t = telNorm(v); if (!/^0\d{9}$/.test(t)) throw new Error("Indiquez une adresse e-mail ou un numéro de téléphone (10 chiffres).");
    return t + "@cotisations.invalid";
  };
  const telNorm = (t) => { let x = String(t || "").replace(/[^\d+]/g, ""); if (/^\+33\d{9}$/.test(x)) x = "0" + x.slice(3); if (/^33\d{9}$/.test(x)) x = "0" + x.slice(2); return x; };
  function verifAdh(p) {
    const a = { ...p, nom: String(p.nom || "").trim(), prenom: String(p.prenom || "").trim(), tel: telNorm(p.tel), email: String(p.email || "").trim().toLowerCase() };
    if (!a.nom) throw new Error("Le nom est obligatoire.");
    if (a.tel && !/^0\d{9}$/.test(a.tel) && !/^\+\d{8,15}$/.test(a.tel)) throw new Error("Téléphone invalide (10 chiffres, ou +indicatif pour l'étranger).");
    if (a.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(a.email)) throw new Error("E-mail invalide.");
    return a;
  }
  const CHAMPS_ADH = ["nom", "prenom", "tel", "email", "adresse", "code_postal", "ville", "date_adhesion", "actif", "note"];
  const garder = (p) => Object.fromEntries(Object.entries(p).filter(([k]) => CHAMPS_ADH.includes(k)));

  // ---------------------------------------------------------------- API
  const DB = {
    live, auj,
    async session() {
      if (!live) return sessionStorage.getItem("cotisations_demo_login") ? { user: { id: "moi" } } : null;
      const { data } = await sb.auth.getSession(); return data.session;
    },
    async signIn(tel, mdp) {
      const email = identifiant(tel);
      if (!live) { sessionStorage.setItem("cotisations_demo_login", "1"); return; }
      const { error } = await sb.auth.signInWithPassword({ email, password: mdp });
      if (error) throw new Error(/invalid/i.test(error.message) ? "Identifiant ou mot de passe incorrect." : error.message);
    },
    async signOut() { if (!live) { sessionStorage.removeItem("cotisations_demo_login"); return; } await sb.auth.signOut(); },
    async besoinPremierCompte() { return live ? !!(await rpc("besoin_premier_compte")) : false; },
    async premierCompte(tel, nom, mdp) { msgOk(await rpc("premier_compte", { p_tel: tel, p_nom: nom, p_mdp: mdp })); },
    async moi() {
      if (!live) return { id: "moi", nom: "Vous (démo)", admin: true };
      const { data } = await sb.auth.getUser(); const u = data.user;
      return { id: u.id, nom: u.user_metadata?.nom || "", admin: !!(await rpc("est_admin")) };
    },

    // ---- Structure (marque blanche et réglages)
    async structure() {
      if (!live) return { ...STR_DEFAUT, ...charger().structure };
      const { data, error } = await sb.from("structure").select("*").eq("id", 1).maybeSingle(); err(error);
      return { ...STR_DEFAUT, ...(data || {}) };
    },
    async modifierStructure(p) {
      if (!live) {
        const d = charger();
        if (p.couleur && !/^#[0-9a-f]{6}$/i.test(p.couleur)) throw new Error("Couleur invalide.");
        if (p.periode_courante && !/^\d{4}(-\d{4})?$/.test(p.periode_courante)) throw new Error("Période invalide (ex. 2026-2027 ou 2026).");
        if (p.lien_paiement && !/^https:\/\//.test(p.lien_paiement)) throw new Error("Le lien de paiement doit commencer par https://");
        Object.assign(d.structure, p); sauver(d); return;
      }
      msgOk(await rpc("modifier_structure", { p }));
    },

    // ---- Comptes
    async responsables() { return live ? await rpc("liste_responsables") : charger().comptes; },
    async creerResponsable(tel, nom, mdp, admin) {
      if (!live) { const d = charger(); const t = identifiant(tel).replace("@cotisations.invalid", ""); if ((mdp || "").length < 8) throw new Error("Mot de passe trop court (8 caractères minimum).");
        if (d.comptes.some((c) => c.tel === t)) throw new Error("Cet identifiant a déjà un compte."); d.comptes.push({ id: uid(), tel: t, nom, admin: !!admin, derniere_connexion: null }); sauver(d); return; }
      msgOk(await rpc("creer_responsable", { p_tel: tel, p_nom: nom, p_mdp: mdp, p_admin: !!admin }));
    },
    async mdpResponsable(id, mdp) { if (!live) { if ((mdp || "").length < 8) throw new Error("Mot de passe trop court (8 caractères minimum)."); return; } msgOk(await rpc("changer_mdp_responsable", { p_id: id, p_mdp: mdp })); },
    async supprimerResponsable(id) {
      if (!live) { const d = charger(); if (id === "moi") throw new Error("Vous ne pouvez pas supprimer votre propre compte."); d.comptes = d.comptes.filter((c) => c.id !== id); sauver(d); return; }
      msgOk(await rpc("supprimer_responsable", { p_id: id }));
    },

    // ---- Tout ce qu'il faut pour une période (adhérents : tous)
    async charger(periode) {
      if (!live) { const d = charger(); return { adherents: d.adherents, engagements: d.engagements.filter((e) => e.periode === periode),
        cotisations: d.cotisations.filter((c) => c.periode === periode), relances: d.relances.filter((r) => r.periode === periode), periodes: [...new Set(d.engagements.map((e) => e.periode).concat(d.cotisations.map((c) => c.periode)))] }; }
      const [adherents, engagements, cotisations, relances] = await Promise.all([toutLire("adherents", (q) => q.order("nom").order("prenom")),
        toutLire("engagements", (q) => q.eq("periode", periode)), toutLire("cotisations", (q) => q.eq("periode", periode).order("date_paiement")),
        toutLire("relances", (q) => q.eq("periode", periode).order("le", { ascending: false }))]);
      const { data: pp } = await sb.from("engagements").select("periode").limit(1000);
      return { adherents, engagements, cotisations, relances, periodes: [...new Set((pp || []).map((x) => x.periode))] };
    },
    async historique(adherent_id) {
      if (!live) { const d = charger(); return { cotisations: d.cotisations.filter((c) => c.adherent_id === adherent_id), relances: d.relances.filter((r) => r.adherent_id === adherent_id) }; }
      const [c, r] = await Promise.all([toutLire("cotisations", (q) => q.eq("adherent_id", adherent_id).order("date_paiement", { ascending: false })), toutLire("relances", (q) => q.eq("adherent_id", adherent_id).order("le", { ascending: false }))]);
      return { cotisations: c, relances: r };
    },

    // ---- Adhérents
    async enregistrerAdherent(p, id) {
      const a = verifAdh(garder(p));
      if (!live) {
        const d = charger();
        if (id) { const x = d.adherents.find((y) => y.id === id); Object.assign(x, a, { modifie_le: maintenant() }); sauver(d); return x; }
        const x = { id: uid(), numero: Math.max(0, ...d.adherents.map((y) => y.numero)) + 1, email: "", adresse: "", code_postal: "", ville: "", date_adhesion: auj(), actif: true, note: "", ...a, cree_le: maintenant(), modifie_le: maintenant() };
        d.adherents.push(x); sauver(d); return x;
      }
      const q = id ? sb.from("adherents").update(a).eq("id", id) : sb.from("adherents").insert(a);
      const { data, error } = await q.select().single(); err(error); return data;
    },
    async supprimerAdherent(id) {
      if (!live) { const d = charger(); if (d.cotisations.some((c) => c.adherent_id === id)) throw new Error("Impossible : cet adhérent a des versements (désactivez-le plutôt).");
        d.adherents = d.adherents.filter((a) => a.id !== id); d.engagements = d.engagements.filter((e) => e.adherent_id !== id); d.relances = d.relances.filter((r) => r.adherent_id !== id); sauver(d); return; }
      const { error } = await sb.from("adherents").delete().eq("id", id); err(error);
    },
    // Import Excel : [{adherent:{…}, engagement:{frequence, montant, mode}|null}] ; renvoie {crees, erreurs:[{ligne, message}]}
    async importer(lignes, periode) {
      const r = { crees: 0, erreurs: [] };
      for (const [i, l] of lignes.entries()) {
        try { const a = await DB.enregistrerAdherent(l.adherent); if (l.engagement) await DB.engagement(a.id, periode, l.engagement); r.crees++; }
        catch (e) { r.erreurs.push({ ligne: i + 2, message: e.message }); }
      }
      return r;
    },

    // ---- Engagement (une ligne par adhérent et par période)
    async engagement(adherent_id, periode, { frequence, montant, mode }) {
      const e = { adherent_id, periode, frequence: frequence || "libre", montant: montant ? Number(montant) : null, mode: mode || "" };
      if (e.montant !== null && !(e.montant > 0)) throw new Error("Montant invalide.");
      if (!live) { const d = charger(); const x = d.engagements.find((y) => y.adherent_id === adherent_id && y.periode === periode);
        if (x) Object.assign(x, e, { modifie_le: maintenant() }); else d.engagements.push({ id: uid(), ...e, modifie_le: maintenant() }); sauver(d); return; }
      const { error } = await sb.from("engagements").upsert({ ...e, modifie_le: maintenant() }, { onConflict: "adherent_id,periode" }); err(error);
    },

    // ---- Versements
    async versement(p) {
      // Croix du tableau de saisie : montant vide permis (versé, montant non noté)
      const vide = p.croix && (p.montant === null || p.montant === undefined || p.montant === "");
      const montant = vide ? null : Number(String(p.montant).replace(",", "."));
      if (!vide && !(montant > 0)) throw new Error("Montant invalide.");
      if (!p.mode) throw new Error("Indiquez le mode de paiement.");
      if (p.date_paiement > auj()) throw new Error("Date dans le futur.");
      const v = { adherent_id: p.adherent_id, periode: p.periode, mois: p.mois ? Number(p.mois) : null, montant, mode: p.mode, date_paiement: p.date_paiement || auj(), recu_par: p.recu_par || "", note: p.note || "" };
      if (!live) { const d = charger(); const x = vers(d, v.adherent_id, v.periode, v.mois, v.montant, v.mode, v.date_paiement, v.recu_par, v.note); d.cotisations.push(x); sauver(d); return x; }
      const { data, error } = await sb.from("cotisations").insert(v).select().single(); err(error); return data;
    },
    async annuler(id, motif) {
      if (!live) { if (String(motif || "").trim().length < 3) throw new Error("Indiquez le motif de l'annulation."); const d = charger(); const x = d.cotisations.find((c) => c.id === id);
        if (!x || x.annule) throw new Error("Versement introuvable ou déjà annulé."); Object.assign(x, { annule: true, annule_le: maintenant(), annule_par: "moi", annule_motif: motif.trim() }); sauver(d); return; }
      msgOk(await rpc("annuler_cotisation", { p_id: id, p_motif: motif }));
    },
    async pointer(periode, mois, date, ids, recu_par) {
      if (!live) { const d = charger(); let n = 0;
        for (const e of d.engagements.filter((x) => x.periode === periode && x.frequence === "mensuel" && x.montant && ids.includes(x.adherent_id)))
          if (!d.cotisations.some((c) => c.adherent_id === e.adherent_id && c.periode === periode && c.mois === mois && !c.annule)) { d.cotisations.push(vers(d, e.adherent_id, periode, mois, e.montant, e.mode || "Virement", date || auj(), recu_par || "")); n++; }
        sauver(d); return n; }
      return await rpc("pointer_mois", { p_periode: periode, p_mois: mois, p_date: date || auj(), p_adherents: ids, p_recu_par: recu_par || "" });
    },

    // ---- Relances
    async relance(adherent_id, periode, canal, par_nom, note) {
      const r = { adherent_id, periode, canal, par_nom: par_nom || "", note: note || "" };
      if (!live) { const d = charger(); d.relances.unshift({ id: uid(), ...r, le: maintenant(), par: "moi" }); sauver(d); return; }
      const { error } = await sb.from("relances").insert(r); err(error);
    },

    // ---- Suggestion / bug : envoyée aux auteurs de l'outil (nom de la structure, type, texte ; jamais le nom de la personne)
    async suggestion(type, texte, structure) {
      const r = await fetch(SUGGESTION_URL, { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type, texte: String(texte).slice(0, 3900), structure: ("[Cotisations] " + (structure || "")).slice(0, 120) }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "envoi impossible");
    },
    resetDemo() { localStorage.removeItem(KEY); },
  };
  window.DB = DB;
})();
