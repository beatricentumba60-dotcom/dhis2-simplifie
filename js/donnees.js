// Accès à DHIS2 (lecture seule), import de fichiers et stockage local.
import { periode } from './moteur.js';
import { lireClasseur, dateExcel } from './tableur.js';
export const SERVEUR = 'https://snisrdc.com';

// ---------- IndexedDB : une base locale par serveur DHIS2, pour ne jamais mélanger deux instances ----------
let base;
const ouvrir = () => base ||= new Promise((ok, ko) => {
  const r = indexedDB.open('dhis2-simplifie ' + reglages.serveur, 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('meta'); r.result.createObjectStore('cellules'); r.result.createObjectStore('journal'); };
  r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error);
});
async function tx(st, mode, fn) {
  const d = await ouvrir();
  return new Promise((ok, ko) => { const t = d.transaction(st, mode), q = fn(t.objectStore(st)); t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => ko(t.error); });
}
export const bd = {
  lire: (s, k) => tx(s, 'readonly', o => o.get(k)),
  ecrire: (s, k, v) => tx(s, 'readwrite', o => o.put(v, k)),
  tout: s => tx(s, 'readonly', o => o.getAll()),
  lot: (s, l) => tx(s, 'readwrite', o => { for (const [k, v] of l) o.put(v, k); }),
  vider: s => tx(s, 'readwrite', o => o.clear())
};

// ---------- Réglages ----------
const K = 'ds-reglages';
const lit = (s, k) => { try { return JSON.parse(s.getItem(k)); } catch { return null; } };
export const reglages = { serveur: SERVEUR, mode: 'direct', garder: false, ...(lit(localStorage, K) || {}) };
const kj = () => K + 'j ' + reglages.serveur; // un jeton par serveur
let jeton = lit(sessionStorage, kj()) || lit(localStorage, kj()) || '';
export const aJeton = () => !!jeton;
export function regler(o) { Object.assign(reglages, o); localStorage.setItem(K, JSON.stringify(reglages)); }
export async function changerServeur(s) {
  if (s === reglages.serveur) return;
  annuler(); if (base) (await base).close(); base = null; mem.clear(); noms.clear();
  regler({ serveur: s }); jeton = lit(sessionStorage, kj()) || lit(localStorage, kj()) || '';
  await initMeta();
}
export function definirJeton(j) {
  jeton = j; const v = JSON.stringify(j);
  sessionStorage.removeItem(kj()); localStorage.removeItem(kj());
  if (j) (reglages.garder ? localStorage : sessionStorage).setItem(kj(), v);
}

// ---------- Requêtes ----------
export class FichiersRequis extends Error { constructor(l) { super('Fichiers requis'); this.liens = l; } }
export class Erreur extends Error { constructor(code, m) { super(m); this.code = code; } }
export const lien = p => `${reglages.serveur}/api/${p}`;
let arret = new AbortController();
export const annuler = () => { arret.abort(); arret = new AbortController(); };

// ---------- Données publiées : lues par le robot GitHub, chiffrées, à côté de l'application ----------
export const pub = { existe: false, ouvert: false, index: null };
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function fichierPublie(n, v = Date.now()) {
  let r; try { r = await fetch(`${n}?v=${v}`, { cache: 'no-store' }); } catch { throw new Erreur('reseau', 'Pas de connexion internet. Les mois déjà ouverts restent consultables.'); }
  if (!r.ok) throw new Erreur('publie', 'Ce fichier n’est pas encore publié.');
  const b = new Uint8Array(await r.arrayBuffer()); let c;
  try { c = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.subarray(0, 12) }, pub.cle, b.subarray(12)); } catch { throw new Erreur('mdp', 'Mot de passe incorrect, ou changé depuis votre dernière visite.'); }
  return JSON.parse(await new Response(new Blob([c]).stream().pipeThrough(new DecompressionStream('gzip'))).text());
}
export async function chercherPublication() {
  try { const r = await fetch('publication.json', { cache: 'no-store' }); if (r.ok) pub.info = await r.json(); } catch { /* hors ligne */ }
  const g = await bd.lire('meta', 'publication').catch(() => null); pub.existe = !!(pub.info?.sel || g);
  if (!pub.existe) { if (reglages.mode === 'publie') regler({ mode: 'direct' }); return; }
  if (!reglages.choisi) regler({ mode: 'publie' });
  if (g) { pub.index = g.index; pub.ouvert = true; if (g.cle && pub.info?.sel === g.sel) { pub.cle = g.cle; await ouvrirPublication().catch(e => { if (e.code === 'mdp') pub.ouvert = false; }); } else if (pub.info) pub.ouvert = false; }
}
export async function ouvrirPublication(mdp) {
  if (mdp !== undefined) {
    const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(mdp), 'PBKDF2', false, ['deriveKey']);
    pub.cle = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: unb64(pub.info.sel), iterations: pub.info.iter }, k, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  }
  pub.index = await fichierPublie('index.enc'); pub.ouvert = true; regler({ mode: 'publie' });
  await poserMeta('unites', pub.index.unites); for (const [k, v] of Object.entries(pub.index.noms || {})) noms.set(k, v); await bd.ecrire('meta', 'noms', [...noms]); await bd.ecrire('meta', 'publication', { sel: pub.info.sel, cle: pub.cle, index: pub.index });
}
const moisDe = pe => { const p = periode(pe), l = []; if (p.type === 'W') return null; for (let d = new Date(p.debut); d < p.fin; d.setUTCMonth(d.getUTCMonth() + 1)) l.push(d.toISOString().slice(0, 7).replace('-', '')); return l; };
const cumuler = cs => { const l = cs.map(c => c.v), r = {}; const q = cs.map(c => c.q).filter(Boolean); if (q.length) l.push(...q); for (const d of new Set(l.flatMap(Object.keys))) { const x = l.map(z => z[d]).filter(z => z !== null && z !== undefined), s = x.reduce((p, q) => p + q, 0); r[d] = x.length ? d === 'WLSKVyA8LoY' ? s / x.length : s : null; } return r; };
async function assurerPublie(demandes, { suivi, souple }) {
  const pes = [...new Set(demandes.flatMap(d => d.pe))], I = pub.index.mois, compo = Object.fromEntries(pes.map(p => [p, moisDe(p)])), ok = pes.filter(p => compo[p]?.every(m => I[m]));
  const lus = await bd.lire('meta', 'moisLus') || {}, req = [...new Set(ok.flatMap(p => compo[p]))].filter(m => lus[m] !== I[m]); let n = 0;
  if (req.length) {
    suivi(0, req.length, 'Ouverture des mois');
    for (const m of req) {
      let j; try { j = await fichierPublie(`d/${m}.enc`, I[m]); } catch (e) { if (e.code === 'reseau' && lus[m]) continue; if (souple) { suivi(1, 1); break; } throw e; }
      const lot = Object.entries(j.v).map(([ou, v]) => [cle(ou, m), { t: I[m], v: Object.fromEntries(j.dx.map((d, k) => [d, v[k]])), ...(j.q?.[ou] ? { q: j.q[ou] } : {}) }]);
      for (const u of pub.index.unites) if (!j.v[u.id]) lot.push([cle(u.id, m), { t: I[m], v: Object.fromEntries(j.dx.map(d => [d, null])) }]);
      for (const [k, c] of lot) mem.set(k, c); await bd.lot('cellules', lot); lus[m] = I[m]; await bd.ecrire('meta', 'moisLus', lus); suivi(++n, req.length, 'Ouverture des mois');
    }
  }
  const ous = [...new Set(demandes.flatMap(d => d.ou))]; await charger(ous.flatMap(o => ok.flatMap(p => compo[p].map(m => cle(o, m)))));
  for (const p of ok) if (compo[p].length > 1) for (const o of ous) { const l = compo[p].map(m => mem.get(cle(o, m))); if (l.every(Boolean)) mem.set(cle(o, p), { t: Math.min(...l.map(c => c.t)), v: cumuler(l) }); }
  if (!souple && !ok.length) {
    const m = Object.keys(I).sort(), sem = pes.some(p => !compo[p]);
    throw new Erreur('publie', sem ? 'Les données publiées sont mensuelles. Choisissez un mois, un trimestre, un semestre ou une année.' : `Cette période n’est pas entièrement publiée. Mois disponibles : de ${periode(m[0]).nom} à ${periode(m.at(-1)).nom}${m.length < 24 ? ` (${m.length} mois)` : ''}. Un trimestre ou une année demande tous ses mois.`);
  }
}
export async function changementsPublies(prov) {
  const j = await fichierPublie(`c/${prov}.enc`, pub.index.chg.t); for (const [k, v] of Object.entries(j.n)) if (v) noms.set(k, v);
  await bd.ecrire('meta', 'noms', [...noms]);
  const l = j.l.map(x => ({ dataElement: x[0], period: x[1], orgUnit: x[2], categoryOptionCombo: x[3], value: x[4], storedBy: x[5], created: x[6], lastUpdated: x[7], deleted: !!x[8], attributeOptionCombo: x[9], zones: [prov, j.z[x[2]]].filter(Boolean) }));
  await journaliser(l); return l.length;
}

export async function get(p, delai = 240000) {
  if (reglages.mode === 'publie') throw new Erreur('publie', 'Cette information n’est pas dans les données publiées. Elle demande une connexion directe à DHIS2.');
  if (reglages.mode === 'fichiers') throw new FichiersRequis([p]);
  if (!jeton) throw new Erreur('jeton', 'Aucun jeton d’accès enregistré.');
  const c = new AbortController(), s = arret.signal, stop = () => c.abort('annule');
  const t = setTimeout(() => c.abort('delai'), delai); s.addEventListener('abort', stop);
  try {
    const r = await fetch(lien(p), { method: 'GET', credentials: 'omit', cache: 'no-store', signal: c.signal, headers: { Accept: 'application/json', Authorization: 'ApiToken ' + jeton } });
    if (r.status === 401) throw new Erreur('401', 'DHIS2 refuse le jeton : il est incorrect, expiré ou limité à un autre site.');
    if (r.status === 403) throw new Erreur('403', 'Votre compte DHIS2 n’a pas accès à ces données.');
    if (r.status === 409) { const j = await r.json().catch(() => ({})); throw new Erreur('409', 'DHIS2 refuse la requête : ' + (j.message || 'conflit')); }
    if (!r.ok) throw new Erreur(String(r.status), 'DHIS2 a répondu avec l’erreur ' + r.status + '.');
    return await r.json();
  } catch (e) {
    if (e instanceof Erreur) throw e;
    if (c.signal.aborted) throw c.signal.reason === 'delai' ? new Erreur('delai', 'DHIS2 n’a pas répondu à temps. Réessayez avec une période ou un territoire plus petit.') : new Erreur('annule', 'Calcul arrêté.');
    if (!navigator.onLine) throw new Erreur('reseau', 'Pas de connexion internet. Les données déjà téléchargées restent consultables.');
    throw new Erreur('cors', 'Le navigateur n’a pas pu lire la réponse de DHIS2. Le plus souvent, l’adresse de cette application n’est pas encore autorisée sur le serveur.');
  } finally { clearTimeout(t); s.removeEventListener('abort', stop); }
}

// ---------- Cellules analytiques : (territoire, période) -> { dx: valeur|null } ----------
const mem = new Map(); export const noms = new Map();
const cle = (ou, pe) => ou + '|' + pe;
export const lecteur = (ou, pe) => { const c = mem.get(cle(ou, pe))?.v || {}; return dx => c[dx]; };
export const dateCellule = (ou, pe) => mem.get(cle(ou, pe))?.t;
export const disponible = (ou, pe) => mem.has(cle(ou, pe));
async function charger(cles) {
  const m = cles.filter(k => !mem.has(k)); if (!m.length) return;
  const l = await Promise.all(m.map(k => bd.lire('cellules', k).catch(() => null)));
  m.forEach((k, n) => { if (l[n]) mem.set(k, l[n]); });
}
export const precharger = (ous, pes) => reglages.mode === 'publie' ? assurerPublie([{ pe: pes, ou: ous }], { suivi: () => {}, souple: true }) : charger(ous.flatMap(o => pes.map(p => cle(o, p))));
async function integrer(j) {
  const dim = j.metaData?.dimensions; if (!dim?.dx || !dim.pe || !dim.ou) throw new Error('Ce fichier analytics ne contient pas ses dimensions.');
  for (const [k, v] of Object.entries(j.metaData.items || {})) if (v?.name) noms.set(k, v.name);
  const t = Date.now(), touche = new Set(), col = Object.fromEntries(j.headers.map((h, n) => [h.name, n]));
  for (const ou of dim.ou) for (const pe of dim.pe) {
    const k = cle(ou, pe), c = mem.get(k) || { v: {}, t }; c.t = t; for (const d of dim.dx) c.v[d] = null; mem.set(k, c); touche.add(k);
  }
  for (const r of j.rows) { const c = mem.get(cle(r[col.ou], r[col.pe])); if (c) c.v[r[col.dx]] = +r[col.value]; }
  await bd.lot('cellules', [...touche].map(k => [k, mem.get(k)]));
  await bd.ecrire('meta', 'noms', [...noms]);
}
const paquets = (l, n) => Array.from({ length: Math.ceil(l.length / n) }, (_, k) => l.slice(k * n, k * n + n));
const perime = (c, pe) => reglages.mode === 'direct' && navigator.onLine && Date.now() - c.t > (Date.now() - periode(pe).fin > 200 * 864e5 ? 30 : 1) * 864e5;

// demandes : [{ dx, pe, ou }] (listes). Télécharge ce qui manque.
export async function assurer(demandes, { force = false, suivi = () => {}, souple = false } = {}) {
  if (reglages.mode === 'publie') return assurerPublie(demandes, { suivi, souple });
  await charger([...new Set(demandes.flatMap(d => d.ou.flatMap(o => d.pe.map(p => cle(o, p)))))]);
  if (souple && reglages.mode === 'fichiers' && demandes.some(d => d.ou.some(o => d.pe.some(p => disponible(o, p))))) return; // on montre ce qui est déjà importé
  const req = [];
  for (const d of demandes) {
    const manque = [...new Set(d.dx)].filter(x => d.ou.some(o => d.pe.some(p => { const c = mem.get(cle(o, p)); return force || !c || !(x in c.v) || perime(c, p); })));
    // Les taux de rapportage se demandent à part des données
    const rap = manque.filter(x => /\.[A-Z_]+$/.test(x) && x.includes('REPORT')), don = manque.filter(x => !rap.includes(x) && !x.includes('.')), des = manque.filter(x => !rap.includes(x) && x.includes('.'));
    const fic = reglages.mode === 'fichiers', n = d.ou.length * d.pe.length > 60 ? 12 : fic ? 100 : 40; // moins de fichiers à enregistrer
    for (const g of [...paquets(don, n), ...paquets(rap, 20), ...paquets(des, fic ? 40 : 12)]) for (const ous of paquets(d.ou, 60))
      req.push(`analytics.json?dimension=dx:${g.join(';')}&dimension=pe:${d.pe.join(';')}&dimension=ou:${ous.join(';')}`);
  }
  if (!req.length) return;
  if (reglages.mode === 'fichiers') throw new FichiersRequis(req);
  let fait = 0; suivi(0, req.length);
  const file = [...req], travail = async () => { while (file.length) { await integrer(await get(file.shift())); suivi(++fait, req.length); } };
  await Promise.all([travail(), travail()]); // deux à la fois, pour ménager le serveur national
}

// ---------- Métadonnées ----------
export const meta = { unites: [], ind: [], groupes: [], ds: [] };
const P = {
  unites: 'organisationUnits.json?paging=false&fields=id,name,level,parent[id]&filter=level:le:3',
  ind: 'indicators.json?paging=false&fields=id,name,numerator,denominator,numeratorDescription,denominatorDescription,indicatorType[factor],annualized',
  groupes: 'indicatorGroups.json?paging=false&fields=id,name,indicators[id]',
  ds: 'dataSets.json?paging=false&fields=id,name,periodType'
};
const CLES = { unites: 'organisationUnits', ind: 'indicators', groupes: 'indicatorGroups', ds: 'dataSets' };
const propre = n => n.replace(/^[a-z]{2} (?=[A-Z])/, '').replace(/ (Province|Zone de Sant[ée]|Aire de Sant[ée])$/i, '');
export const nomU = id => propre(uniteDe(id)?.name || noms.get(id) || id);
export const uniteDe = id => meta.unites.find(x => x.id === id);
export const enfants = id => meta.unites.filter(x => x.parent?.id === id).sort((a, b) => propre(a.name).localeCompare(propre(b.name), 'fr'));
export const pays = () => meta.unites.find(x => x.level === 1);
export async function initMeta() {
  for (const k in P) meta[k] = await bd.lire('meta', k).catch(() => null) || [];
  for (const [k, v] of await bd.lire('meta', 'noms').catch(() => null) || []) noms.set(k, v);
}
async function poserMeta(k, l) { meta[k] = l; await bd.ecrire('meta', k, l); }
export async function exigerMeta(...ks) {
  const m = ks.filter(k => !meta[k].length); if (!m.length) return;
  if (reglages.mode === 'publie') return; if (reglages.mode === 'fichiers') throw new FichiersRequis(m.map(k => P[k]));
  for (const k of m) await poserMeta(k, (await get(P[k]))[CLES[k]]);
}
export async function rafraichirMeta() { for (const k in P) await poserMeta(k, (await get(P[k]))[CLES[k]]); }
export async function nommer(type, ids) {
  const m = [...new Set(ids)].filter(x => x && !noms.has(x));
  const req = paquets(m, 100).map(g => `${type}.json?paging=false&fields=id,name&filter=id:in:[${g.join(',')}]`);
  if (!req.length || reglages.mode === 'publie') return; if (reglages.mode === 'fichiers') throw new FichiersRequis(req);
  for (const r of req) for (const x of (await get(r))[type]) noms.set(x.id, x.name);
  await bd.ecrire('meta', 'noms', [...noms]);
}
export async function testerConnexion() { const m = await get('me.json?fields=name,username,organisationUnits[name]', 30000); await rafraichirMeta(); return m; }

// ---------- Import de fichiers JSON enregistrés depuis DHIS2 ----------
// Classeur « Tableau_de_bord_SNIS_DHIS2 » actualisé par Power Query
export async function importerClasseur(tampon) {
  const { Données: L = [], Changements: H = [] } = await lireClasseur(tampon, ['Données', 'Changements']), bilan = [];
  if (L[0]?.[1] === 'Code' && L.length > 1) {
    const T = L[0], dx = T.slice(7), uni = new Map(meta.unites.map(u => [u.id, u])), par = new Map(), lot = new Map(), t = +dateExcel(L[1][6]) || Date.now(); let der = '';
    const poser = (ou, pe, v) => { const k = cle(ou, pe), c = mem.get(k) || { v: {} }; c.t = t; Object.assign(c.v, v); mem.set(k, c); lot.set(k, c); };
    for (const r of L.slice(1)) {
      if (!r[1] || !r[5]) continue;
      const j = dateExcel(r[5]), pe = j.getFullYear() + String(j.getMonth() + 1).padStart(2, '0'), v = {}; dx.forEach((d, n) => { v[d] = typeof r[7 + n] === 'number' ? r[7 + n] : null; });
      uni.set(r[1], { id: r[1], name: r[2], level: r[0], ...(r[4] ? { parent: { id: r[4] } } : {}) });
      poser(r[1], pe, v); if (pe > der) der = pe; (par.get(r[1]) || par.set(r[1], {}).get(r[1]))[pe] = v;
    }
    if (!lot.size) throw new Error('La feuille Données ne contient aucune ligne lisible.');
    // Trimestres, semestres et années dont tous les mois sont présents
    const pad = m => String(m).padStart(2, '0');
    for (const [ou, m] of par) for (const a of new Set(Object.keys(m).map(p => p.slice(0, 4)))) for (const [n, nom] of [[3, 'Q'], [6, 'S'], [12, '']]) for (let k = 0; k < 12 / n; k++) {
      const ms = Array.from({ length: n }, (_, i) => m[a + pad(k * n + i + 1)]); if (ms.some(x => !x)) continue;
      poser(ou, a + (nom && nom + (k + 1)), Object.fromEntries(dx.map(d => { const x = ms.map(z => z[d]).filter(z => z !== null), s = x.reduce((p, q) => p + q, 0); return [d, x.length ? d === 'WLSKVyA8LoY' ? s / x.length : s : null]; })));
    }
    await poserMeta('unites', [...uni.values()]); await bd.lot('cellules', [...lot]);
    bilan.push(`${L.length - 1} lignes de données, dernier mois ${periode(der).nom}`); importerClasseur.mois = der;
  }
  if (H[0]?.[0] === 'Survenu le' && H.length > 1) {
    const l = H.slice(1).filter(r => r[0] && r[11]).map(r => {
      for (const [c, n] of [[11, 3], [12, 4], [13, 6]]) if (r[c] && r[n]) noms.set(r[c], r[n]);
      const h = dateExcel(r[0]).toISOString(), c = r[9] ? dateExcel(r[9]).toISOString() : h;
      return { lastUpdated: h, created: r[2] === 'Modification' && c === h ? new Date(0).toISOString() : c, storedBy: String(r[1] ?? ''), deleted: r[2] === 'Suppression', dataElement: r[11], categoryOptionCombo: r[12], orgUnit: r[13], attributeOptionCombo: r[14], period: String(r[7]), value: String(r[8] ?? ''), comment: r[10] };
    });
    const n = await journaliser(l); await bd.ecrire('meta', 'noms', [...noms]); bilan.push(`${l.length} changements, dont ${n} nouveaux`);
  }
  if (!bilan.length) throw new Error('Le classeur ne contient pas encore de données. Dans Excel, cliquez sur Données, Actualiser tout, enregistrez, puis réimportez-le.');
  regler({ mode: 'fichiers', choisi: true }); return bilan.join(' ; ');
}
export async function importer(texte) {
  let j; try { j = JSON.parse(texte); } catch { throw new Error('Ce fichier n’est pas du JSON. Enregistrez la page DHIS2 au format JSON, sans la convertir.'); }
  if (j.headers && j.rows) { await integrer(j); return `${j.rows.length} valeurs`; }
  if (Array.isArray(j.dataValues)) { const n = await journaliser(j.dataValues); return `${j.dataValues.length} saisies, dont ${n} nouvelles`; }
  for (const k in CLES) if (Array.isArray(j[CLES[k]])) {
    if (k === 'unites' && !j.organisationUnits.some(x => x.level)) break;
    await poserMeta(k, j[CLES[k]]); return `${j[CLES[k]].length} éléments`;
  }
  for (const k of ['dataElements', 'categoryOptionCombos', 'organisationUnits']) if (Array.isArray(j[k])) {
    for (const x of j[k]) noms.set(x.id, x.name); await bd.ecrire('meta', 'noms', [...noms]); return `${j[k].length} noms`;
  }
  throw new Error('Contenu non reconnu.');
}

// ---------- Journal des changements ----------
const cleV = x => [x.dataElement, x.period, x.orgUnit, x.categoryOptionCombo, x.attributeOptionCombo].join('|');
export async function journaliser(l, zone) {
  const vus = new Map((await bd.tout('journal')).map(x => [x.k, x])), lot = []; let n = 0;
  for (const x of l) {
    const k = cleV(x), h = x.lastUpdated, a = vus.get(k);
    if (a && a.h >= h) { if (zone && !a.z?.includes(zone)) { a.z = [...(a.z || []), zone]; lot.push([k, a]); } continue; }
    const type = x.deleted ? 'Suppression' : Math.abs(new Date(x.lastUpdated) - new Date(x.created)) > 60000 || a ? 'Modification' : 'Ajout';
    const e = { k, h, type, de: x.dataElement, pe: x.period, ou: x.orgUnit, co: x.categoryOptionCombo, v: x.value, av: a ? a.v : null, c: x.storedBy || 'inconnu', cree: x.created, com: x.comment || '', z: x.zones || (zone ? [zone] : a?.z || []) };
    vus.set(k, e); lot.push([k, e]); n++;
  }
  if (vus.size > 80000) { // on ne garde que les 60 000 changements les plus récents
    const g = [...vus.values()].sort((p, q) => p.h < q.h ? 1 : -1).slice(0, 60000); await bd.vider('journal'); await bd.lot('journal', g.map(e => [e.k, e])); return n;
  }
  await bd.lot('journal', lot); return n;
}
export const cheminChangements = (ds, ou, jours) => `dataValueSets.json?${ds.map(d => 'dataSet=' + d).join('&')}&orgUnit=${ou}&children=true&lastUpdatedDuration=${jours}d&includeDeleted=true`;
export const cheminAudit = e => `audits/dataValue.json?de=${e.de}&ou=${e.ou}&pe=${e.pe}&co=${e.co}&pageSize=50`;
