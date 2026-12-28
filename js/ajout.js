/**
 * ajout.js — « Ajouter des profilés » : une ligne par section et longueur, les informations communes une seule fois.
 * Calculs : calculs-ajout.js. L'enregistrement et les listes (rangement, chantier, fournisseur) viennent de stock.js.
 */
const AjoutProfils = (() => {
  'use strict';
  const A = CalculsAjout, NUANCES = ['S235', 'S275', 'S355', 'S420', 'S460', 'S690'];
  let ctx, lignes = [], catalogue = [], suite = 0, enCours = false;

  const _e = v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const _nb = (v, d = 1) => v.toLocaleString('fr-FR', { maximumFractionDigits: d });
  const _m = () => document.getElementById('m-ajout-profil');
  const _z = id => document.getElementById(id);
  const _ligne = el => lignes.find(l => l.cle === +el.closest('.aj-ligne')?.dataset.ligne);
  const _dom = l => _z('aj-lignes').querySelector(`[data-ligne="${l.cle}"]`);

  /* ── Lignes ────────────────────────────────────────────────────── */

  function _ajouterLigne(modele) {
    const l = { cle: ++suite, section: modele?.section || null, longueur: '', nb: 1, nuance: modele?.nuance || '' };
    lignes.push(l);
    const div = document.createElement('div');
    div.className = 'aj-ligne';
    div.dataset.ligne = l.cle;
    div.innerHTML = `
      <div class="aj-champs">
        <div class="aj-section"><label>Section<input type="text" id="aj-s-${l.cle}" data-aj="section" role="combobox" aria-expanded="false" aria-autocomplete="list" aria-controls="aj-l-${l.cle}" autocomplete="off" placeholder="IPE 200, 100x50x4…" value="${_e(l.section?.nom)}"></label><div class="aj-liste" id="aj-l-${l.cle}" role="listbox" hidden></div></div>
        <label>Longueur (m)<input type="text" inputmode="decimal" data-aj="longueur" autocomplete="off" placeholder="6,00"></label>
        <label>Nombre<input type="text" inputmode="numeric" data-aj="nb" autocomplete="off" value="1"></label>
        <label>Nuance<select data-aj="nuance"><option value="">Non précisée</option>${NUANCES.map(n => `<option${n === l.nuance ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
        <button type="button" class="aj-suppr" data-aj="supprimer" aria-label="Retirer cette ligne">✕</button>
      </div>
      <p class="aj-info"><span></span><button type="button" data-aj="options" aria-expanded="false">Autre rangement, chantier ou commentaire</button></p>
      <p class="aj-faute" role="alert" hidden></p>
      <div class="aj-options" hidden></div>`;
    _z('aj-lignes').append(div);
    _majLigne(l);
    return l;
  }

  function _options(l) {
    const z = _dom(l).querySelector('.aj-options');
    if (!z.childElementCount) {
      z.innerHTML = '<div class="aj-champ">Rangement de cette ligne<div class="lieu-cascade"></div></div><div class="aj-champ">Chantier de cette ligne<div data-chantier></div></div><label class="aj-champ">Commentaire<input type="text" data-commentaire maxlength="200" autocomplete="off"></label>';
      ctx.monterLieu(z.querySelector('.lieu-cascade'));
      ctx.monterChantier(z.querySelector('[data-chantier]'), `aj-ch-${l.cle}`);
    }
    z.hidden = !z.hidden;
    _dom(l).querySelector('[data-aj=options]').setAttribute('aria-expanded', !z.hidden);
  }

  function _majLigne(l) {
    const d = _dom(l), m = A.lireLongueur(l.longueur), brut = parseFloat(String(l.longueur).replace(',', '.'));
    const poids = l.section?.pml && m && l.nb > 0 ? `${_nb(m * l.section.pml * l.nb)} kg` : '';
    d.querySelector('.aj-info span').textContent = [m && brut >= 100 ? `${_nb(m, 3)} m` : '', poids, l.section && !l.section.pml ? 'poids inconnu' : ''].filter(Boolean).join(' · ');
    _faute(l, null);
    _majPied();
  }

  function _faute(l, f) {
    const d = _dom(l), p = d.querySelector('.aj-faute');
    p.hidden = !f;
    p.textContent = f?.message || '';
    d.querySelectorAll('[aria-invalid]').forEach(x => x.removeAttribute('aria-invalid'));
    if (f) d.querySelector(`[data-aj=${f.champ}]`).setAttribute('aria-invalid', 'true');
  }

  const _barres = n => `${n} barre${n > 1 ? 's' : ''}`;

  function _majPied() {
    const t = A.total(lignes), ids = t.nb ? ctx.prochainsIds(t.nb) : [];
    _z('aj-total').innerHTML = t.nb ? `<strong>${_barres(t.nb)} · ${_nb(t.m, 2)} m${t.kg ? ` · ${_nb(t.kg, 0)} kg` : ''}</strong><small>N° prévus : ${_e(ids[0])}${ids.length > 1 ? ` à ${_e(ids[ids.length - 1])}` : ''}</small>` : '';
    const b = _z('aj-enregistrer');
    b.disabled = enCours;
    b.textContent = enCours ? 'Enregistrement…' : t.nb ? `Ajouter ${_barres(t.nb)}` : 'Ajouter';
  }

  /* ── Choix de la section ───────────────────────────────────────── */

  function _proposer(champ) {
    const l = _ligne(champ), z = champ.closest('.aj-section').querySelector('.aj-liste');
    const choix = A.proposer(catalogue, l.section && champ.value === l.section.nom ? '' : champ.value);
    z.innerHTML = choix.map((x, i) => `<button type="button" role="option" id="aj-o-${l.cle}-${i}" tabindex="-1" data-choix="${catalogue.indexOf(x)}" aria-selected="${i === 0}"><strong>${_e(x.nom)}</strong><small>${[x.pml ? `${_nb(x.pml, 2)} kg/m` : '', x.stock ? `${x.stock} en stock` : ''].filter(Boolean).join(' · ')}</small></button>`).join('')
      || (champ.value ? '<p>Aucune section trouvée. Essayez « IPE 200 » ou « 100x50 ».</p>' : '');
    _montrer(champ, !!z.innerHTML);
  }

  function _montrer(champ, ouvert) {
    const z = champ.closest('.aj-section').querySelector('.aj-liste');
    z.hidden = !ouvert;
    champ.setAttribute('aria-expanded', ouvert);
    const actif = ouvert && z.querySelector('[aria-selected=true]');
    if (actif) champ.setAttribute('aria-activedescendant', actif.id); else champ.removeAttribute('aria-activedescendant');
  }

  function _choisir(l, section, suivant = true) {
    const champ = _dom(l).querySelector('[data-aj=section]');
    l.section = section;
    champ.value = section.nom;
    _montrer(champ, false);
    _majLigne(l);
    if (suivant) _dom(l).querySelector('[data-aj=longueur]').focus();
  }

  function _deplacer(champ, pas) {
    const z = champ.closest('.aj-section').querySelector('.aj-liste'), o = [...z.querySelectorAll('[role=option]')];
    if (!o.length) return;
    const i = o.findIndex(x => x.getAttribute('aria-selected') === 'true'), j = (i + pas + o.length) % o.length;
    o[i]?.setAttribute('aria-selected', 'false');
    o[j].setAttribute('aria-selected', 'true');
    o[j].scrollIntoView({ block: 'nearest' });
    champ.setAttribute('aria-activedescendant', o[j].id);
  }

  /* ── Ouverture, fermeture, enregistrement ──────────────────────── */

  function ouvrir(lieu = '') {
    catalogue = A.catalogue(ctx.familles(), ctx.barres());
    lignes = [];
    enCours = false;
    _z('aj-lignes').innerHTML = '';
    _z('aj-erreur').hidden = true;
    ctx.monterLieu(_z('ap-lieu'), lieu);
    ctx.monterFournisseur(_z('aj-fournisseur'), 'aj-fournisseur-choix');
    ctx.monterChantier(_z('aj-chantier'), 'aj-chantier-choix');
    _z('aj-bl').value = '';
    _z('aj-reserver').checked = false;
    _z('aj-reserver').disabled = true;
    _z('aj-note').hidden = !ctx.aValider();
    _ajouterLigne();
    _m().classList.add('open');
    _m().querySelector('.modale').scrollTop = 0;
    if (window.matchMedia('(min-width:769px)').matches) _z(`aj-s-${lignes[0].cle}`).focus();
  }

  function fermer() {
    if (enCours) return;
    if (lignes.some(l => l.section || l.longueur) && !confirm('Fermer sans ajouter ces barres ?')) return;
    _m().classList.remove('open');
  }

  /** Rangement choisi ; faute si le rack est indiqué sans l'allée ou l'étage. */
  function _lieu(el) {
    const lieu = ctx.lireLieu(el);
    if (!lieu && el?.querySelector('.lieu-sel-rack')?.value) throw Object.assign(new Error('Rangement incomplet : choisissez aussi l\'allée et l\'étage.'), { el });
    return lieu;
  }

  async function _enregistrer() {
    if (enCours) return;
    _z('aj-erreur').hidden = true;
    // Une ligne ajoutée puis laissée sans longueur ne bloque pas les autres
    const utiles = lignes.length > 1 ? lignes.filter(l => l.longueur || !l.section && _dom(l).querySelector('[data-aj=section]').value) : lignes;
    const fautes = (utiles.length ? utiles : lignes.slice(0, 1)).map(l => ({ l, f: A.faute(l) })).filter(x => x.f);
    fautes.forEach(({ l, f }) => _faute(l, f));
    if (fautes.length) return _dom(fautes[0].l).querySelector(`[data-aj=${fautes[0].f.champ}]`).focus();
    const erreur = message => { const z = _z('aj-erreur'); z.textContent = message; z.hidden = false; z.scrollIntoView({ block: 'nearest' }); };
    try {
      const commun = { lieu: _lieu(_z('ap-lieu')), chantier: _z('aj-chantier-choix').value };
      const demandes = utiles.map(l => {
        const o = _dom(l).querySelector('.aj-options');
        return { type: l.section.type, designation: l.section.designation, longueur: A.lireLongueur(l.longueur), nb: l.nb, nuance: l.nuance,
          lieu: _lieu(o.querySelector('.lieu-cascade')) || commun.lieu, chantier: o.querySelector('[data-chantier] select')?.value || commun.chantier,
          commentaire: o.querySelector('[data-commentaire]')?.value.trim() || '' };
      });
      enCours = true;
      _majPied();
      await ctx.enregistrer(demandes, { fournisseur: _z('aj-fournisseur-choix').value, bl: _z('aj-bl').value.trim(), reserver: _z('aj-reserver').checked });
      _m().classList.remove('open');
    } catch (e) {
      console.error('[Ajout]', e);
      erreur(e.el ? e.message : 'Les barres n\'ont pas été ajoutées : vérifiez la connexion puis réessayez. Votre saisie est gardée.');
    } finally { enCours = false; _majPied(); }
  }

  /* ── Événements ────────────────────────────────────────────────── */

  function _majReserver() {
    const un = _z('aj-chantier-choix')?.value || _z('aj-lignes').querySelector('[data-chantier] select')?.value || [..._z('aj-lignes').querySelectorAll('[data-chantier] select')].some(s => s.value);
    _z('aj-reserver').disabled = !un;
    if (!un) _z('aj-reserver').checked = false;
  }

  function _suivante(modele) {
    const l = _ajouterLigne(modele), champ = _dom(l).querySelector(`[data-aj=${modele ? 'longueur' : 'section'}]`);
    champ.focus();
    _dom(l).scrollIntoView({ block: 'nearest' });
  }

  function monter(contexte) {
    ctx = contexte;
    const m = _m();
    m.addEventListener('click', e => {
      if (e.target === m) return fermer();
      const option = e.target.closest('[data-choix]');
      if (option) return _choisir(_ligne(option), catalogue[option.dataset.choix]);
      const b = e.target.closest('button[data-aj]');
      if (!b) { if (e.target.dataset.aj === 'section' && e.target.getAttribute('aria-expanded') === 'false') _proposer(e.target); return; }
      switch (b.dataset.aj) {
        case 'fermer':      return fermer();
        case 'enregistrer': return _enregistrer();
        case 'meme':        return _suivante(lignes[lignes.length - 1]);
        case 'autre':       return _suivante();
        case 'options':     return _options(_ligne(b));
        case 'supprimer': {
          const l = _ligne(b);
          _dom(l).remove();
          lignes = lignes.filter(x => x !== l);
          if (!lignes.length) _ajouterLigne();
          _majReserver();
          return _majPied();
        }
      }
    });
    m.addEventListener('focusin', e => { if (e.target.dataset.aj === 'section') { e.target.select(); _proposer(e.target); } });
    m.addEventListener('focusout', e => {
      if (e.target.dataset.aj !== 'section') return;
      const l = _ligne(e.target);
      if (!l || e.relatedTarget?.closest?.('.aj-liste')?.id === `aj-l-${l.cle}`) return;
      const x = !l.section && A.exacte(catalogue, e.target.value);
      if (x) _choisir(l, x, false); else _montrer(e.target, false);
    });
    // Le clic sur une proposition ne doit pas faire perdre le focus avant d'être pris en compte
    m.addEventListener('mousedown', e => { if (e.target.closest('.aj-liste')) e.preventDefault(); });
    m.addEventListener('input', e => {
      const l = e.target.dataset.aj && _ligne(e.target);
      if (!l) return;
      const v = e.target.value;
      if (e.target.dataset.aj === 'section') { l.section = null; _majLigne(l); return _proposer(e.target); }
      if (e.target.dataset.aj === 'longueur') l.longueur = v.trim();
      if (e.target.dataset.aj === 'nb') l.nb = /^\s*\d+\s*$/.test(v) ? +v : NaN;
      _majLigne(l);
    });
    m.addEventListener('change', e => {
      if (e.target.dataset.aj === 'nuance') _ligne(e.target).nuance = e.target.value;
      else if (e.target.closest('#aj-chantier, [data-chantier]')) _majReserver();
    });
    m.addEventListener('keydown', e => {
      const champ = e.target.dataset?.aj, l = champ && _ligne(e.target);
      if (champ === 'section' && e.target.getAttribute('aria-expanded') === 'true') {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); return _deplacer(e.target, e.key === 'ArrowDown' ? 1 : -1); }
        if (e.key === 'Escape') { e.stopPropagation(); return _montrer(e.target, false); }
        const o = e.target.closest('.aj-section').querySelector('[aria-selected=true]');
        if (e.key === 'Enter' && o) { e.preventDefault(); return _choisir(l, catalogue[o.dataset.choix]); }
      }
      if (e.key === 'Escape') return fermer();
      if (e.key !== 'Enter' || !['longueur', 'nb'].includes(champ)) return;
      e.preventDefault();
      if (champ === 'longueur') { const n = _dom(l).querySelector('[data-aj=nb]'); n.focus(); return n.select(); }
      const f = A.faute(l);
      if (f) { _faute(l, f); return _dom(l).querySelector(`[data-aj=${f.champ}]`).focus(); }
      _suivante(l);
    });
  }

  return { monter, ouvrir };
})();
