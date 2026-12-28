/**
 * calculs-ajout.js — Saisie des profilés et des tôles à ajouter au stock (sans DOM), testé par tests/calculs-ajout.test.js
 */
(function (racine) {
  'use strict';
  const { nomProfil, cleProfil, clesBarre } = typeof require === 'function' ? require('./calculs-debit.js') : racine.CalculsDebit;
  const { encombrement, chercherProfils } = typeof require === 'function' ? require('./calculs-profils.js') : racine.CalculsProfils;
  const { lireFormat, DENSITE } = typeof require === 'function' ? require('./calculs-toles.js') : racine.CalculsToles;
  const MAX_M = 30;

  /** « 6 », « 6,25 m » ou « 6250 mm » → mètres. À partir de 100, un nombre sans unité est en millimètres. 0 si illisible. */
  function lireLongueur(texte) {
    const r = /^(\d+(?:\.\d+)?)(mm|m)?$/.exec(String(texte ?? '').toLowerCase().replace(/\s/g, '').replace(',', '.'));
    if (!r) return 0;
    const m = r[2] === 'mm' || (!r[2] && r[1] >= 100) ? r[1] / 1000 : Number(r[1]);
    return m <= MAX_M ? Math.round(m * 1000) / 1000 : 0;
  }

  /** Sections connues : bibliothèque puis stock, une seule fois chacune, avec le nombre de barres présentes. */
  function catalogue(familles, barres) {
    const liste = [], parCle = new Map();
    const ajouter = (type, designation, nom, pml, cotes) => {
      const x = { nom, type, designation, pml: pml || 0, stock: 0, ...cotes };
      liste.push(x);
      [cleProfil(nom), ...clesBarre({ section_type: type, designation })].forEach(c => { if (!parCle.has(c)) parCle.set(c, x); });
    };
    familles.forEach(f => f.sections.forEach(s => {
      const nom = nomProfil(s);
      if (parCle.has(cleProfil(nom))) return;
      ajouter(s.serie, s.desig.startsWith(`${s.serie} `) ? s.desig.slice(s.serie.length + 1) : s.desig, nom, s.pml, encombrement(s));
    }));
    barres.filter(b => b.categorie === 'profil' && b.section_type && b.designation).forEach(b => {
      if (!clesBarre(b).some(c => parCle.has(c))) ajouter(b.section_type, b.designation, nomProfil({ serie: b.section_type, desig: b.designation }), b.poids_ml, {});
      if (b.statut !== 'archivee') parCle.get(clesBarre(b).find(c => parCle.has(c))).stock++;
    });
    return liste;
  }

  /** Propositions pendant la saisie : d'abord le nom exact, puis les noms contenant la saisie, ce qu'on a en stock en tête. */
  function proposer(liste, saisie, max = 12) {
    const q = cleProfil(saisie);
    if (!q) return liste.filter(x => x.stock).sort((a, b) => b.stock - a.stock).slice(0, max);
    const rang = x => cleProfil(x.nom) === q ? 0 : (cleProfil(x.nom).includes(q) ? 1 : 3) + (x.stock ? 0 : 1);
    return chercherProfils(liste, saisie).map((x, i) => ({ x, i })).sort((a, b) => rang(a.x) - rang(b.x) || a.i - b.i).slice(0, max).map(({ x }) => x);
  }

  const exacte = (liste, saisie) => liste.find(x => cleProfil(x.nom) === cleProfil(saisie)) || null;

  const _mots = t => cleProfil(String(t ?? '').replace(/\s+/g, '|')).split('|').filter(Boolean);
  /** Consommables dont le nom, la référence ou la catégorie contiennent chaque mot ; sans saisie, ceux à racheter d'abord. */
  function proposerConso(liste, saisie, max = 12) {
    const mots = _mots(saisie), bas = x => !x.nouveau && x.seuil > 0 && x.qte <= x.seuil;
    return liste.filter(x => { const t = _mots(`${x.nom} ${x.reference || ''} ${x.categorie || ''}`).join(' '); return mots.every(m => t.includes(m)); })
      .sort((a, b) => (mots.length ? 0 : bas(b) - bas(a)) || a.nom.localeCompare(b.nom, 'fr')).slice(0, max);
  }

  const lireEpaisseur = texte => {
    const r = /^(\d{1,3}(?:\.\d+)?)(mm)?$/.exec(String(texte ?? '').toLowerCase().replace(/\s/g, '').replace(',', '.'));
    return r && r[1] <= 300 ? Number(r[1]) : 0;
  };
  /** Poids d'une tôle en kg, au dixième. */
  const poidsTole = (epaisseur, [largeur, longueur]) => Math.round(epaisseur * largeur * longueur * DENSITE / 1e5) / 10;

  const _nb = (nb, max = 200) => Number.isInteger(nb) && nb >= 1 && nb <= max ? null : { champ: 'nb', message: `Indiquez un nombre entre 1 et ${max}.` };

  /** Première faute de la ligne : { champ, message }, ou null. */
  const FAUTES = {
    profil({ section, longueur, nb }) {
      if (!section) return { champ: 'section', message: 'Choisissez la section dans la liste.' };
      if (!lireLongueur(longueur)) return { champ: 'longueur', message: longueur ? `Longueur non comprise. Exemple : 6,25 (${MAX_M} m au plus).` : 'Indiquez la longueur.' };
      return _nb(nb);
    },
    tole({ epaisseur, type, format, nb }) {
      if (!lireEpaisseur(epaisseur)) return { champ: 'epaisseur', message: epaisseur ? 'Épaisseur non comprise. Exemple : 10.' : 'Indiquez l\'épaisseur.' };
      if (!type) return { champ: 'type', message: 'Choisissez le type de tôle.' };
      if (!lireFormat(format)) return { champ: 'format', message: format ? 'Format non compris. Exemple : 1500x3000.' : 'Indiquez le format, par exemple 1500x3000.' };
      return _nb(nb);
    },
    conso({ section, nb }) {
      if (!section) return { champ: 'section', message: 'Choisissez l\'article dans la liste, ou créez-le.' };
      if (section.nouveau && !section.categorie) return { champ: 'categorie', message: 'Choisissez la catégorie du nouvel article.' };
      return _nb(nb, 9999);
    },
  };
  const faute = (l, categorie = 'profil') => FAUTES[categorie](l);

  /** Nombre, mesure (m ou m²) et kg d'une ligne sans faute. */
  function mesurer(l, categorie = 'profil') {
    if (categorie === 'conso') return { nb: l.nb, mesure: 0, kg: 0 };
    if (categorie === 'profil') { const m = lireLongueur(l.longueur) * l.nb; return { nb: l.nb, mesure: m, kg: m * l.section.pml }; }
    const f = lireFormat(l.format);
    return { nb: l.nb, mesure: f[0] * f[1] / 1e6 * l.nb, kg: poidsTole(lireEpaisseur(l.epaisseur), f) * l.nb };
  }

  function total(lignes, categorie = 'profil') {
    return lignes.filter(l => !faute(l, categorie)).map(l => mesurer(l, categorie))
      .reduce((t, x) => ({ nb: t.nb + x.nb, mesure: t.mesure + x.mesure, kg: t.kg + x.kg }), { nb: 0, mesure: 0, kg: 0 });
  }

  const api = { lireLongueur, catalogue, proposer, proposerConso, exacte, lireEpaisseur, lireFormat, poidsTole, faute, mesurer, total };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else racine.CalculsAjout = api;
})(typeof window !== 'undefined' ? window : globalThis);
