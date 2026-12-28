/**
 * calculs-ajout.js — Saisie des profilés à ajouter au stock (sans DOM), testé par tests/calculs-ajout.test.js
 */
(function (racine) {
  'use strict';
  const { nomProfil, cleProfil, clesBarre } = typeof require === 'function' ? require('./calculs-debit.js') : racine.CalculsDebit;
  const { encombrement, chercherProfils } = typeof require === 'function' ? require('./calculs-profils.js') : racine.CalculsProfils;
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

  /** Première faute de la ligne : { champ, message }, ou null. */
  function faute({ section, longueur, nb }) {
    if (!section) return { champ: 'section', message: 'Choisissez la section dans la liste.' };
    if (!lireLongueur(longueur)) return { champ: 'longueur', message: longueur ? `Longueur non comprise. Exemple : 6,25 (${MAX_M} m au plus).` : 'Indiquez la longueur.' };
    if (!(Number.isInteger(nb) && nb >= 1 && nb <= 200)) return { champ: 'nb', message: 'Indiquez un nombre entre 1 et 200.' };
    return null;
  }

  function total(lignes) {
    return lignes.filter(l => !faute(l)).reduce((t, l) => {
      const m = lireLongueur(l.longueur) * l.nb;
      return { nb: t.nb + l.nb, m: t.m + m, kg: t.kg + m * l.section.pml };
    }, { nb: 0, m: 0, kg: 0 });
  }

  const api = { lireLongueur, catalogue, proposer, exacte, faute, total };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else racine.CalculsAjout = api;
})(typeof window !== 'undefined' ? window : globalThis);
