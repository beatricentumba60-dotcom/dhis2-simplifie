/* Publication de DHIS2 SIMPLIFIE : lit DHIS2 (GET seulement), chiffre, écrit dans sortie/.
   Le journal de GitHub est public : on n'y écrit que des nombres, jamais une donnée, un compte ni un secret. */
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import zlib from 'node:zlib'; import { fileURLToPath } from 'node:url';
const ICI = path.dirname(fileURLToPath(import.meta.url)), RACINE = path.join(ICI, '..'), SORTIE = process.env.SORTIE || path.join(RACINE, 'sortie'), SITE = path.join(RACINE, 'site');
const { PHARES, COHERENCES, TRACEURS, TRIMESTRIELS, version } = await import(path.join(SITE, 'js/indicateurs.js')), M = await import(path.join(SITE, 'js/moteur.js'));
const C = { ...JSON.parse(fs.readFileSync(path.join(ICI, 'reglages.json'), 'utf8')), ...(process.env.SERVEUR ? { serveur: process.env.SERVEUR } : {}) };
const JETON = (process.env.DHIS2_JETON || '').trim(), MDP = process.env.MOT_DE_PASSE || '', ITER = 600000, DEBUT = Date.now();
const dire = t => console.log(`[${Math.round((Date.now() - DEBUT) / 6e4)} min] ${t}`), arret = t => { console.error('ARRÊT : ' + t); process.exit(1); };
process.on('uncaughtException', e => arret('DHIS2 non lu : ' + e.message));
if (!JETON) arret('le secret DHIS2_JETON manque (Settings, Secrets and variables, Actions).');
if (MDP.length < 12) arret('le secret MOT_DE_PASSE manque ou compte moins de 12 caractères.');
const reste = () => C.duree_maximale_minutes * 6e4 - (Date.now() - DEBUT), pause = ms => new Promise(r => setTimeout(r, ms));

// ---------- DHIS2 ----------
class Refus extends Error {}
async function lire(chemin, essais = 3) {
  for (let e = 1; ; e++) {
    try {
      const r = await fetch(`${C.serveur}/api/${chemin}`, { headers: { Authorization: 'ApiToken ' + JETON, Accept: 'application/json' }, redirect: 'manual', signal: AbortSignal.timeout(280000) });
      if (r.status === 401 || (r.status >= 300 && r.status < 400)) arret('DHIS2 refuse le jeton : vérifiez qu’il n’est pas expiré, qu’il autorise GET et qu’il n’est limité ni à une adresse IP ni à un site.');
      if (r.status === 403 || r.status === 404 || r.status === 409) throw new Refus('DHIS2 a répondu ' + r.status);
      if (!r.ok) throw new Error('DHIS2 a répondu ' + r.status);
      return await r.json();
    } catch (x) { if (x instanceof Refus || e >= essais) throw x; await pause(process.env.SERVEUR ? 10 : 15000 * e); }
  }
}

// ---------- Chiffrement : PBKDF2-SHA256 + AES-256-GCM. Fichier = iv (12 octets) + données gzip chiffrées ----------
let sel, cle;
const deriver = s => crypto.pbkdf2Sync(Buffer.from(MDP, 'utf8'), s, ITER, 32, 'sha256');
function chiffrer(o) { const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', cle, iv); return Buffer.concat([iv, c.update(zlib.gzipSync(JSON.stringify(o), { level: 9 })), c.final(), c.getAuthTag()]); }
function dechiffrer(b) { const d = crypto.createDecipheriv('aes-256-gcm', cle, b.subarray(0, 12)); d.setAuthTag(b.subarray(-16)); return JSON.parse(zlib.gunzipSync(Buffer.concat([d.update(b.subarray(12, -16)), d.final()]))); }
const ecrire = (n, o) => { const f = path.join(SORTIE, n); fs.mkdirSync(path.dirname(f), { recursive: true }); const b = chiffrer(o); fs.writeFileSync(f, b); return b.length; };

let index = { mois: {} };
try {
  const p = JSON.parse(fs.readFileSync(path.join(SORTIE, 'publication.json'), 'utf8')); sel = Buffer.from(p.sel, 'base64'); if (p.iter !== ITER) throw 0;
  cle = deriver(sel); index = dechiffrer(fs.readFileSync(path.join(SORTIE, 'index.enc'))); dire(`Reprise : ${Object.keys(index.mois).length} mois déjà publiés.`);
} catch {
  sel = crypto.randomBytes(16); cle = deriver(sel); dire('Première publication, ou mot de passe changé : toutes les données sont relues.');
}
for (const d of ['d', 'c']) for (const f of fs.existsSync(path.join(SORTIE, d)) ? fs.readdirSync(path.join(SORTIE, d)) : []) if (d === 'c' || !index.mois[f.slice(0, 6)]) fs.rmSync(path.join(SORTIE, d, f));

// ---------- Territoires ----------
const unites = (await lire('organisationUnits.json?paging=false&fields=id,name,level,parent[id]&filter=level:le:3')).organisationUnits;
if (!unites?.some(u => u.level === 1)) arret('ce compte DHIS2 ne voit pas le niveau national.');
index.unites = unites; const connus = new Set(unites.map(u => u.id)); dire(`${unites.length} territoires.`);

// ---------- Données d'un mois ----------
function besoins(pe) {
  const s = new Set(TRACEURS.map(t => t[0])), f = x => M.dxFormule(x, pe).forEach(d => s.add(d));
  for (const i of PHARES) { const v = version(i, pe); f(v.num); f(v.den); } for (const c of COHERENCES) { f(c[1]); f(c[2]); }
  if (pe < '202401') for (const d of TRIMESTRIELS) s.delete(d); // lus par trimestre
  return [...s];
}
async function lot(dx, pe, ou = 'LEVEL-1;LEVEL-2;LEVEL-3') {
  try { const j = await lire(`analytics.json?dimension=dx:${dx.join(';')}&dimension=pe:${pe}&dimension=ou:${ou}&skipMeta=true&paging=false`, 2), n = Object.fromEntries(j.headers.map((h, k) => [h.name, k])); return j.rows.map(r => [r[n.dx], r[n.ou], +r[n.value]]); }
  catch (e) { // demande trop lourde ou refusée : on la partage
    if (ou.includes(';')) { const r = []; for (const o of ou.split(';')) r.push(...await lot(dx, pe, o)); return r; }
    if (dx.length > 1 && !(e instanceof Refus)) { const m = dx.length >> 1; return [...await lot(dx.slice(0, m), pe, ou), ...await lot(dx.slice(m), pe, ou)]; }
    throw e;
  }
}
async function mois(pe) {
  const t = Date.now(), dx = besoins(pe), rap = dx.filter(d => d.includes('REPORTS')), don = dx.filter(d => !d.includes('.')), des = dx.filter(d => d.includes('.') && !d.includes('REPORTS'));
  const lots = [], n = C.donnees_par_appel; for (const [l, k] of [[don, n], [rap, 10], [des, Math.ceil(n / 2)]]) for (let i = 0; i < l.length; i += k) lots.push(l.slice(i, i + k));
  const pos = new Map(dx.map((d, i) => [d, i])), v = new Map(), file = [...lots]; let nb = 0;
  const travail = async () => { while (file.length) for (const [d, o, x] of await lot(file.shift(), pe)) { if (!connus.has(o)) continue; if (!v.has(o)) v.set(o, Array(dx.length).fill(null)); v.get(o)[pos.get(d)] = x; nb++; } };
  await Promise.all([travail(), travail()]); // deux demandes à la fois, pas plus : serveur national
  const q = {}; let nq = 0;
  if (pe < '202401' && +pe.slice(4) % 3 === 0) for (let i = 0; i < TRIMESTRIELS.length; i += 10) for (const [d, o, x] of await lot(TRIMESTRIELS.slice(i, i + 10), `${pe.slice(0, 4)}Q${+pe.slice(4) / 3}`)) if (connus.has(o)) { (q[o] ||= {})[d] = x; nq++; }
  if (!nb && !nq) { dire(`${pe} : aucune donnée, mois ignoré.`); return; }
  const o = ecrire(`d/${pe}.enc`, { dx, v: Object.fromEntries(v), ...(nq ? { q } : {}) }); index.mois[pe] = Date.now();
  dire(`${pe} : ${nb} valeurs, ${v.size} territoires, ${Math.round(o / 1024)} Ko, lu en ${Math.round((Date.now() - t) / 1000)} s.`);
}

// ---------- Changements : ajouts, modifications, suppressions, par compte ----------
async function changements() {
  const t = Date.now(), noms = {}, r = [], pays = unites.find(u => u.level === 1);
  const fosa = new Map((await lire('organisationUnits.json?paging=false&fields=id,name,path&filter=level:ge:4')).organisationUnits.map(u => [u.id, [u.name, u.path.split('/')[3]]]));
  for (const k of C.canevas_suivis) for (const e of (await lire(`dataSets/${k}.json?fields=dataSetElements[dataElement[id,name]]`)).dataSetElements) noms[e.dataElement.id] = e.dataElement.name;
  const cocs = Object.fromEntries((await lire('categoryOptionCombos.json?paging=false&fields=id,name')).categoryOptionCombos.map(x => [x.id, x.name]));
  const compter = l => { const mod = l.filter(x => !x[8] && new Date(x[7]) - new Date(x[6]) > 6e4).length, sup = l.filter(x => x[8]).length; return { aj: l.length - mod - sup, mod, sup, c: new Set(l.map(x => x[5])).size, h: l.reduce((a, x) => x[7] > a ? x[7] : a, '') }; };
  for (const p of unites.filter(u => u.level === 2 && u.parent?.id === pays.id)) try {
    const l = ((await lire(`dataValueSets.json?${C.canevas_suivis.map(k => 'dataSet=' + k).join('&')}&orgUnit=${p.id}&children=true&lastUpdatedDuration=${C.changements_jours}d&includeDeleted=true`, 2)).dataValues || [])
      .map(x => [x.dataElement, x.period, x.orgUnit, x.categoryOptionCombo, x.value, x.storedBy || 'inconnu', x.created, x.lastUpdated, x.deleted ? 1 : 0, x.attributeOptionCombo]);
    const n = {}, z = {}; for (const x of l) { n[x[0]] = noms[x[0]]; n[x[3]] = cocs[x[3]]; const f = fosa.get(x[2]); if (f) { n[x[2]] = f[0]; z[x[2]] = f[1]; } }
    ecrire(`c/${p.id}.enc`, { l, n, z }); r.push({ id: p.id, j1: compter(l.filter(x => t - new Date(x[7]) < 864e5)), j: compter(l) });
  } catch (e) { dire('Changements d’une province non lus : ' + e.message); }
  index.chg = { t, jours: C.changements_jours, l: r }; dire(`Changements : ${r.reduce((a, x) => a + x.j.aj + x.j.mod + x.j.sup, 0)} saisies, ${r.length} provinces.`);
}
delete index.chg;
if (C.changements) try { await changements(); } catch (e) { dire('Changements non lus : ' + e.message); }

// ---------- Mois : les plus récents d'abord, puis ceux qui manquent, puis les plus anciennes lectures ----------
const now = new Date(), codes = []; let a = +C.premier_mois.slice(0, 4), m = +C.premier_mois.slice(4);
while (a * 12 + m < now.getUTCFullYear() * 12 + now.getUTCMonth() + 1) { codes.push(a + String(m).padStart(2, '0')); if (++m > 12) { m = 1; a++; } } // mois terminés
const rec = codes.slice(-C.mois_actualises_chaque_nuit).reverse(), manque = codes.filter(p => !rec.includes(p) && !index.mois[p]).reverse(), vieux = codes.filter(p => !rec.includes(p) && index.mois[p] && Date.now() - index.mois[p] > (codes.length - codes.indexOf(p) > 18 ? 90 : 7) * 864e5) // les années anciennes changent peu.sort((x, y) => index.mois[x] - index.mois[y]);
let pire = 0, echecs = 0;
for (const p of [...rec, ...manque, ...vieux]) {
  if (reste() < pire * 1.2) { dire('Durée prévue atteinte : la suite à la prochaine publication.'); break; }
  const t = Date.now(); try { await mois(p); echecs = 0; } catch (e) { dire(`${p} non lu : ${e.message}`); if (++echecs >= 3) { dire('Trois échecs de suite : on arrête là.'); break; } } pire = Math.max(pire, Date.now() - t);
}
try { // noms des données brutes, pour les fiches d'indicateur
  const ids = codes.flatMap(besoins).filter(d => !d.includes('REPORTS')), noms = {};
  for (const [type, l] of [['dataElements', ids.map(d => d.split('.')[0])], ['categoryOptionCombos', ids.map(d => d.split('.')[1]).filter(Boolean)]]) {
    const u = [...new Set(l)]; for (let i = 0; i < u.length; i += 80) for (const x of (await lire(`${type}.json?paging=false&fields=id,name&filter=id:in:[${u.slice(i, i + 80).join(',')}]`))[type]) noms[x.id] = x.name;
  }
  index.noms = noms;
} catch (e) { dire('Noms des données non lus : ' + e.message); }
if (!Object.keys(index.mois).length) arret('aucun mois n’a pu être lu.');

// ---------- Site ----------
for (const f of fs.readdirSync(SORTIE)) if (!['d', 'c', '.git'].includes(f)) fs.rmSync(path.join(SORTIE, f), { recursive: true });
fs.cpSync(SITE, SORTIE, { recursive: true });
index.publie = Date.now(); index.serveur = C.serveur; ecrire('index.enc', index);
fs.writeFileSync(path.join(SORTIE, 'publication.json'), JSON.stringify({ sel: sel.toString('base64'), iter: ITER }));
dire(`Terminé : ${Object.keys(index.mois).length} mois publiés sur ${codes.length}.`);
