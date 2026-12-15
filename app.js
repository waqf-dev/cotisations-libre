// Cotisations libre : appli des responsables (accueil, adhérents, grille mensuelle, pointage des virements, relances, comptes, structure).
(async function () {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const eur = (n) => Number(n || 0).toLocaleString("fr-FR", { style: "currency", currency: "EUR" });
  const dateFr = (d) => (d ? new Date(String(d).length === 10 ? d + "T12:00:00" : d).toLocaleDateString("fr-FR") : "");
  const quand = (d) => (d ? new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "short" }) : "");
  const nomA = (a) => [a.nom, a.prenom].filter(Boolean).join(" ");
  const main = $("#main");
  const C = window.COTIS;
  let STR = await window.MARQUE;
  let MOI = null, TAB = "accueil", PER = null, D = null, ETATS = [], FILTRE = "tous", RECH = "";

  // ---------------------------------------------------------------- Outils d'affichage
  const h = (html) => { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstElementChild; };
  const msg = (el, texte, ok) => { if (!el) return; el.innerHTML = ""; if (texte) { const d = h(`<div class="msg ${ok ? "ok" : "err"}"></div>`); d.textContent = texte; el.append(d); } };
  function feuille(html, large) {
    const fond = $("#sheet"), corps = $("#sheet-body");
    corps.style.maxWidth = large ? "860px" : "640px"; corps.innerHTML = html; fond.hidden = false;
    const fermer = () => { fond.hidden = true; corps.innerHTML = ""; };
    fond.onclick = (e) => { if (e.target === fond) fermer(); };
    $$("[data-fermer]", corps).forEach((b) => (b.onclick = fermer));
    return { corps, fermer };
  }
  function demander(question, bouton = "Confirmer", danger = true) {
    return new Promise((ok) => {
      const f = feuille(`<h2 style="font-size:18px">Confirmer</h2><p>${esc(question)}</p><div class="toolbar"><button class="btn" data-fermer>Retour</button><span class="grow"></span><button class="btn ${danger ? "danger" : "primary"}" id="dm-ok">${esc(bouton)}</button></div>`);
      $("#dm-ok", f.corps).onclick = () => { f.fermer(); ok(true); };
      $$("[data-fermer]", f.corps).forEach((b) => b.addEventListener("click", () => ok(false)));
    });
  }
  const BADGE = { ajour: "b-ok", attente: "b-manque", retard: "b-rouge", inactif: "b-gris" };
  const badge = (x) => `<span class="badge ${BADGE[x.etat]}">${esc(x.libelle)}</span>`;
  const engTxt = (e) => !e ? "Sans engagement" : e.frequence === "mensuel" ? (e.montant ? eur(e.montant) + " / mois" : "Mensuel") + (e.mode ? " · " + e.mode : "")
    : e.frequence === "annuel" ? (e.montant ? eur(e.montant) + " / an" : "Annuel") + (e.mode ? " · " + e.mode : "") : "Libre" + (e.mode ? " · " + e.mode : "");

  // ---------------------------------------------------------------- Connexion
  if (!DB.live) $("#demo").hidden = false;
  async function demarrer() {
    const s = await DB.session();
    if (!s) return ecranConnexion();
    MOI = await DB.moi();
    $("#login").hidden = true; $("#tabs").hidden = false; $("#logout").hidden = false; $("#per-bar").hidden = false;
    $('[data-tab="structure"]').hidden = !MOI.admin;
    PER = localStorage.getItem("cotisations_periode") || STR.periode_courante;
    await recharger();
    afficher(TAB);
  }
  async function ecranConnexion() {
    $("#login").hidden = false;
    const premier = await DB.besoinPremierCompte().catch(() => false);
    $("#login-titre").textContent = premier ? "Créer le compte administrateur" : "Connexion";
    $("#login-aide").hidden = !premier; $("#login-nom-zone").hidden = !premier;
    $("#login-btn").textContent = premier ? "Créer le compte" : "Se connecter";
    $("#login-form").onsubmit = async (e) => {
      e.preventDefault(); const m = $("#login-msg"); msg(m, "");
      try {
        if (premier) await DB.premierCompte($("#login-tel").value, $("#login-nom").value, $("#login-pw").value);
        await DB.signIn($("#login-tel").value, $("#login-pw").value);
        await demarrer();
      } catch (x) { msg(m, x.message); }
    };
  }
  $("#logout").onclick = async () => { await DB.signOut(); location.reload(); };

  // ---------------------------------------------------------------- Période et données
  async function recharger() {
    D = await DB.charger(PER);
    ETATS = C.etats(D, PER).sort((a, b) => nomA(a.a).localeCompare(nomA(b.a), "fr"));
    const per = [...new Set([STR.periode_courante, PER, ...D.periodes])].filter(Boolean).sort().reverse();
    $("#per-sel").innerHTML = per.map((p) => `<option value="${esc(p)}" ${p === PER ? "selected" : ""}>${esc(p)}${p === STR.periode_courante ? " (en cours)" : ""}</option>`).join("");
  }
  $("#per-sel").onchange = async (e) => { PER = e.target.value; localStorage.setItem("cotisations_periode", PER); await recharger(); afficher(TAB); };
  $("#per-autre").onclick = () => {
    const f = feuille(`<h2 style="font-size:18px">Autre période</h2><p class="small muted">Format : <b>2027</b> (année civile) ou <b>2027-2028</b> (septembre à août).</p>
      <input type="text" id="pa" placeholder="${esc(STR.periode_courante)}"><div id="pa-m"></div><div class="toolbar"><button class="btn" data-fermer>Annuler</button><span class="grow"></span><button class="btn primary" id="pa-ok">Afficher</button></div>`);
    $("#pa-ok", f.corps).onclick = async () => { const v = $("#pa").value.trim(); if (!/^\d{4}(-\d{4})?$/.test(v)) return msg($("#pa-m"), "Période invalide.");
      PER = v; localStorage.setItem("cotisations_periode", PER); f.fermer(); await recharger(); afficher(TAB); };
  };

  // ---------------------------------------------------------------- Onglets
  $$("#tabs button").forEach((b) => (b.onclick = () => afficher(b.dataset.tab)));
  function afficher(t) {
    TAB = t; $$("#tabs button").forEach((b) => b.classList.toggle("on", b.dataset.tab === t));
    ({ accueil: rAccueil, tableau: rTableau, adherents: rAdherents, grille: rGrille, pointage: rPointage, relances: rRelances, resp: rResp, structure: rStructure })[t]();
  }

  // ---------------------------------------------------------------- Accueil
  function rAccueil() {
    const actifs = ETATS.filter((x) => x.etat !== "inactif"), ok = actifs.filter((x) => x.etat === "ajour"), ret = actifs.filter((x) => x.etat === "retard"), att = actifs.filter((x) => x.etat === "attente");
    const V = D.cotisations.filter((c) => !c.annule), total = V.reduce((s, c) => s + Number(c.montant), 0);
    const modes = new Map(); for (const c of V) modes.set(c.mode, (modes.get(c.mode) || 0) + Number(c.montant));
    const mens = D.engagements.filter((e) => e.frequence === "mensuel" && e.montant).reduce((s, e) => s + Number(e.montant), 0);
    const ecoul = C.moisEcoules(PER).map((x) => x.mois);
    const parMois = C.moisDe(PER).map((m) => ({ m, v: V.filter((c) => (c.mois || new Date(c.date_paiement + "T12:00:00").getMonth() + 1) === m.mois).reduce((s, c) => s + Number(c.montant), 0) }));
    const max = Math.max(1, ...parMois.map((x) => x.v));
    main.innerHTML = `${encadreManquants()}<div class="tuiles">
      <button class="tuile" data-f="tous"><div class="tu-l">Adhérents actifs</div><div class="tu-v">${actifs.length}</div><div class="tu-h">${ETATS.length - actifs.length} inactif(s)</div></button>
      <button class="tuile" data-f="ajour"><div class="tu-l">À jour</div><div class="tu-v" style="color:var(--vert)">${ok.length}</div><div class="tu-h">${actifs.length ? Math.round(ok.length / actifs.length * 100) : 0} % des actifs</div></button>
      <button class="tuile" data-f="relancer"><div class="tu-l">À relancer</div><div class="tu-v" style="color:var(--rouge)">${ret.length + att.length}</div><div class="tu-h">${ret.length} en retard · ${att.length} en attente</div></button>
      <div class="tuile"><div class="tu-l">Encaissé sur ${esc(PER)}</div><div class="tu-v">${eur(total)}</div><div class="tu-h">${V.length} versement(s)</div></div>
      <div class="tuile"><div class="tu-l">Engagements mensuels</div><div class="tu-v">${eur(mens)}</div><div class="tu-h">par mois · ${D.engagements.filter((e) => e.frequence === "mensuel").length} adhérent(s)</div></div>
      <div class="tuile"><div class="tu-l">Reste attendu</div><div class="tu-v" style="color:var(--or)">${eur(actifs.reduce((s, x) => s + x.du, 0))}</div><div class="tu-h">mois écoulés non versés + annuels incomplets</div></div></div>
      <div class="row2"><div class="card"><h3 style="font-size:16px;margin-bottom:8px">Encaissé par mois</h3>
        ${parMois.map((x) => `<div style="display:grid;grid-template-columns:52px 1fr 90px;gap:8px;align-items:center;font-size:14px;margin:4px 0"><span class="${ecoul.includes(x.m.mois) ? "" : "muted"}">${C.nomMois(x.m.mois)}</span>
          <span style="height:12px;border-radius:6px;background:var(--vert);width:${Math.max(1, x.v / max * 100)}%;opacity:${x.v ? 1 : .15}"></span><span class="num" style="text-align:right">${x.v ? eur(x.v) : ""}</span></div>`).join("")}</div>
      <div class="card"><h3 style="font-size:16px;margin-bottom:8px">Par mode de paiement</h3>
        ${[...modes.entries()].sort((a, b) => b[1] - a[1]).map(([m, v]) => `<div class="toolbar" style="margin:6px 0"><span class="grow">${esc(m)}</span><b>${eur(v)}</b></div>`).join("") || '<p class="muted">Aucun versement.</p>'}
        <div class="toolbar"><button class="btn primary" id="go-pointage">Pointer les virements du mois</button><button class="btn" id="go-rel">Relancer (${ret.length + att.length})</button></div></div></div>`;
    $$("[data-f]").forEach((b) => (b.onclick = () => { FILTRE = b.dataset.f; afficher("adherents"); }));
    brancherManquants();
    $("#go-pointage").onclick = () => afficher("pointage"); $("#go-rel").onclick = () => afficher("relances");
  }

  // ---------------------------------------------------------------- Adhérents
  function rAdherents() {
    main.innerHTML = `${encadreManquants()}<div class="toolbar"><input type="search" id="rech" placeholder="Rechercher un nom, un téléphone, une ville…" value="${esc(RECH)}" style="max-width:340px">
      <div class="choix" id="filtres">${[["tous", "Tous"], ["ajour", "À jour"], ["relancer", "À relancer"], ["inactif", "Inactifs"]].map(([k, l]) => `<button data-f="${k}" class="${FILTRE === k ? "on" : ""}">${l}</button>`).join("")}</div>
      <span class="grow"></span><button class="btn" id="imp">Importer (Excel)</button><button class="btn" id="exp">Exporter (Excel)</button><button class="btn primary ajout-haut" id="nouv">＋ Adhérent</button></div>
      <div class="tbl-wrap"><table class="t pile"><thead><tr><th>N°</th><th>Nom</th><th>Téléphone</th><th>Engagement</th><th class="num">Versé ${esc(PER)}</th><th>Dernier versement</th><th>État</th><th>Relance</th></tr></thead><tbody id="lst"></tbody></table></div>
      <p class="small muted" id="nb"></p>`;
    const dessiner = () => {
      const q = RECH.toLowerCase();
      const l = ETATS.filter((x) => (FILTRE === "tous" ? x.etat !== "inactif" : FILTRE === "relancer" ? ["retard", "attente"].includes(x.etat) : x.etat === FILTRE)
        && (!q || `${nomA(x.a)} ${x.a.tel} ${x.a.ville} ${x.a.email}`.toLowerCase().includes(q)));
      $("#lst").innerHTML = l.map((x) => { const d = x.verses.slice().sort((a, b) => b.date_paiement.localeCompare(a.date_paiement))[0];
        return `<tr class="clic" data-id="${x.a.id}"><td data-label="N°">${x.a.numero}</td><td data-label="Nom"><b>${esc(x.a.nom)}</b> ${esc(x.a.prenom)} ${icoTel(x)}</td><td data-label="Téléphone">${esc(x.a.tel)}</td>
          <td data-label="Engagement" class="small">${esc(engTxt(x.e))}</td><td data-label="Versé" class="num">${x.total ? eur(x.total) : "—"}</td>
          <td data-label="Dernier" class="small">${d ? `${dateFr(d.date_paiement)} · ${esc(d.mode)}${d.recu_par ? " · " + esc(d.recu_par) : ""}` : "—"}</td><td data-label="État">${badge(x)}</td>
          <td data-label="Relance" class="small muted">${x.relance ? "le " + quand(x.relance.le) : ""}</td></tr>`; }).join("") || `<tr><td colspan="8" class="empty">Aucun adhérent.</td></tr>`;
      $("#nb").textContent = `${l.length} adhérent(s) affiché(s). Aucun montant n'est imposé : l'engagement sert seulement à repérer les mois manquants.`;
      $$("#lst tr[data-id]").forEach((tr) => (tr.onclick = () => fiche(tr.dataset.id)));
      brancherTel($("#lst"));
    };
    $("#rech").oninput = (e) => { RECH = e.target.value; dessiner(); };
    $$("#filtres button").forEach((b) => (b.onclick = () => { FILTRE = b.dataset.f; $$("#filtres button").forEach((x) => x.classList.toggle("on", x === b)); dessiner(); }));
    $("#nouv").onclick = () => formAdherent(null); $("#exp").onclick = exporter; $("#imp").onclick = importer; brancherManquants();
    dessiner();
  }

  function formAdherent(a) {
    const x = ETATS.find((y) => y.a.id === a?.id), e = x?.e;
    const f = feuille(`<h2 style="font-size:18px">${a ? "Modifier " + esc(nomA(a)) : "Nouvel adhérent"}</h2>
      <div class="row2"><div><label class="f">Nom *</label><input type="text" id="fa-nom" value="${esc(a?.nom)}" maxlength="80"></div><div><label class="f">Prénom</label><input type="text" id="fa-prenom" value="${esc(a?.prenom)}" maxlength="80"></div>
      <div><label class="f">Téléphone</label><input type="tel" id="fa-tel" value="${esc(a?.tel)}" placeholder="06 …"></div><div><label class="f">E-mail</label><input type="email" id="fa-email" value="${esc(a?.email)}"></div></div>
      <label class="f">Adresse</label><input type="text" id="fa-adresse" value="${esc(a?.adresse)}" maxlength="200">
      <div class="row2"><div><label class="f">Code postal</label><input type="text" id="fa-cp" value="${esc(a?.code_postal)}" maxlength="10"></div><div><label class="f">Ville</label><input type="text" id="fa-ville" value="${esc(a?.ville)}" maxlength="80"></div>
      <div><label class="f">Date d'adhésion</label><input type="date" id="fa-date" value="${esc(a?.date_adhesion || DB.auj())}"></div><div><label class="f">Statut</label><select id="fa-actif"><option value="1">Actif</option><option value="0" ${a && !a.actif ? "selected" : ""}>Inactif (ne plus relancer)</option></select></div></div>
      <h3 style="font-size:15px;margin-top:16px">Engagement ${esc(PER)} <span class="small muted">(facultatif)</span></h3>
      <div class="row2"><div><label class="f">Rythme</label><select id="fa-freq"><option value="libre">Libre (quand il veut)</option><option value="mensuel" ${e?.frequence === "mensuel" ? "selected" : ""}>Mensuel</option><option value="annuel" ${e?.frequence === "annuel" ? "selected" : ""}>Annuel</option></select></div>
      <div><label class="f">Montant (€, par mois si mensuel)</label><input type="number" id="fa-mt" min="0" step="0.01" value="${esc(e?.montant ?? "")}" placeholder="${esc(STR.montant_indicatif ?? "")}"></div>
      <div><label class="f">Mode habituel</label><select id="fa-mode"><option value="">—</option>${STR.modes.map((m) => `<option ${e?.mode === m ? "selected" : ""}>${esc(m)}</option>`).join("")}</select></div></div>
      <label class="f">Note</label><textarea id="fa-note" rows="2" maxlength="1000">${esc(a?.note)}</textarea>
      <p class="small muted">Aucune donnée sur la pratique religieuse n'est demandée.</p><div id="fa-m"></div>
      <div class="fiche-pied">${a && MOI.admin ? '<button class="btn danger" id="fa-suppr">Supprimer</button>' : ""}<span class="grow"></span><button class="btn" data-fermer>Annuler</button><button class="btn primary" id="fa-ok">Enregistrer</button></div>`);
    $("#fa-ok", f.corps).onclick = async () => {
      try {
        const n = await DB.enregistrerAdherent({ nom: $("#fa-nom").value.toUpperCase(), prenom: $("#fa-prenom").value, tel: $("#fa-tel").value, email: $("#fa-email").value, adresse: $("#fa-adresse").value,
          code_postal: $("#fa-cp").value, ville: $("#fa-ville").value, date_adhesion: $("#fa-date").value || DB.auj(), actif: $("#fa-actif").value === "1", note: $("#fa-note").value }, a?.id);
        const fr = $("#fa-freq").value, mt = $("#fa-mt").value, mo = $("#fa-mode").value;
        if (e || fr !== "libre" || mt || mo) await DB.engagement(n.id, PER, { frequence: fr, montant: mt || null, mode: mo });
        f.fermer(); await recharger(); afficher(TAB); fiche(n.id);
      } catch (x) { msg($("#fa-m"), x.message); }
    };
    const s = $("#fa-suppr", f.corps); if (s) s.onclick = async () => { if (await demander(`Supprimer définitivement ${nomA(a)} ? Impossible s'il a des versements (mettez-le plutôt « inactif »).`, "Supprimer")) { try { await DB.supprimerAdherent(a.id); await recharger(); afficher(TAB); } catch (x) { alerte(x.message); } } };
  }
  const alerte = (t) => feuille(`<div class="msg err">${esc(t)}</div><div class="toolbar"><span class="grow"></span><button class="btn" data-fermer>Fermer</button></div>`);

  async function fiche(id) {
    const x = ETATS.find((y) => y.a.id === id); if (!x) return; const a = x.a;
    const H = await DB.historique(id);
    const moisP = C.moisDe(PER), ecoul = C.moisEcoules(PER).map((m) => m.mois);
    const f = feuille(`<div class="toolbar" style="margin-top:0"><div class="grow"><h2 style="font-size:20px">${esc(nomA(a))}</h2><div class="small muted">N° ${a.numero} · ${esc(a.tel || "pas de téléphone")}${a.email ? " · " + esc(a.email) : ""}${a.ville ? " · " + esc(a.ville) : ""} · adhérent depuis ${dateFr(a.date_adhesion)}</div></div>${badge(x)}</div>
      <p class="small"><b>Engagement ${esc(PER)} :</b> ${esc(engTxt(x.e))} · versé ${eur(x.total)}${x.du ? ` · <span style="color:var(--rouge)">reste attendu ${eur(x.du)}</span>` : ""}</p>
      ${x.e?.frequence === "mensuel" ? `<div style="display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:4px;margin:8px 0">${moisP.map((m) => { const p = x.moisPayes.has(m.mois), d = ecoul.includes(m.mois);
        return `<div title="${C.nomMois(m.mois)} ${m.an}" style="text-align:center;font-size:12px;padding:6px 0;border-radius:6px;background:${p ? "var(--vert)" : d ? "var(--rouge-c)" : "#f1f0ec"};color:${p ? "#fff" : d ? "var(--rouge)" : "var(--gris)"}">${C.nomMois(m.mois)}</div>`; }).join("")}</div>` : ""}
      <div class="toolbar"><button class="btn primary" id="fi-v">＋ Versement</button><button class="btn" id="fi-r">Relancer</button><button class="btn" id="fi-m">Modifier la fiche</button></div>
      <h3 style="font-size:15px;margin-top:10px">Versements</h3>
      <div class="tbl-wrap"><table class="t"><thead><tr><th>Date</th><th>Période</th><th class="num">Montant</th><th>Mode</th><th>Reçu par</th><th></th></tr></thead><tbody>
      ${H.cotisations.sort((p, q) => q.date_paiement.localeCompare(p.date_paiement)).map((c) => `<tr style="${c.annule ? "text-decoration:line-through;color:var(--gris)" : ""}" title="${c.annule ? "Annulé : " + esc(c.annule_motif) : esc(c.note)}">
        <td>${dateFr(c.date_paiement)}</td><td>${esc(c.periode)}${c.mois ? " · " + C.nomMois(c.mois) : ""}</td><td class="num">${eur(c.montant)}</td><td>${esc(c.mode)}</td><td>${esc(c.recu_par)}</td>
        <td style="text-align:right;white-space:nowrap">${c.annule ? '<span class="small">annulé</span>' : `<button class="btn sm" data-recu="${c.id}">Reçu</button> <button class="btn sm danger" data-ann="${c.id}">Annuler</button>`}</td></tr>`).join("") || '<tr><td colspan="6" class="muted">Aucun versement.</td></tr>'}</tbody></table></div>
      <h3 style="font-size:15px;margin-top:14px">Relances</h3>
      <p class="small">${H.relances.map((r) => `${quand(r.le)} : ${esc(CANAUX[r.canal] || r.canal)}${r.par_nom ? " (" + esc(r.par_nom) + ")" : ""}${r.periode !== PER ? " · " + esc(r.periode) : ""}`).join("<br>") || '<span class="muted">Aucune relance.</span>'}</p>
      ${a.note ? `<p class="small"><b>Note :</b> ${esc(a.note)}</p>` : ""}
      <div class="fiche-pied"><span class="grow"></span><button class="btn" data-fermer>Fermer</button></div>`, true);
    $("#fi-v", f.corps).onclick = () => formVersement(x);
    $("#fi-r", f.corps).onclick = () => relancer([x]);
    $("#fi-m", f.corps).onclick = () => formAdherent(a);
    $$("[data-recu]", f.corps).forEach((b) => (b.onclick = () => recu(a, H.cotisations.find((c) => c.id === b.dataset.recu))));
    $$("[data-ann]", f.corps).forEach((b) => (b.onclick = () => {
      const g = feuille(`<h2 style="font-size:18px">Annuler ce versement</h2><p class="small muted">Le versement reste visible, barré, avec le motif. Il ne compte plus dans les totaux.</p><label class="f">Motif *</label><input type="text" id="an-m" maxlength="300" placeholder="ex. saisi en double">
        <div id="an-e"></div><div class="toolbar"><button class="btn" data-fermer>Retour</button><span class="grow"></span><button class="btn danger" id="an-ok">Annuler le versement</button></div>`);
      $("#an-ok", g.corps).onclick = async () => { try { await DB.annuler(b.dataset.ann, $("#an-m").value); g.fermer(); await recharger(); afficher(TAB); fiche(id); } catch (e) { msg($("#an-e"), e.message); } };
    }));
  }

  function formVersement(x) {
    const e = x.e, ecoul = C.moisEcoules(PER).map((m) => m.mois), libre = C.moisDe(PER).filter((m) => !x.moisPayes.has(m.mois));
    const premier = (e?.frequence === "mensuel" ? libre.find((m) => ecoul.includes(m.mois)) || libre[0] : null);
    const f = feuille(`<h2 style="font-size:18px">Versement de ${esc(nomA(x.a))}</h2>
      <div class="row2"><div><label class="f">Montant (€) *</label><input type="number" id="v-mt" min="0.01" step="0.01" value="${esc(e?.montant ?? "")}"></div>
      <div><label class="f">Date</label><input type="date" id="v-d" value="${DB.auj()}" max="${DB.auj()}"></div>
      <div><label class="f">Mode *</label><select id="v-mode">${STR.modes.map((m) => `<option ${e?.mode === m ? "selected" : ""}>${esc(m)}</option>`).join("")}</select></div>
      <div><label class="f">Reçu par</label><input type="text" id="v-par" maxlength="80" value="${esc(localStorage.getItem("cotisations_recu_par") || MOI.nom)}"></div>
      <div><label class="f">Mois couvert</label><select id="v-mois"><option value="">— (cotisation non mensuelle)</option>${C.moisDe(PER).map((m) => `<option value="${m.mois}" ${premier && premier.mois === m.mois ? "selected" : ""}>${C.nomMois(m.mois)} ${m.an}${x.moisPayes.has(m.mois) ? " (déjà versé)" : ""}</option>`).join("")}</select></div>
      <div><label class="f">Plusieurs mois d'un coup ?</label><select id="v-nb">${[1, 2, 3, 4, 6, 12].map((n) => `<option value="${n}">${n === 1 ? "Non" : n + " mois consécutifs"}</option>`).join("")}</select></div></div>
      <label class="f">Note</label><input type="text" id="v-note" maxlength="300" placeholder="ex. n° de chèque">
      <div id="v-m"></div><div class="fiche-pied"><span class="grow"></span><button class="btn" data-fermer>Annuler</button><button class="btn primary" id="v-ok">Enregistrer</button></div>`);
    $("#v-ok", f.corps).onclick = async () => {
      try {
        const nb = +$("#v-nb").value, m0 = $("#v-mois").value, ordre = C.moisDe(PER).map((m) => m.mois), i0 = ordre.indexOf(+m0);
        if (nb > 1 && !m0) throw new Error("Choisissez le premier mois couvert.");
        const mois = nb > 1 ? ordre.slice(i0, i0 + nb) : [m0 || null];
        if (nb > 1 && mois.length < nb) throw new Error("Pas assez de mois restants dans la période.");
        const mt = Number(String($("#v-mt").value).replace(",", "."));
        localStorage.setItem("cotisations_recu_par", $("#v-par").value);
        for (const m of mois) await DB.versement({ adherent_id: x.a.id, periode: PER, mois: m, montant: mt, mode: $("#v-mode").value, date_paiement: $("#v-d").value, recu_par: $("#v-par").value, note: $("#v-note").value });
        f.fermer(); await recharger(); afficher(TAB); fiche(x.a.id);
      } catch (z) { msg($("#v-m"), z.message); }
    };
  }

  // Reçu simple (non fiscal), à imprimer ou enregistrer en PDF
  function recu(a, c) {
    const z = $("#print-zone");
    z.innerHTML = `<div class="recu"><div class="recu-h"><b>${esc(STR.nom)}</b>${STR.ville ? "<br>" + esc(STR.ville) : ""}${STR.contact ? "<br>" + esc(STR.contact) : ""}</div>
      <h2>Reçu de cotisation n° ${c.recu_numero}</h2>
      <p>Reçu de <b>${esc(nomA(a))}</b>${a.adresse ? ", " + esc(a.adresse) + " " + esc(a.code_postal) + " " + esc(a.ville) : ""}</p>
      <p>${c.montant ? `la somme de <b>${eur(c.montant)}</b>` : "un versement"} au titre de la cotisation <b>${esc(c.periode)}</b>${c.mois ? " (" + C.nomMois(c.mois) + ")" : ""}, réglée le ${dateFr(c.date_paiement)} par ${esc(c.mode).toLowerCase()}.</p>
      <p>Reçu par : ${esc(c.recu_par || "—")}</p><p style="margin-top:28px">Fait le ${dateFr(DB.auj())}${STR.signature ? "<br>" + esc(STR.signature) : ""}</p>
      <p class="recu-n">Reçu simple : il ne vaut pas reçu fiscal (Cerfa).</p></div>`;
    document.body.classList.add("printing"); window.print(); setTimeout(() => document.body.classList.remove("printing"), 500);
  }

  // ---------------------------------------------------------------- Tableau de saisie (comme une feuille Excel)
  // Une ligne par adhérent (colonne A), une colonne par mois (ligne 1). Dans chaque case : ✗ = espèces (une croix, sans montant),
  // VM = virement mensuel (permanent : montant de l'engagement s'il est connu), V = virement, C = chèque.
  // Clic sur une case (ou flèches + touches X, M, V, C, Suppr) : enregistré aussitôt. Changer ou effacer une case annule
  // le versement précédent avec un motif (rien n'est effacé de l'historique).
  const CASES = [
    { k: "x", s: "✗", mode: "Espèces", t: "Croix (espèces)" },
    { k: "m", s: "VM", mode: "Virement permanent", t: "Virement mensuel" },
    { k: "v", s: "V", mode: "Virement", t: "Virement" },
    { k: "c", s: "C", mode: "Chèque", t: "Chèque" },
  ];
  const AUTRES = { "Carte": "CB", "HelloAsso": "HA" };
  const symbole = (mode) => (CASES.find((x) => x.mode === mode) || { s: AUTRES[mode] || String(mode || "?").slice(0, 2) }).s;
  function rTableau() {
    const mp = C.moisDe(PER);
    const l = ETATS.filter((x) => x.etat !== "inactif" || x.verses.length);
    const cel = (x, m) => x.verses.filter((c) => c.mois === m);
    const bulle = (vs) => vs.map((c) => `${c.mode}${c.montant ? " " + eur(c.montant) : ""} · ${dateFr(c.date_paiement)}${c.recu_par ? " · " + c.recu_par : ""}${c.note && c.note !== "Tableau" ? " · " + c.note : ""}`).join("\n");
    const aVerifier = (c) => /à vérifier/i.test(c.note || "");
    main.innerHTML = `${encadreManquants()}<div class="toolbar"><p class="small muted grow" style="margin:0">Cliquez une case pour la remplir :
        <b>✗</b> espèces (croix), <b>VM</b> virement mensuel, <b>V</b> virement, <b>C</b> chèque. Au clavier : flèches, puis X, M, V, C ou Suppr.
        Case <span class="g-ver" style="padding:0 4px">rouge</span> = à vérifier : rechoisissez le même code pour la confirmer.
        Enregistré aussitôt ; une case changée ou effacée reste dans l'historique de l'adhérent (versement annulé).</p>
        <button class="btn" id="t-exp">Exporter (Excel)</button></div>
      <div class="tbl-wrap" style="max-height:72vh;overflow:auto"><table class="t grille tableau" id="tab"><thead><tr><th></th>${mp.map((m) => `<th class="num">${C.nomMois(m.mois)}<br><span class="small muted">${m.an}</span></th>`).join("")}</tr></thead><tbody>
      ${l.map((x, i) => `<tr><th><a href="#" data-id="${x.a.id}">${esc(nomA(x.a))}</a> ${icoTel(x)}</th>${mp.map((m, j) => { const vs = cel(x, m.mois);
        return `<td class="num g c-saisie ${vs.some(aVerifier) ? "g-ver" : vs.length ? "g-ok" : ""}" tabindex="-1" data-i="${i}" data-j="${j}" title="${esc(bulle(vs))}">${vs.map((c) => esc(symbole(c.mode))).join(" ")}</td>`; }).join("")}</tr>`).join("")}</tbody>
      <tfoot><tr><th>Nombre</th>${mp.map((m) => `<td class="num">${l.filter((x) => cel(x, m.mois).length).length || ""}</td>`).join("")}</tr></tfoot></table></div>`;
    $$("a[data-id]").forEach((a) => (a.onclick = (e) => { e.preventDefault(); fiche(a.dataset.id); }));
    brancherTel($("#tab")); brancherManquants();
    const td = (i, j) => $(`#tab td[data-i="${i}"][data-j="${j}"]`);
    const garder = (i, j) => sessionStorage.setItem("cotisations_case", JSON.stringify([i, j]));
    // Remplit (ou efface) une case
    async function poser(i, j, choix) {
      const x = l[i], m = mp[j], vs = cel(x, m.mois), el = td(i, j);
      // Même choix sur une case rouge « à vérifier » : la confirme (réenregistrée sans la mention, même montant et date)
      const conf = !!choix && vs.length === 1 && vs[0].mode === choix.mode && aVerifier(vs[0]);
      if (choix && vs.length === 1 && vs[0].mode === choix.mode && !conf) return;
      if (!choix && !vs.length) return;
      el.classList.add("c-enr");
      try {
        for (const c of vs) await DB.annuler(c.id, conf ? "Vérifié dans le tableau" : choix ? "Modifié dans le tableau" : "Retiré dans le tableau");
        if (choix) {
          // Date : aujourd'hui pour le mois en cours, sinon le 15 du mois couvert (mois passé saisi après coup)
          const mm = String(m.mois).padStart(2, "0"), finM = `${m.an}-${mm}-${String(new Date(m.an, m.mois, 0).getDate()).padStart(2, "0")}`;
          const date = DB.auj() <= finM ? DB.auj() : `${m.an}-${mm}-15`;
          const men = conf ? vs[0].montant : choix.k === "m" && x.e && x.e.frequence === "mensuel" && x.e.montant ? x.e.montant : null;
          await DB.versement({ adherent_id: x.a.id, periode: PER, mois: m.mois, montant: men, croix: true, mode: choix.mode, date_paiement: conf ? vs[0].date_paiement : date, recu_par: "", note: conf ? "Tableau (vérifié)" : "Tableau" });
        }
        garder(i, j); await recharger(); afficher("tableau");
      } catch (e) { el.classList.remove("c-enr"); feuille(`<h2 style="font-size:18px">Case non enregistrée</h2><p>${esc(e.message)}</p><div class="toolbar"><span class="grow"></span><button class="btn primary" data-fermer>OK</button></div>`); }
    }
    function menu(el) {
      $("#c-menu")?.remove();
      const i = +el.dataset.i, j = +el.dataset.j, r = el.getBoundingClientRect(), d = document.createElement("div");
      d.id = "c-menu"; d.className = "c-menu";
      d.innerHTML = `<div class="small muted" style="padding:2px 6px 6px">${esc(nomA(l[i].a))} · ${C.nomMois(mp[j].mois)} ${mp[j].an}</div>
        ${CASES.map((c) => `<button data-k="${c.k}"><b>${c.s}</b> ${c.t}</button>`).join("")}<button data-k="del" class="danger">Effacer la case</button>`;
      document.body.append(d);
      d.style.left = Math.min(r.left, innerWidth - d.offsetWidth - 8) + "px"; d.style.top = (r.bottom + d.offsetHeight > innerHeight ? r.top - d.offsetHeight : r.bottom) + "px";
      $$("button", d).forEach((b) => (b.onclick = () => { d.remove(); poser(i, j, CASES.find((c) => c.k === b.dataset.k) || null); }));
      setTimeout(() => document.addEventListener("mousedown", function f(e) { if (!d.contains(e.target)) { d.remove(); document.removeEventListener("mousedown", f); } }), 0);
    }
    $$("#tab td.c-saisie").forEach((el) => {
      el.onclick = () => { el.focus(); menu(el); };
      el.onkeydown = (e) => {
        const i = +el.dataset.i, j = +el.dataset.j, dep = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
        if (dep) { e.preventDefault(); $("#c-menu")?.remove(); const n = td(i + dep[0], j + dep[1]); if (n) { n.focus(); garder(i + dep[0], j + dep[1]); } return; }
        const c = CASES.find((x) => x.k === e.key.toLowerCase());
        if (c) { e.preventDefault(); $("#c-menu")?.remove(); poser(i, j, c); }
        else if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); $("#c-menu")?.remove(); poser(i, j, null); }
        else if (e.key === "Enter") { e.preventDefault(); menu(el); }
      };
    });
    try { const [i, j] = JSON.parse(sessionStorage.getItem("cotisations_case") || "null") || []; const el = i !== undefined && td(i, j); if (el) { el.focus({ preventScroll: false }); } } catch (e) { /* aucune case */ }
    $("#t-exp").onclick = () => {
      const lignes = l.map((x) => ({ "": nomA(x.a), ...Object.fromEntries(mp.map((m) => [C.nomMois(m.mois) + " " + m.an, cel(x, m.mois).map((c) => symbole(c.mode)).join(" ")])) }));
      const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(lignes), "Tableau " + PER); XLSX.writeFile(wb, `Cotisations_tableau_${PER}.xlsx`);
    };
  }

  // ---------------------------------------------------------------- Grille mensuelle
  function rGrille() {
    const mp = C.moisDe(PER), ecoul = C.moisEcoules(PER).map((m) => m.mois);
    const l = ETATS.filter((x) => x.etat !== "inactif");
    const somme = (m) => D.cotisations.filter((c) => !c.annule && c.mois === m).reduce((s, c) => s + Number(c.montant), 0);
    main.innerHTML = `<div class="toolbar"><p class="small muted grow" style="margin:0">Une ligne par adhérent, une colonne par mois (versements avec « mois couvert »). Vert = versé, rouge = mois écoulé non versé (engagement mensuel). Cliquez un nom pour la fiche.</p><button class="btn" id="g-exp">Exporter la grille (Excel)</button></div>
      <div class="tbl-wrap" style="max-height:70vh;overflow:auto"><table class="t grille"><thead><tr><th>Nom</th><th>Engagement</th>${mp.map((m) => `<th class="num">${C.nomMois(m.mois)}</th>`).join("")}<th class="num">Hors mois</th><th class="num">Total</th></tr></thead><tbody>
      ${l.map((x) => { const men = x.e?.frequence === "mensuel" && x.e.montant;
        return `<tr><td><a href="#" data-id="${x.a.id}">${esc(nomA(x.a))}</a></td><td class="small">${esc(engTxt(x.e))}</td>${mp.map((m) => { const v = x.verses.filter((c) => c.mois === m.mois).reduce((s, c) => s + Number(c.montant), 0);
          return `<td class="num g ${v ? "g-ok" : men && ecoul.includes(m.mois) ? "g-ko" : ""}">${v ? Math.round(v) : ""}</td>`; }).join("")}
          <td class="num">${(() => { const v = x.verses.filter((c) => !c.mois).reduce((s, c) => s + Number(c.montant), 0); return v ? Math.round(v) : ""; })()}</td><td class="num"><b>${x.total ? eur(x.total) : ""}</b></td></tr>`; }).join("")}</tbody>
      <tfoot><tr><td colspan="2">Total</td>${mp.map((m) => `<td class="num">${Math.round(somme(m.mois)) || ""}</td>`).join("")}<td class="num">${Math.round(D.cotisations.filter((c) => !c.annule && !c.mois).reduce((s, c) => s + Number(c.montant), 0)) || ""}</td><td class="num">${eur(D.cotisations.filter((c) => !c.annule).reduce((s, c) => s + Number(c.montant), 0))}</td></tr></tfoot></table></div>`;
    $$("a[data-id]").forEach((a) => (a.onclick = (e) => { e.preventDefault(); fiche(a.dataset.id); }));
    $("#g-exp").onclick = () => {
      const lignes = l.map((x) => ({ Nom: x.a.nom, "Prénom": x.a.prenom, Engagement: engTxt(x.e), ...Object.fromEntries(mp.map((m) => [C.nomMois(m.mois) + " " + m.an, x.verses.filter((c) => c.mois === m.mois).reduce((s, c) => s + Number(c.montant), 0) || ""])), Total: x.total }));
      const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(lignes), "Grille " + PER); XLSX.writeFile(wb, `Cotisations_grille_${PER}.xlsx`);
    };
  }

  // ---------------------------------------------------------------- Pointage mensuel des virements
  function rPointage() {
    const ecoul = C.moisEcoules(PER), mp = C.moisDe(PER);
    const def = (ecoul[ecoul.length - 1] || mp[0]).mois;
    main.innerHTML = `<div class="card"><h2 style="font-size:18px">Pointer les virements du mois</h2>
      <p class="small muted">Avec le relevé de banque sous les yeux : tout est coché, décochez ceux qui ne sont pas arrivés, puis enregistrez. Chaque versement reprend le montant et le mode de l'engagement mensuel. Les mois déjà versés ne sont pas doublés.</p>
      <div class="toolbar"><label>Mois <select id="p-mois" style="width:auto">${mp.map((m) => `<option value="${m.mois}" ${m.mois === def ? "selected" : ""}>${C.nomMois(m.mois)} ${m.an}</option>`).join("")}</select></label>
      <label>Mode <select id="p-mode" style="width:auto"><option value="">Tous les modes</option>${[...new Set(D.engagements.filter((e) => e.frequence === "mensuel").map((e) => e.mode).filter(Boolean))].map((m) => `<option ${/virement/i.test(m) ? "selected" : ""}>${esc(m)}</option>`).join("")}</select></label>
      <label>Date <input type="date" id="p-date" value="${DB.auj()}" max="${DB.auj()}" style="width:auto"></label></div><div id="p-liste"></div></div>`;
    const dessiner = () => {
      const m = +$("#p-mois").value, mode = $("#p-mode").value;
      const l = ETATS.filter((x) => x.etat !== "inactif" && x.e?.frequence === "mensuel" && x.e.montant && (!mode || x.e.mode === mode));
      const faits = l.filter((x) => x.moisPayes.has(m)), aFaire = l.filter((x) => !x.moisPayes.has(m));
      $("#p-liste").innerHTML = `<div class="toolbar"><label class="check" style="margin:0"><input type="checkbox" id="p-tout" checked> Tout cocher</label><span class="grow"></span><span class="small muted">${aFaire.length} à pointer · ${faits.length} déjà enregistré(s)</span></div>
        <div class="tbl-wrap"><table class="t"><tbody>${aFaire.map((x) => `<tr><td style="width:40px"><input type="checkbox" class="p-c" value="${x.a.id}" checked style="width:20px;height:20px"></td><td><b>${esc(nomA(x.a))}</b></td><td class="small muted">${esc(x.e.mode)}</td><td class="num">${eur(x.e.montant)}</td></tr>`).join("")}
        ${faits.map((x) => `<tr style="opacity:.55"><td>✓</td><td>${esc(nomA(x.a))}</td><td class="small muted">déjà enregistré</td><td class="num">${eur(x.verses.filter((c) => c.mois === m).reduce((s, c) => s + Number(c.montant), 0))}</td></tr>`).join("")}
        ${l.length ? "" : '<tr><td class="muted">Aucun engagement mensuel pour ce mode. Renseignez l\'engagement sur la fiche des adhérents (ex. 35 € / mois, virement permanent).</td></tr>'}</tbody></table></div>
        <div id="p-m"></div><div class="toolbar"><span class="grow"></span><button class="btn primary" id="p-ok" ${aFaire.length ? "" : "disabled"}>Enregistrer les virements cochés</button></div>`;
      $("#p-tout").onchange = (e) => $$(".p-c").forEach((c) => (c.checked = e.target.checked));
      $("#p-ok").onclick = async () => {
        const ids = $$(".p-c").filter((c) => c.checked).map((c) => c.value); if (!ids.length) return msg($("#p-m"), "Rien de coché.");
        $("#p-ok").disabled = true;
        try { const n = await DB.pointer(PER, m, $("#p-date").value, ids, "Banque (pointage)"); await recharger(); dessiner(); msg($("#p-m"), `${n} versement(s) enregistré(s) pour ${C.nomMois(m)}.`, true); }
        catch (e) { $("#p-ok").disabled = false; msg($("#p-m"), e.message); }
      };
    };
    $("#p-mois").onchange = dessiner; $("#p-mode").onchange = dessiner; dessiner();
  }

  // ---------------------------------------------------------------- Téléphone à côté du prénom : rouge = à ajouter, vert = modifier ou relancer
  const SVG_TEL = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path fill="currentColor" d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1A17 17 0 0 1 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.3 0 .7-.2 1z"/></svg>';
  const icoTel = (x) => `<button type="button" class="ico-tel ${x.a.tel ? "ok" : "ko"}" data-tel="${x.a.id}" title="${x.a.tel ? esc(x.a.tel) + " : modifier ou relancer" : "Pas de téléphone : l'ajouter"}">${SVG_TEL}</button>`;
  function brancherTel(zone) {
    $$("[data-tel]", zone).forEach((b) => (b.onclick = (e) => { e.preventDefault(); e.stopPropagation(); menuTel(b.dataset.tel); }));
  }
  function menuTel(id) {
    const x = ETATS.find((y) => y.a.id === id); if (!x) return;
    if (!x.a.tel) return saisirTel(x);
    const r = aRelancer(x);
    const f = feuille(`<h2 style="font-size:18px">${esc(nomA(x.a))}</h2>
      <p style="font-size:18px;margin:4px 0 12px"><a href="tel:${esc(x.a.tel)}">${esc(x.a.tel.replace(/^(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/, "$1 $2 $3 $4 $5"))}</a></p>
      ${r.ok ? "" : `<div class="msg err">Relance impossible : ${esc(r.raison)}</div>`}
      <div class="toolbar"><button class="btn" id="mt-mod">Modifier le numéro</button><span class="grow"></span><button class="btn" data-fermer>Fermer</button>
      <button class="btn primary" id="mt-rel" ${r.ok ? "" : "disabled"}>Envoyer une relance</button></div>`);
    $("#mt-mod", f.corps).onclick = () => { f.fermer(); saisirTel(x); };
    $("#mt-rel", f.corps).onclick = () => { f.fermer(); relancer([x]); };
  }
  function saisirTel(x) {
    const f = feuille(`<h2 style="font-size:18px">${x.a.tel ? "Modifier le téléphone" : "Ajouter le téléphone"} de ${esc(nomA(x.a))}</h2>
      <label class="f">Téléphone</label><input type="tel" id="st-tel" value="${esc(x.a.tel)}" placeholder="06 12 34 56 78" inputmode="tel">
      <div id="st-m"></div><div class="toolbar"><button class="btn" data-fermer>Annuler</button><span class="grow"></span><button class="btn primary" id="st-ok">Enregistrer</button></div>`);
    const ok = async () => {
      try { await DB.enregistrerAdherent({ ...x.a, tel: $("#st-tel").value }, x.a.id); f.fermer(); await recharger(); afficher(TAB); }
      catch (e) { msg($("#st-m"), e.message); }
    };
    $("#st-ok", f.corps).onclick = ok; $("#st-tel").onkeydown = (e) => { if (e.key === "Enter") ok(); }; $("#st-tel").focus();
  }

  // ---------------------------------------------------------------- Alertes hiérarchisées (comme l'appli madrassa)
  // Rouge = touche la liste ou les paiements (doublon possible, versements à vérifier, engagement sans montant) ;
  // jaune = infos manquantes non bloquantes (téléphone, prénom).
  const normNom = (a) => nomA(a).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z]/g, "");
  const pasDoublon = (a, b) => /Pas un doublon/i.test(a.note || "") && (a.note || "").includes(nomA(b)) || /Pas un doublon/i.test(b.note || "") && (b.note || "").includes(nomA(a));
  function doublons() {
    const act = ETATS.filter((x) => x.etat !== "inactif"), paires = [];
    for (let i = 0; i < act.length; i++) for (let j = i + 1; j < act.length; j++) {
      const p = act[i].a, q = act[j].a;
      const raison = p.tel && p.tel === q.tel ? "même téléphone" : normNom(p) === normNom(q) ? "même nom" : "";
      if (raison && !pasDoublon(p, q)) paires.push({ p, q, raison });
    }
    return paires;
  }
  const aVerif = (x) => x.verses.filter((c) => /à vérifier/i.test(c.note || "")).length;
  function alertes(x, D2) {
    const rouge = [], jaune = [];
    for (const d of D2.filter((d) => d.p.id === x.a.id || d.q.id === x.a.id)) rouge.push(`Doublon possible : ${d.raison} que ${nomA(d.p.id === x.a.id ? d.q : d.p)}`);
    const v = aVerif(x); if (v) rouge.push(`${v} versement(s) à vérifier`);
    if (!x.e) rouge.push(`Sans engagement ${PER}`); else if (x.e.frequence !== "libre" && !x.e.montant) rouge.push("Montant de l'engagement manquant");
    if (!x.a.tel) jaune.push("Téléphone"); if (!x.a.prenom) jaune.push("Prénom");
    return { rouge, jaune };
  }
  function lesAlertes() {
    const D2 = doublons(), l = ETATS.filter((x) => x.etat !== "inactif").map((x) => ({ x, ...alertes(x, D2) }));
    return { D2, rouge: l.filter((y) => y.rouge.length), jaune: l.filter((y) => y.jaune.length) };
  }
  const resumeTypes = (l, k) => { const c = new Map(); for (const y of l) for (const t of y[k]) { const n = t.startsWith("Doublon") ? "doublon possible" : /à vérifier/.test(t) ? "versements à vérifier" : t.toLowerCase(); c.set(n, (c.get(n) || 0) + 1); }
    return [...c].map(([n, v]) => `${n} (${v})`).join(", "); };
  function encadreManquants() {
    const A = lesAlertes(); if (!A.rouge.length && !A.jaune.length) return "";
    return `<div class="alertes">${A.rouge.length ? `<button type="button" class="encadre-alerte rouge" data-niv="rouge"><span aria-hidden="true">⛔</span>
      <span class="grow"><b>À régler</b><span class="small"> · ${A.rouge.length} adhérent(s) : ${esc(resumeTypes(A.rouge, "rouge"))}</span></span><span aria-hidden="true">›</span></button>` : ""}
      ${A.jaune.length ? `<button type="button" class="encadre-alerte jaune" data-niv="jaune"><span aria-hidden="true">⚠️</span>
      <span class="grow"><b>Infos manquantes</b><span class="small"> · ${A.jaune.length} adhérent(s) : ${esc(resumeTypes(A.jaune, "jaune"))}</span></span><span aria-hidden="true">›</span></button>` : ""}</div>`;
  }
  function brancherManquants() { $$("[data-niv]").forEach((b) => (b.onclick = () => listeAlertes(b.dataset.niv))); }
  function listeAlertes(niv) {
    const A = lesAlertes(), l = A[niv], rouge = niv === "rouge";
    const f = feuille(`<h2 style="font-size:18px">${rouge ? "⛔ À régler" : "⚠️ Infos manquantes"} · ${l.length}</h2>
      <p class="small muted">${rouge ? "Ce qui touche la liste des adhérents ou les paiements. Pour un doublon possible : vérifiez, puis désactivez l'une des fiches ou cliquez « Pas un doublon »."
        : "Non bloquant : à compléter quand vous pouvez. Un téléphone s'ajoute d'un clic sur l'icône rouge."}</p>
      ${rouge && A.D2.length ? `<h3 style="font-size:15px">Doublons possibles</h3>${A.D2.map((d, k) => `<div class="toolbar ligne-alerte rouge">
        <span class="grow"><a href="#" data-comp="${d.p.id}"><b>${esc(nomA(d.p))}</b></a> et <a href="#" data-comp="${d.q.id}"><b>${esc(nomA(d.q))}</b></a> <span class="small muted">· ${esc(d.raison)}${d.raison === "même téléphone" ? " (" + esc(d.p.tel) + ")" : ""}</span></span>
        <button class="btn sm" data-pasdbl="${k}">Pas un doublon</button></div>`).join("")}<h3 style="font-size:15px;margin-top:12px">Par adhérent</h3>` : ""}
      <div style="max-height:55vh;overflow:auto">${l.map((y) => `<div class="toolbar ligne-alerte ${niv}">
        <a href="#" class="grow" data-comp="${y.x.a.id}"><b>${esc(nomA(y.x.a))}</b></a> ${y[niv].map((m) => `<span class="badge ${rouge ? "b-rouge" : "b-manque"}">${esc(m)}</span>`).join(" ")} ${icoTel(y.x)}</div>`).join("")}</div>
      <div class="fiche-pied">${rouge ? '<button class="btn" id="al-tab">Voir le tableau</button>' : ""}<span class="grow"></span><button class="btn" data-fermer>Fermer</button></div>`, true);
    $$("[data-comp]", f.corps).forEach((a) => (a.onclick = (e) => { e.preventDefault(); f.fermer(); fiche(a.dataset.comp); }));
    $$("[data-tel]", f.corps).forEach((b) => (b.onclick = (e) => { e.preventDefault(); f.fermer(); menuTel(b.dataset.tel); }));
    const t = $("#al-tab", f.corps); if (t) t.onclick = () => { f.fermer(); afficher("tableau"); };
    $$("[data-pasdbl]", f.corps).forEach((b) => (b.onclick = async () => {
      const d = A.D2[+b.dataset.pasdbl];
      if (!(await demander(`${nomA(d.p)} et ${nomA(d.q)} sont deux personnes différentes ? L'alerte disparaîtra (mention ajoutée dans la note des deux fiches).`, "Pas un doublon", false))) return;
      try {
        for (const [x, y] of [[d.p, d.q], [d.q, d.p]]) await DB.enregistrerAdherent({ ...x, note: [x.note, `Pas un doublon : ${nomA(y)} (${d.raison})`].filter(Boolean).join(" · ").slice(0, 1000) }, x.id);
        await recharger(); afficher(TAB); listeAlertes("rouge");
      } catch (e) { alerte(e.message); }
    }));
  }

  // ---------------------------------------------------------------- Relances (une par une, depuis ce téléphone ou cet ordinateur)
  const CANAUX = { whatsapp: "WhatsApp", sms: "SMS", email: "E-mail", appel: "Appel", courrier: "Courrier", en_personne: "En personne" };
  // Règle (comme l'appli madrassa) : pas de relance si tout est payé, ni pour le mois en cours (pas encore écoulé).
  // Ex. en décembre : seul décembre manque → pas de relance ; novembre et décembre manquent → relance pour novembre.
  const MOIS_LONG = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
  function aRelancer(x) {
    const n = new Date(), cle = n.getFullYear() * 12 + n.getMonth() + 1;
    const ecoul = C.moisEcoules(PER).filter((m) => m.an * 12 + m.mois < cle);
    if (x.e && x.e.frequence === "mensuel" && x.e.montant) {
      if (!x.manquants.length) return { ok: false, raison: "Paiement complet : rien à relancer." };
      const mois = ecoul.filter((m) => x.manquants.includes(m.mois));
      if (!mois.length) { const m = C.moisDe(PER).find((y) => y.mois === x.manquants[0]);
        return { ok: false, raison: `Seul ${MOIS_LONG[x.manquants[0] - 1]} ${m ? m.an : ""} manque : le mois n'est pas encore écoulé, pas de relance pour l'instant.` }; }
      return { ok: true, mois };
    }
    if (x.etat === "ajour") return { ok: false, raison: "Paiement complet : rien à relancer." };
    if (x.etat === "inactif") return { ok: false, raison: "Adhérent inactif : pas de relance." };
    return { ok: true, mois: [] };
  }
  const listeMois = (mois) => { if (!mois.length) return `la période ${PER}`;
    const t = mois.map((m) => MOIS_LONG[m.mois - 1]), an = mois[mois.length - 1].an;
    return (t.length > 1 ? t.slice(0, -1).join(", ") + " et " + t[t.length - 1] : t[0]) + " " + an; };
  // Ancien modèle par défaut (sans les mois) → remplacé par un message qui cite les mois manquants
  const ANCIEN_MODELE = "Assalamou alaykoum {prenom}. La cotisation {periode} de {structure} est ouverte : chacun donne selon ses moyens. {lien}Merci pour votre soutien.";
  const MODELE_DEFAUT = "Assalamou alaykoum {prenom}. Sauf erreur de notre part, la cotisation de {retard} n'est pas encore arrivée. {lien}Barak Allahou fikoum pour votre soutien. {structure}";
  const modele = () => (!STR.modele_relance || STR.modele_relance === ANCIEN_MODELE ? MODELE_DEFAUT : STR.modele_relance);
  function texteRelance(x) {
    const lien = STR.lien_paiement ? `Pour régler en ligne : ${STR.lien_paiement} . ` : "";
    const r = aRelancer(x), ret = listeMois(r.mois || []);
    const reste = r.mois && r.mois.length && x.e?.montant ? eur(r.mois.length * Number(x.e.montant)) : x.du ? eur(x.du) : "";
    return modele().replace(/\{(\w+)\}/g, (m, k) => ({ prenom: x.a.prenom || x.a.nom, nom: x.a.nom, periode: PER, structure: STR.nom, lien, retard: ret, reste: reste.replace(/ | /g, " "), iban: STR.iban, signature: STR.signature })[k] ?? m).replace(/\s+/g, " ").trim();
  }
  function lienCanal(canal, x, t) {
    const tel = x.a.tel.replace(/^0/, "33").replace(/^\+/, "");
    if (canal === "whatsapp") return x.a.tel ? `https://wa.me/${tel}?text=${encodeURIComponent(t)}` : null;
    if (canal === "sms") return x.a.tel ? `sms:${x.a.tel}${/iPhone|iPad|Mac/.test(navigator.userAgent) ? "&" : "?"}body=${encodeURIComponent(t)}` : null;
    if (canal === "email") return x.a.email ? `mailto:${x.a.email}?subject=${encodeURIComponent(STR.nom + " — cotisation " + PER)}&body=${encodeURIComponent(t)}` : null;
    return null;
  }
  function relancer(tous) {
    const liste = tous.filter((x) => aRelancer(x).ok);
    if (!liste.length) return alerte(tous.length === 1 ? `Relance impossible pour ${nomA(tous[0].a)} : ${aRelancer(tous[0]).raison}` : "Personne à relancer pour l'instant.");
    const textes = liste.map((x) => texteRelance(x));
    let canal = localStorage.getItem("cotisations_canal") || "whatsapp", faits = new Set();
    const f = feuille(`<h2 style="font-size:18px">Relancer ${liste.length > 1 ? liste.length + " adhérents" : esc(nomA(liste[0].a))}</h2>
      <div class="choix" id="r-canal">${Object.entries(CANAUX).map(([k, l]) => `<button data-c="${k}" class="${k === canal ? "on" : ""}">${l}</button>`).join("")}</div>
      <p class="small muted" style="margin-top:8px">Le message s'ouvre dans WhatsApp, les SMS ou la messagerie de cet appareil : rien n'est envoyé sans vous. La relance est notée quand vous cliquez « Ouvrir ». Pour un appel ou un courrier, cliquez « Noter ». Le message est déjà écrit : modifiez-le si besoin avant de l'ouvrir.${tous.length > liste.length ? ` <b>${tous.length - liste.length} écarté(s)</b> (payé, ou seul le mois en cours manque).` : ""}</p>
      <div id="r-l" style="max-height:52vh;overflow:auto"></div>
      <div class="fiche-pied"><span class="small muted" id="r-n"></span><span class="grow"></span><button class="btn primary" id="r-suiv">Relance suivante</button><button class="btn" data-fermer>Terminer</button></div>`, true);
    const dess = () => {
      $("#r-l").innerHTML = liste.map((x, i) => { const t = textes[i], href = lienCanal(canal, x, t), lien = ["whatsapp", "sms", "email"].includes(canal);
        return `<div class="card" style="margin-top:8px;${faits.has(i) ? "background:var(--vert-c)" : ""}"><div class="toolbar" style="margin:0"><b class="grow">${esc(nomA(x.a))} ${badge(x)}</b>
          <span class="small muted">${esc(x.a.tel)}${x.relance ? " · relancé le " + quand(x.relance.le) : ""}</span>
          ${lien ? (href ? `<button class="btn sm primary" data-o="${i}">${faits.has(i) ? "Rouvrir" : "Ouvrir"} ${CANAUX[canal]}</button>` : `<span class="badge b-gris">pas de ${canal === "email" ? "e-mail" : "téléphone"}</span>`)
            : `<button class="btn sm primary" data-i="${i}">${faits.has(i) ? "Noté ✓" : "Noter"}</button>`}</div>
          <textarea class="r-txt" data-t="${i}" rows="3" maxlength="1000" style="margin-top:6px;font-size:14px">${esc(t)}</textarea></div>`; }).join("");
      $("#r-n").textContent = `${faits.size} / ${liste.length} faite(s)`;
      $$("[data-i]", $("#r-l")).forEach((b) => b.addEventListener("click", () => noter(+b.dataset.i)));
      $$("[data-t]", $("#r-l")).forEach((z) => (z.oninput = () => { textes[+z.dataset.t] = z.value; }));
      $$("[data-o]", $("#r-l")).forEach((b) => (b.onclick = () => ouvrir(+b.dataset.o)));
    };
    function ouvrir(i) { const href = lienCanal(canal, liste[i], textes[i]); if (href) window.open(href, "_blank", "noopener"); noter(i); }
    async function noter(i) {
      if (faits.has(i)) return;
      faits.add(i); const z = $$("[data-t]", $("#r-l")).map((e) => e.value); z.forEach((v, k) => (textes[k] = v)); dess();
      try { await DB.relance(liste[i].a.id, PER, canal, MOI.nom); } catch (e) { faits.delete(i); dess(); alerte(e.message); }
    }
    $$("#r-canal button", f.corps).forEach((b) => (b.onclick = () => { canal = b.dataset.c; localStorage.setItem("cotisations_canal", canal); $$("#r-canal button").forEach((x) => x.classList.toggle("on", x === b)); dess(); }));
    $("#r-suiv", f.corps).onclick = () => { const i = liste.findIndex((x, k) => !faits.has(k) && (!["whatsapp", "sms", "email"].includes(canal) || lienCanal(canal, x, ""))); if (i < 0) return;
      ouvrir(i); };
    $$("[data-fermer]", f.corps).forEach((b) => b.addEventListener("click", async () => { if (faits.size) { await recharger(); afficher(TAB); } }));
    dess();
  }
  function rRelances() {
    const l = ETATS.filter((x) => ["retard", "attente"].includes(x.etat) && aRelancer(x).ok).sort((a, b) => b.du - a.du || b.manquants.length - a.manquants.length);
    const recentes = D.relances.slice(0, 30);
    main.innerHTML = `<div class="toolbar"><div class="grow"><h2 style="font-size:18px">À relancer (${l.length})</h2><p class="small muted" style="margin:0">Le mois en cours n'est jamais relancé. Engagement mensuel : mois écoulés sans versement · annuel : montant non atteint · libre : rien versé sur ${esc(PER)}.</p></div>
      <button class="btn primary" id="rl-go" ${l.length ? "" : "disabled"}>Relancer les ${l.length} un par un</button><button class="btn" id="rl-mod">Modèle du message</button></div>
      <div class="tbl-wrap"><table class="t pile"><thead><tr><th>Nom</th><th>Téléphone</th><th>Situation</th><th class="num">Reste attendu</th><th>Dernière relance</th></tr></thead><tbody>
      ${l.map((x) => `<tr class="clic" data-id="${x.a.id}"><td data-label="Nom"><b>${esc(nomA(x.a))}</b></td><td data-label="Téléphone">${esc(x.a.tel)}</td><td data-label="Situation">${badge(x)} <span class="small muted">${x.manquants.map(C.nomMois).join(", ")}</span></td>
        <td data-label="Reste" class="num">${x.du ? eur(x.du) : ""}</td><td data-label="Relance" class="small muted">${x.relance ? quand(x.relance.le) + " · " + esc(CANAUX[x.relance.canal]) : "jamais"}</td></tr>`).join("") || '<tr><td colspan="5" class="empty">Tout le monde est à jour.</td></tr>'}</tbody></table></div>
      <h3 style="font-size:16px;margin-top:18px">Dernières relances</h3>
      <p class="small">${recentes.map((r) => { const a = D.adherents.find((y) => y.id === r.adherent_id); return `${quand(r.le)} · ${esc(a ? nomA(a) : "?")} · ${esc(CANAUX[r.canal])}${r.par_nom ? " · par " + esc(r.par_nom) : ""}`; }).join("<br>") || '<span class="muted">Aucune.</span>'}</p>`;
    $$("tr[data-id]").forEach((tr) => (tr.onclick = () => fiche(tr.dataset.id)));
    $("#rl-go").onclick = () => relancer(l);
    $("#rl-mod").onclick = () => MOI.admin ? afficher("structure") : alerte("Le modèle est réglé par l'administrateur (onglet Structure).");
  }

  // ---------------------------------------------------------------- Import / export Excel
  function exporter() {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(ETATS.map((x) => ({ "N°": x.a.numero, Nom: x.a.nom, "Prénom": x.a.prenom, "Téléphone": x.a.tel, "E-mail": x.a.email, Adresse: x.a.adresse, "Code postal": x.a.code_postal, Ville: x.a.ville,
      "Adhésion": x.a.date_adhesion, Actif: x.a.actif ? "oui" : "non", Rythme: x.e?.frequence || "", "Montant engagement": x.e?.montant ?? "", "Mode habituel": x.e?.mode || "", ["Versé " + PER]: x.total, "État": x.libelle, "Reste attendu": x.du || "" }))), "Adhérents");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(D.cotisations.map((c) => { const a = D.adherents.find((y) => y.id === c.adherent_id) || {};
      return { "N° reçu": c.recu_numero, Date: c.date_paiement, Nom: a.nom, "Prénom": a.prenom, "Période": c.periode, Mois: c.mois ? C.nomMois(c.mois) : "", Montant: Number(c.montant), Mode: c.mode, "Reçu par": c.recu_par, Note: c.note, "Annulé": c.annule ? "oui : " + c.annule_motif : "" }; })), "Versements " + PER);
    XLSX.writeFile(wb, `Cotisations_${PER}_${DB.auj()}.xlsx`);
  }
  function importer() {
    const f = feuille(`<h2 style="font-size:18px">Importer des adhérents (Excel)</h2>
      <p class="small">Première ligne = titres de colonnes. Reconnues : <b>Nom</b> (obligatoire), Prénom, Téléphone, E-mail, Adresse, Code postal, Ville, <b>Montant mensuel</b> (crée un engagement mensuel ${esc(PER)}), Montant annuel, Mode.
      Une colonne « Nom » contenant « NOM Prénom » est acceptée telle quelle.</p>
      <input type="file" id="im-f" accept=".xlsx,.xls,.csv"><div id="im-m"></div>
      <div class="toolbar"><button class="btn" data-fermer>Fermer</button><span class="grow"></span><button class="btn primary" id="im-ok" disabled>Importer</button></div>`);
    let lignes = [];
    const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z]/g, "");
    $("#im-f", f.corps).onchange = async (e) => {
      const wb = XLSX.read(await e.target.files[0].arrayBuffer());
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: "" });
      const k = (r, ...n) => { for (const [c, v] of Object.entries(r)) if (n.includes(norm(c))) return String(v).trim(); return ""; };
      lignes = rows.map((r) => { const mm = k(r, "montantmensuel", "mensuel", "parmois"), ma = k(r, "montantannuel", "annuel"), mode = k(r, "mode", "modehabituel", "modedepaiement");
        return { adherent: { nom: k(r, "nom", "noms").toUpperCase(), prenom: k(r, "prenom"), tel: k(r, "telephone", "tel", "portable"), email: k(r, "email", "mail", "courriel"), adresse: k(r, "adresse"), code_postal: k(r, "codepostal", "cp"), ville: k(r, "ville") },
          engagement: mm ? { frequence: "mensuel", montant: mm.replace(",", "."), mode } : ma ? { frequence: "annuel", montant: ma.replace(",", "."), mode } : mode ? { frequence: "libre", montant: null, mode } : null }; }).filter((l) => l.adherent.nom);
      msg($("#im-m"), `${lignes.length} ligne(s) lue(s), dont ${lignes.filter((l) => l.engagement).length} avec engagement. Les doublons ne sont pas détectés : vérifiez avant d'importer.`, true);
      $("#im-ok").disabled = !lignes.length;
    };
    $("#im-ok", f.corps).onclick = async () => {
      $("#im-ok").disabled = true; msg($("#im-m"), "Import en cours…", true);
      const r = await DB.importer(lignes, PER); await recharger();
      msg($("#im-m"), `${r.crees} adhérent(s) importé(s).${r.erreurs.length ? " Erreurs : " + r.erreurs.slice(0, 8).map((e) => "ligne " + e.ligne + " : " + e.message).join(" ; ") : ""}`, !r.erreurs.length);
    };
  }

  // ---------------------------------------------------------------- Responsables
  async function rResp() {
    const l = await DB.responsables();
    main.innerHTML = `<div class="toolbar"><div class="grow"><h2 style="font-size:18px">Responsables</h2><p class="small muted" style="margin:0">Chaque responsable se connecte avec son e-mail (ou son numéro) et son mot de passe ; les versements et relances portent son nom.</p></div>${MOI.admin ? '<button class="btn primary" id="re-n">＋ Responsable</button>' : ""}</div>
      <div class="tbl-wrap"><table class="t"><tbody>${l.map((r) => `<tr><td><b>${esc(r.nom)}</b> ${r.admin ? '<span class="badge b-ok">admin</span>' : ""}</td><td>${esc(r.tel)}</td><td class="small muted">${r.derniere_connexion ? "connecté le " + quand(r.derniere_connexion) : ""}</td>
        <td style="text-align:right">${MOI.admin || r.id === MOI.id ? `<button class="btn sm" data-mdp="${r.id}">Mot de passe</button>` : ""} ${MOI.admin && r.id !== MOI.id ? `<button class="btn sm danger" data-del="${r.id}">Supprimer</button>` : ""}</td></tr>`).join("")}</tbody></table></div>`;
    const n = $("#re-n"); if (n) n.onclick = () => {
      const f = feuille(`<h2 style="font-size:18px">Nouveau responsable</h2><label class="f">Nom</label><input type="text" id="rn-nom"><label class="f">E-mail ou téléphone (identifiant)</label><input type="text" id="rn-tel" inputmode="email" autocapitalize="off" spellcheck="false">
        <label class="f">Mot de passe provisoire (8 caractères min.)</label><input type="text" id="rn-mdp" autocomplete="off"><label class="check"><input type="checkbox" id="rn-adm"> Administrateur (réglages, comptes)</label>
        <div id="rn-m"></div><div class="toolbar"><button class="btn" data-fermer>Annuler</button><span class="grow"></span><button class="btn primary" id="rn-ok">Créer</button></div>`);
      $("#rn-ok", f.corps).onclick = async () => { try { await DB.creerResponsable($("#rn-tel").value, $("#rn-nom").value, $("#rn-mdp").value, $("#rn-adm").checked); f.fermer(); rResp(); } catch (e) { msg($("#rn-m"), e.message); } };
    };
    $$("[data-mdp]").forEach((b) => (b.onclick = () => {
      const f = feuille(`<h2 style="font-size:18px">Nouveau mot de passe</h2><input type="password" id="mp" autocomplete="new-password"><div id="mp-m"></div><div class="toolbar"><button class="btn" data-fermer>Annuler</button><span class="grow"></span><button class="btn primary" id="mp-ok">Changer</button></div>`);
      $("#mp-ok", f.corps).onclick = async () => { try { await DB.mdpResponsable(b.dataset.mdp, $("#mp").value); f.fermer(); } catch (e) { msg($("#mp-m"), e.message); } };
    }));
    $$("[data-del]").forEach((b) => (b.onclick = async () => { if (await demander("Supprimer ce compte ? Ses saisies restent.", "Supprimer")) { try { await DB.supprimerResponsable(b.dataset.del); rResp(); } catch (e) { alerte(e.message); } } }));
  }

  // ---------------------------------------------------------------- Structure (administrateur)
  function rStructure() {
    const s = STR;
    main.innerHTML = `<div class="card"><h2 style="font-size:18px">Votre structure</h2>
      <div class="row2"><div><label class="f">Nom</label><input type="text" id="s-nom" value="${esc(s.nom)}" maxlength="80"></div><div><label class="f">Ville</label><input type="text" id="s-ville" value="${esc(s.ville)}" maxlength="80"></div>
      <div><label class="f">Contact (affiché sur les reçus)</label><input type="text" id="s-contact" value="${esc(s.contact)}" maxlength="160"></div><div><label class="f">Couleur</label><input type="color" id="s-coul" value="${esc(s.couleur)}" style="height:42px"></div></div>
      <h3 style="font-size:16px;margin-top:16px">Cotisations</h3>
      <div class="row2"><div><label class="f">Rythme de l'année</label><select id="s-type"><option value="annee_civile">Année civile (janvier → décembre)</option><option value="annee_scolaire" ${s.type_periode === "annee_scolaire" ? "selected" : ""}>Année scolaire (septembre → août)</option></select></div>
      <div><label class="f">Période en cours</label><input type="text" id="s-per" value="${esc(s.periode_courante)}" placeholder="2026 ou 2026-2027"></div>
      <div><label class="f">Montant indicatif (€, facultatif, jamais imposé)</label><input type="number" id="s-mt" min="0" step="0.01" value="${esc(s.montant_indicatif ?? "")}"></div>
      <div><label class="f">Modes de paiement (séparés par des virgules)</label><input type="text" id="s-modes" value="${esc(s.modes.join(", "))}"></div>
      <div><label class="f">Lien de paiement en ligne (HelloAsso…)</label><input type="text" id="s-lien" value="${esc(s.lien_paiement)}" placeholder="https://www.helloasso.com/associations/…"></div>
      <div><label class="f">IBAN (pour les virements)</label><input type="text" id="s-iban" value="${esc(s.iban)}"></div></div>
      <label class="f">Message de relance</label><textarea id="s-mod" rows="4" maxlength="1000">${esc(modele())}</textarea>
      <p class="small muted">Variables : {prenom} {nom} {periode} {structure} {lien} (phrase avec le lien de paiement s'il est réglé) {retard} (mois manquants écoulés, ex. « octobre et novembre 2026 ») {reste} {iban} {signature}</p>
      <label class="f">Signature (reçus et messages)</label><input type="text" id="s-sig" value="${esc(s.signature)}" maxlength="120" placeholder="ex. Le trésorier">
      <div id="s-m"></div><div class="toolbar"><span class="grow"></span><button class="btn primary" id="s-ok">Enregistrer</button></div></div>
      ${DB.live ? "" : '<div class="toolbar"><button class="btn danger" id="s-reset">Réinitialiser la démo</button></div>'}`;
    $("#s-ok").onclick = async () => {
      try {
        await DB.modifierStructure({ nom: $("#s-nom").value, ville: $("#s-ville").value, contact: $("#s-contact").value, couleur: $("#s-coul").value, type_periode: $("#s-type").value,
          periode_courante: $("#s-per").value.trim(), montant_indicatif: $("#s-mt").value, modes: $("#s-modes").value.split(",").map((x) => x.trim()).filter(Boolean),
          lien_paiement: $("#s-lien").value.trim(), iban: $("#s-iban").value, modele_relance: $("#s-mod").value, signature: $("#s-sig").value });
        STR = await DB.structure(); window.MARQUE_APPLIQUER(STR); msg($("#s-m"), "Enregistré.", true);
      } catch (e) { msg($("#s-m"), e.message); }
    };
    const r = $("#s-reset"); if (r) r.onclick = () => { DB.resetDemo(); location.reload(); };
  }

  try { await demarrer(); } catch (e) { main.innerHTML = `<div class="msg err">${esc(e.message)}</div>`; }
})();
