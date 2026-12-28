/**
 * ajout.js — « Ajouter des profilés / des tôles » : une ligne par section et longueur, ou par épaisseur et format.
 * Le rangement se voit sur chaque ligne ; chantier, fournisseur et BL se saisissent une fois.
 * Calculs : calculs-ajout.js. L'enregistrement et les listes (rangement, chantier, fournisseur) viennent de stock.js.
 */
const AjoutStock = (() => {
  'use strict';
  const A = CalculsAjout, NUANCES = ['S235', 'S275', 'S355', 'S420', 'S460', 'S690'];
  const FORMATS = ['1000×2000', '1250×2500', '1500×3000', '1500×6000', '2000×4000', '2000×6000'];
  let ctx, sorte = 'profil', lignes = [], catalogue = [], suite = 0, enCours = false;

  const _e = v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const _nb = (v, d = 1) => v.toLocaleString('fr-FR', { maximumFractionDigits: d });
  const _m = () => document.getElementById('m-ajout-stock');
  const _z = id => document.getElementById(id);
  const _champ = (l, nom) => _dom(l).querySelector(`[data-aj=${nom}]`);
  const _cascade = l => _dom(l).querySelector('.aj-lieu .lieu-cascade');
  const _fautes = l => A.faute(l, sorte);

  /** Ce qui distingue les deux saisies : champs repris par « même … », ordre au clavier, champ à remplir ensuite. */
  const SORTES = {
    profil: {
      titre: 'Ajouter des profilés', lignes: 'Barres', mot: 'barre', unite: 'm', meme: '+ Même section, autre longueur', autre: '+ Autre section',
      repris: ['section', 'nuance'], ordre: ['section', 'longueur', 'nb'], suite: 'longueur',
      champs: l => `<div class="aj-section"><label>Section<input type="text" data-aj="section" role="combobox" aria-expanded="false" aria-autocomplete="list" aria-controls="aj-l-${l.cle}" autocomplete="off" placeholder="IPE 200, 100x50x4…" value="${_e(l.section?.nom)}"></label><div class="aj-liste" id="aj-l-${l.cle}" role="listbox" hidden></div></div>
        <label>Longueur (m)<input type="text" inputmode="decimal" data-aj="longueur" autocomplete="off" placeholder="6,00"></label>`,
    },
    tole: {
      titre: 'Ajouter des tôles', lignes: 'Tôles', mot: 'tôle', unite: 'm²', meme: '+ Même tôle, autre format', autre: '+ Autre tôle',
      repris: ['epaisseur', 'type', 'nuance'], ordre: ['epaisseur', 'format', 'nb'], suite: 'format',
      champs: l => `<label>Épaisseur (mm)<input type="text" inputmode="decimal" data-aj="epaisseur" autocomplete="off" placeholder="10" value="${_e(l.epaisseur)}"></label>
        <label>Type<select data-aj="type"><option value="">Choisir</option>${ctx.typesTole().map(([v, n]) => `<option value="${v}"${v === l.type ? ' selected' : ''}>${_e(n)}</option>`).join('')}</select></label>
        <label>Format (mm)<input type="text" data-aj="format" list="aj-formats" autocomplete="off" placeholder="1500x3000"></label>`,
    },
  };

  const _ligne = el => lignes.find(l => l.cle === +el.closest('.aj-ligne')?.dataset.ligne);
  const _dom = l => _z('aj-lignes').querySelector(`[data-ligne="${l.cle}"]`);

  /* ── Lignes ────────────────────────────────────────────────────── */

  function _ajouterLigne(modele, lieuInitial = '') {
    const S = SORTES[sorte], l = { cle: ++suite, section: null, longueur: '', epaisseur: '', type: '', format: '', nb: 1, nuance: '' };
    if (modele) S.repris.forEach(k => { l[k] = modele[k]; });
    const lieu = lignes.length ? ctx.lireLieu(_cascade(modele || lignes[lignes.length - 1])) : lieuInitial;
    lignes.push(l);
    const div = document.createElement('div');
    div.className = `aj-ligne aj-${sorte}`;
    div.dataset.ligne = l.cle;
    div.innerHTML = `
      <div class="aj-champs">${S.champs(l)}
        <label>Nombre<input type="text" inputmode="numeric" data-aj="nb" autocomplete="off" value="1"></label>
        <label>Nuance<select data-aj="nuance"><option value="">Non précisée</option>${NUANCES.map(n => `<option${n === l.nuance ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
        <button type="button" class="aj-suppr" data-aj="supprimer" aria-label="Retirer cette ligne">✕</button>
      </div>
      <div class="aj-bas"><div class="aj-champ aj-lieu" data-aj="lieu">Rangement<div class="lieu-cascade"></div></div>
        <p class="aj-info"><span></span><button type="button" data-aj="options" aria-expanded="false">${sorte === 'tole' ? 'Chute, autre chantier ou commentaire' : 'Autre chantier ou commentaire'}</button></p></div>
      <p class="aj-faute" role="alert" hidden></p>
      <div class="aj-options" hidden></div>`;
    _z('aj-lignes').append(div);
    ctx.monterLieu(_cascade(l), lieu);
    _majLigne(l);
    return l;
  }

  function _options(l) {
    const z = _dom(l).querySelector('.aj-options');
    if (!z.childElementCount) {
      z.innerHTML = `<div class="aj-champ">Chantier de cette ligne<div data-chantier></div></div><label class="aj-champ">Commentaire<input type="text" data-commentaire maxlength="200" autocomplete="off"></label>${sorte === 'tole' ? '<label class="aj-case"><input type="checkbox" data-chute> C\'est une chute</label>' : ''}`;
      ctx.monterChantier(z.querySelector('[data-chantier]'), `aj-ch-${l.cle}`);
    }
    z.hidden = !z.hidden;
    _dom(l).querySelector('[data-aj=options]').setAttribute('aria-expanded', !z.hidden);
  }

  function _majLigne(l) {
    const x = _fautes(l) ? null : A.mesurer(l, sorte), kg = x && (x.kg ? `${_nb(x.kg)} kg` : 'poids inconnu');
    const mm = sorte === 'profil' && parseFloat(l.longueur.replace(',', '.')) >= 100 && A.lireLongueur(l.longueur);
    _dom(l).querySelector('.aj-info span').textContent = [mm ? `${_nb(mm, 3)} m` : '', x && sorte === 'tole' ? `${_nb(x.mesure, 2)} m²` : '', kg].filter(Boolean).join(' · ');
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

  const _compte = n => `${n} ${SORTES[sorte].mot}${n > 1 ? 's' : ''}`;

  function _majPied() {
    const t = A.total(lignes, sorte), ids = t.nb ? ctx.prochainsIds(sorte, sorte === 'tole' ? lignes.filter(l => !_fautes(l)).length : t.nb) : [];
    _z('aj-total').innerHTML = t.nb ? `<strong>${_compte(t.nb)} · ${_nb(t.mesure, 2)} ${SORTES[sorte].unite}${t.kg ? ` · ${_nb(t.kg, 0)} kg` : ''}</strong><small>N° prévus : ${_e(ids[0])}${ids.length > 1 ? ` à ${_e(ids[ids.length - 1])}` : ''}</small>` : '';
    const b = _z('aj-enregistrer');
    b.disabled = enCours;
    b.textContent = enCours ? 'Enregistrement…' : t.nb ? `Ajouter ${_compte(t.nb)}` : 'Ajouter';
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

  function ouvrir(categorie, lieu = '') {
    sorte = categorie;
    const S = SORTES[sorte], barres = ctx.barres();
    if (sorte === 'profil') catalogue = A.catalogue(ctx.familles(), barres);
    else _z('aj-formats').innerHTML = [...new Set([...FORMATS, ...barres.filter(b => b.categorie === 'tole' && b.statut !== 'archivee' && !b.is_chute).map(b => `${b.largeur_mm}×${b.longueur_mm}`)])].map(f => `<option value="${_e(f)}">`).join('');
    lignes = [];
    enCours = false;
    [['aj-titre', S.titre], ['aj-titre-lignes', S.lignes], ['aj-meme', S.meme], ['aj-autre', S.autre], ['aj-reserver-texte', `Réserver ces ${S.mot}s au chantier`]].forEach(([id, t]) => { _z(id).textContent = t; });
    _z('aj-lignes').innerHTML = '';
    _z('aj-erreur').hidden = true;
    ctx.monterFournisseur(_z('aj-fournisseur'), 'aj-fournisseur-choix');
    ctx.monterChantier(_z('aj-chantier'), 'aj-chantier-choix');
    _z('aj-bl').value = '';
    _z('aj-reserver').checked = false;
    _z('aj-reserver').disabled = true;
    _z('aj-note').hidden = !ctx.aValider();
    const l = _ajouterLigne(null, lieu);
    _m().classList.add('open');
    _m().querySelector('.aj-corps').scrollTop = 0;
    if (window.matchMedia('(min-width:769px)').matches) _champ(l, S.ordre[0]).focus();
  }

  function fermer() {
    if (enCours) return;
    if (lignes.some(l => l.section || l.longueur || l.epaisseur || l.format) && !confirm(`Fermer sans ajouter ces ${SORTES[sorte].mot}s ?`)) return;
    _m().classList.remove('open');
  }

  /** Un rack sans son allée ou son étage serait perdu en silence. */
  const _fauteLieu = l => !ctx.lireLieu(_cascade(l)) && _cascade(l).querySelector('.lieu-sel-rack').value ? { champ: 'lieu', message: 'Rangement incomplet : choisissez aussi l\'allée et l\'étage.' } : null;

  async function _enregistrer() {
    if (enCours) return;
    _z('aj-erreur').hidden = true;
    // Une ligne ajoutée puis laissée sans longueur ni format ne bloque pas les autres
    const S = SORTES[sorte], pleines = lignes.filter(l => _champ(l, S.suite).value.trim() || (sorte === 'profil' && !l.section && _champ(l, 'section').value));
    const utiles = pleines.length ? pleines : lignes.slice(0, 1);
    const fautes = utiles.map(l => ({ l, f: _fautes(l) || _fauteLieu(l) })).filter(x => x.f);
    fautes.forEach(({ l, f }) => _faute(l, f));
    if (fautes.length) { const c = _champ(fautes[0].l, fautes[0].f.champ); return (c.matches('input, select') ? c : c.querySelector('select')).focus(); }
    try {
      const commun = _z('aj-chantier-choix').value;
      const demandes = utiles.map(l => {
        const o = _dom(l).querySelector('.aj-options');
        return { nb: l.nb, nuance: l.nuance, lieu: ctx.lireLieu(_cascade(l)), chantier: o.querySelector('[data-chantier] select')?.value || commun,
          commentaire: o.querySelector('[data-commentaire]')?.value.trim() || '',
          ...(sorte === 'profil' ? { type: l.section.type, designation: l.section.designation, longueur: A.lireLongueur(l.longueur) }
            : { type: l.type, epaisseur: A.lireEpaisseur(l.epaisseur), format: A.lireFormat(l.format), chute: !!o.querySelector('[data-chute]')?.checked }) };
      });
      enCours = true;
      _majPied();
      await ctx.enregistrer(sorte, demandes, { fournisseur: _z('aj-fournisseur-choix').value, bl: _z('aj-bl').value.trim(), reserver: _z('aj-reserver').checked });
      _m().classList.remove('open');
    } catch (e) {
      console.error('[Ajout]', e);
      const z = _z('aj-erreur');
      z.textContent = 'Rien n\'a été ajouté : vérifiez la connexion puis réessayez. Votre saisie est gardée.';
      z.hidden = false;
      z.scrollIntoView({ block: 'nearest' });
    } finally { enCours = false; _majPied(); }
  }

  /* ── Événements ────────────────────────────────────────────────── */

  function _majReserver() {
    const un = _z('aj-chantier-choix')?.value || [..._z('aj-lignes').querySelectorAll('[data-chantier] select')].some(s => s.value);
    _z('aj-reserver').disabled = !un;
    if (!un) _z('aj-reserver').checked = false;
  }

  function _suivante(modele) {
    const l = _ajouterLigne(modele);
    _champ(l, modele ? SORTES[sorte].suite : SORTES[sorte].ordre[0]).focus();
    _dom(l).scrollIntoView({ block: 'nearest' });
  }

  /** Les lignes encore sans rangement reprennent celui qu'on vient de choisir : elles l'affichent, et chacune reste modifiable. */
  function _propagerLieu(l) {
    const lieu = ctx.lireLieu(_cascade(l));
    if (!_fauteLieu(l)) _faute(l, null);
    if (lieu) lignes.filter(x => x !== l && !_cascade(x).querySelector('.lieu-sel-rack').value).forEach(x => ctx.monterLieu(_cascade(x), lieu));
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
      const l = e.target.matches('input[data-aj]') && _ligne(e.target);
      if (!l) return;
      const v = e.target.value;
      if (e.target.dataset.aj === 'section') { l.section = null; _majLigne(l); return _proposer(e.target); }
      if (['longueur', 'epaisseur', 'format'].includes(e.target.dataset.aj)) l[e.target.dataset.aj] = v.trim();
      if (e.target.dataset.aj === 'nb') l.nb = /^\s*\d+\s*$/.test(v) ? +v : NaN;
      _majLigne(l);
    });
    m.addEventListener('change', e => {
      if (['nuance', 'type'].includes(e.target.dataset.aj)) { const l = _ligne(e.target); l[e.target.dataset.aj] = e.target.value; _majLigne(l); }
      else if (e.target.closest('.aj-lieu')) _propagerLieu(_ligne(e.target));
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
      const ordre = SORTES[sorte].ordre, rang = ordre.indexOf(champ);
      if (e.key !== 'Enter' || rang < 0) return;
      e.preventDefault();
      if (rang < ordre.length - 1) { const n = _champ(l, ordre[rang + 1]); n.focus(); return n.select(); }
      const f = _fautes(l);
      if (f) { _faute(l, f); return _champ(l, f.champ).focus(); }
      _suivante(l);
    });
  }

  return { monter, ouvrir };
})();
