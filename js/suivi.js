/**
 * suivi.js — Suivi → Profilés et Tôles : ce qui est en stock, puis ce qui est sorti sur une période.
 * ctx : accès aux données et aux fonctions de stock.js.
 */
const Suivi = (() => {
  'use strict';
  const E = { tout: false, ouverts: new Set(), seuils: false, periode: 'mois', vue: 'article' };
  const MAX_DETAIL = 300;
  let ctx = null, zone = null, type = 'profil';

  const _e = v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const _nb = (v, d = 1) => v.toLocaleString('fr-FR', { maximumFractionDigits: d });
  const _pl = (n, m) => `${n} ${m}${n > 1 ? 's' : ''}`;
  const _kg = v => v ? CalculsStock.formatPoids(v) : '0 kg';
  const _tri = (a, b) => String(a).localeCompare(String(b), 'fr', { numeric: true });
  const _profil = () => type === 'profil';
  const _compte = n => _pl(n, _profil() ? 'barre' : 'tôle');
  const _mesure = v => _profil() ? `${_nb(v)} m` : `${_nb(v)} m²`;
  const _surface = t => (t.largeur_mm || 0) * (t.longueur_mm || 0) / 1e6;

  /** Quantités d'un ensemble : nombre, métrage ou surface, poids. */
  const _somme = l => l.reduce((s, b) => { const n = _profil() ? 1 : b.quantite || 0; return { n: s.n + n, m: s.m + (_profil() ? b.longueur_m || 0 : _surface(b) * n), kg: s.kg + ctx.kg(b) }; }, { n: 0, m: 0, kg: 0 });
  const _grouper = (l, cle) => { const m = new Map(); l.forEach(x => { const k = cle(x); m.set(k, [...(m.get(k) || []), x]); }); return [...m]; };
  const _choix = (action, valeurs, actif) => `<div class="ch-choix" role="group">${valeurs.map(([v, n]) => `<button type="button" data-su="${action}" data-v="${v}" aria-pressed="${v === actif}">${n}</button>`).join('')}</div>`;

  /* ── En stock ──────────────────────────────────────────────────── */

  function _htmlStock() {
    const l = ctx.barres().filter(b => b.categorie === type && b.statut === 'valide'), dispo = l.filter(b => b.disponibilite === 'disponible'), affecte = l.filter(b => b.disponibilite === 'affecte');
    const carre = (nom, liste, statut) => { const s = _somme(liste); return `<button type="button" data-su="dispo" data-v="${statut}"><span>${nom}</span><b>${_compte(s.n)}</b><small>${_mesure(s.m)} · ${_kg(s.kg)}</small></button>`; };
    const source = E.tout ? [...dispo, ...affecte] : dispo;
    const familles = _grouper(source, b => _profil() ? b.section_type || '?' : String(b.epaisseur_mm)).map(([f, x]) => ({ f, x, s: _somme(x) }))
      .sort((a, b) => _profil() ? b.s.kg - a.s.kg : _tri(a.f, b.f));
    const max = Math.max(1, ...familles.map(x => x.s.kg)), bas = new Set(_profil() ? [] : ctx.tolesBasses().map(t => `${t.epaisseur}|${t.type || ''}`));
    const lignes = familles.map(({ f, x, s }) => {
      const cle = `${type}|${f}`, ouvert = E.ouverts.has(cle);
      const sous = _grouper(x, b => _profil() ? b.designation || '?' : b.type_tole || '').sort((a, b) => _tri(a[0], b[0]));
      const alerte = sous.some(([k]) => bas.has(`${f}|${k}`));
      return `<section><button type="button" class="su-famille" data-su="famille" data-v="${_e(cle)}" aria-expanded="${ouvert}"><strong>${_e(_profil() ? f : `${f.replace('.', ',')} mm`)}${alerte ? ' <em class="bas">sous le seuil</em>' : ''}</strong><b>${_kg(s.kg)}</b><small>${_compte(s.n)} · ${_mesure(s.m)}</small><i style="width:${Math.max(2, s.kg / max * 100)}%"></i></button>
        ${ouvert ? sous.map(([k, y]) => { const t = _somme(y); return `<button type="button" class="su-ligne" data-su="voir" data-f="${_e(f)}" data-v="${_e(k)}"><strong>${_e(_profil() ? `${f} ${k}` : ctx.typeTole(k))}${bas.has(`${f}|${k}`) ? ' <em class="bas">sous le seuil</em>' : ''}</strong><b>${_kg(t.kg)}</b><small>${_compte(t.n)} · ${_mesure(t.m)}</small></button>`; }).join('') : ''}</section>`;
    }).join('');
    return `<header class="su-titre"><h2>En stock</h2><button type="button" class="ch-bouton" data-su="imprimer-stock">Imprimer</button></header>
      <div class="su-carres">${carre('Disponible', dispo, 'disponible')}${carre('Affecté', affecte, 'affecte')}</div>
      ${_choix('tout', [['', 'Disponible seulement'], ['1', 'Tout le stock']], E.tout ? '1' : '')}
      <div class="ch-table">${lignes || '<p class="ch-vide">Rien en stock.</p>'}</div>${_profil() ? '' : _htmlSeuils(l)}`;
  }

  function _htmlBas() {
    const l = ctx.tolesBasses();
    return l.length ? `<header class="su-titre"><h2>À réapprovisionner</h2>${Auth.hasRight('can_edit') ? '<a class="ch-bouton" href="bibliotheque.html?outil=commandes">Commander</a>' : ''}</header>
      <div class="ch-table">${l.map(t => `<div><strong>${_e(`${_nb(t.epaisseur, 2)} mm ${t.type ? ctx.typeTole(t.type) : ''}`)}</strong><b class="su-rouge">${t.surface ? `${_nb(t.surface)} m²` : 'Rupture'}</b><small>seuil ${_nb(t.seuil)} m², il manque ${_nb(t.seuil - t.surface)} m²</small></div>`).join('')}</div>` : '';
  }

  function _htmlSeuils(toles) {
    if (!Auth.hasRight('can_validate')) return '';
    const seuils = ctx.seuils(), ep = [...new Set([...toles.map(t => Number(t.epaisseur_mm)), ...Object.keys(seuils).map(Number)])].filter(Boolean).sort((a, b) => a - b);
    return `<details class="su-seuils" id="su-seuils"${E.seuils ? ' open' : ''}><summary>Seuils d'alerte par épaisseur</summary><p>En m². Vide : pas d'alerte.</p><div>${ep.map(x => `<label>${_nb(x, 2)} mm<input type="number" inputmode="decimal" class="syn-seuil-input" data-ep="${x}" value="${seuils[x] || ''}" min="0" step="0.1"></label>`).join('')}</div></details>`;
  }

  /* ── Sorti sur une période ─────────────────────────────────────── */

  const PERIODES = { mois: 'Ce mois', dernier: 'Mois dernier', annee: 'Cette année', dates: 'Choisir' };

  function _bornes(p) {
    const d = new Date(), j = (a, m, x) => CalculsStock.dateLocale(new Date(a, m, x));
    return p === 'dernier' ? [j(d.getFullYear(), d.getMonth() - 1, 1), j(d.getFullYear(), d.getMonth(), 0)] : p === 'annee' ? [j(d.getFullYear(), 0, 1), j(d.getFullYear(), d.getMonth(), d.getDate())]
      : [j(d.getFullYear(), d.getMonth(), 1), j(d.getFullYear(), d.getMonth(), d.getDate())];
  }

  /** { jour, nom, ref, dims, chantier, operateur, n, m, kg } ; null tant que les tôles se chargent. */
  function _sorties() {
    const [debut, fin] = ctx.periode();
    if (!_profil()) return ctx.sortiesToles()?.map(l => ({ jour: CalculsStock.dateLocale(new Date(l.date_operation)), nom: l.tole ? ctx.nom(l.tole) : 'Tôle supprimée', ref: l.barre_id, dims: l.tole ? `${l.tole.largeur_mm}×${l.tole.longueur_mm}` : '',
      chantier: l.chantier || '', operateur: l.operateur || '', n: l.qte, m: l.tole ? _surface(l.tole) * l.qte : 0, kg: l.poids })) ?? null;
    return ctx.barres().filter(b => b.categorie === 'profil' && b.statut === 'archivee' && b.chantier_affectation && b.longueur_m > 0)
      .map(b => ({ jour: b.date_modif ? CalculsStock.dateLocale(new Date(b.date_modif)) : '', nom: ctx.nom(b), ref: b.id, dims: '', chantier: b.chantier_affectation, operateur: b.modifie_par || '', n: 1, m: b.longueur_m, kg: ctx.kg(b) }))
      .filter(x => x.jour >= debut && x.jour <= fin);
  }

  const _total = l => l.reduce((s, x) => ({ n: s.n + x.n, m: s.m + x.m, kg: s.kg + x.kg }), { n: 0, m: 0, kg: 0 });
  const _qte = s => _profil() ? `${_nb(s.m, 2)} m` : _compte(s.n);
  const _sousTitre = s => [_profil() ? _compte(s.n) : `${_nb(s.m)} m²`, _kg(s.kg)].join(' · ');

  function _htmlSorties() {
    const l = _sorties(), [debut, fin] = ctx.periode();
    const tete = `<header class="su-titre"><h2>Sorti</h2>${_profil() ? '' : `<button type="button" class="ch-bouton" data-su="imprimer-sorties"${l?.length ? '' : ' disabled'}>Imprimer</button>`}</header>${_choix('periode', Object.entries(PERIODES), E.periode)}
      ${E.periode === 'dates' ? `<div class="su-dates"><label>Du<input type="date" id="su-debut" value="${_e(debut)}"></label><label>au<input type="date" id="su-fin" value="${_e(fin)}"></label></div>` : ''}`;
    if (!l) return `${tete}<p class="ch-vide">Chargement…</p>`;
    if (!l.length) return `${tete}<p class="ch-vide">Aucune sortie sur cette période.</p>`;
    const t = _total(l), article = (x, detail) => { const s = _total(x); return `<div><strong>${_e(x[0].nom)}</strong><b>${_qte(s)}</b><small>${detail || _sousTitre(s)}</small></div>`; };
    const parNom = x => _grouper(x, y => y.nom).sort((a, b) => _tri(a[0], b[0])).map(([, y]) => article(y)).join('');
    const vues = {
      article: () => parNom(l),
      chantier: () => _grouper(l, x => x.chantier).map(([c, x]) => ({ c, x, s: _total(x) })).sort((a, b) => b.s.kg - a.s.kg)
        .map(({ c, x, s }) => `<h4>${_e(c ? ctx.chantier(c) : 'Sans chantier')}<small>${_kg(s.kg)}</small></h4>${parNom(x)}`).join(''),
      detail: () => _grouper([...l].sort((a, b) => a.jour < b.jour ? 1 : a.jour > b.jour ? -1 : _tri(a.nom, b.nom)).slice(0, MAX_DETAIL), x => x.jour)
        .map(([j, x]) => `<h4>${j.split('-').reverse().join('/')}<small>${_kg(_total(x).kg)}</small></h4>${x.map(y => article([y], _e([y.ref, y.dims, _kg(y.kg), y.chantier && ctx.chantier(y.chantier), y.operateur].filter(Boolean).join(' · ')))).join('')}`).join('')
        + (l.length > MAX_DETAIL ? `<p class="ch-vide">Les ${MAX_DETAIL} plus récentes sur ${l.length}. Réduisez la période pour voir le reste.</p>` : ''),
    };
    return `${tete}<p class="su-total"><b>${_kg(t.kg)}</b> ${_compte(t.n)} · ${_mesure(t.m)}</p>
      ${_choix('vue', [['article', _profil() ? 'Par section' : 'Par tôle'], ['chantier', 'Par chantier'], ['detail', 'Détail']], E.vue)}<div class="ch-table">${vues[E.vue]()}</div>`;
  }

  function rendre(z, categorie) {
    zone = z; type = categorie;
    if (!ctx.periode()[0]) ctx.periode(..._bornes(E.periode));
    zone.innerHTML = `<div class="ch-page su-page ${_profil() ? 'su-profils' : 'su-toles'}"><div class="su-gauche">${_profil() ? '' : `<div>${_htmlBas()}</div>`}<div>${_htmlStock()}</div></div><div>${_htmlSorties()}</div></div>`;
    if (!zone.dataset.suivi) { zone.dataset.suivi = '1'; _attacher(); }
  }

  function _attacher() {
    zone.addEventListener('toggle', e => { if (e.target.id === 'su-seuils') E.seuils = e.target.open; }, true);
    zone.addEventListener('change', e => {
      if (!['su-debut', 'su-fin'].includes(e.target.id)) return;
      const d = document.getElementById('su-debut').value, f = document.getElementById('su-fin').value;
      if (d && f && d <= f) { ctx.periode(d, f); rendre(zone, type); }
    });
    zone.addEventListener('click', e => {
      const b = e.target.closest('[data-su]');
      if (!b || b.disabled) return;
      const v = b.dataset.v;
      switch (b.dataset.su) {
        case 'dispo':    return ctx.voir(type, { dispo: v });
        case 'voir':     return ctx.voir(type, _profil() ? { type: b.dataset.f, desig: v } : { epaisseur: b.dataset.f, type: v });
        case 'imprimer-stock':   return ctx.imprimerStock(type, E.tout);
        case 'imprimer-sorties': return ctx.imprimerSorties();
        case 'tout':     E.tout = !!v; break;
        case 'famille':  if (!E.ouverts.delete(v)) E.ouverts.add(v); break;
        case 'vue':      E.vue = v; break;
        case 'periode':  E.periode = v; if (v !== 'dates') ctx.periode(..._bornes(v)); break;
      }
      rendre(zone, type);
    });
  }

  return { monter: contexte => { ctx = contexte; }, rendre };
})();
