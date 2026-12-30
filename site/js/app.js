import { PHARES, version, DOMAINES, SOURCES, COHERENCES, TRACEURS } from './indicateurs.js';
import * as M from './moteur.js';
import * as D from './donnees.js';

const $ = (s, r = document) => r.querySelector(s), vue = $('#vue'), fiche = $('#fiche');
const h = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const nf = (v, d) => v === null || v === undefined ? '–' : v.toLocaleString('fr-FR', { maximumFractionDigits: d, minimumFractionDigits: 0 });
const val = (v, ind) => nf(v, ind.u === '%' ? 1 : ind.f === 1 && Math.abs(v) >= 100 ? 0 : Math.abs(v) < 10 ? 2 : 1);
const maj = s => s[0].toUpperCase() + s.slice(1);
const dt = s => new Date(s).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });

// ---------- État ----------
const an = new Date().getFullYear();
const E = { ou: '', type: 'M', pe: '', mode: 'fiche', dom: '', groupe: '', jours: 1, ds: '', compte: '', chg: '', page: 0 };
try { Object.assign(E, JSON.parse(localStorage.getItem('ds-etat')) || {}); } catch { /* premier lancement */ }
const garder = () => localStorage.setItem('ds-etat', JSON.stringify(E));
if (!E.pe) { const d = new Date(); d.setMonth(d.getMonth() - 2, 1); E.pe = d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0'); }
const PAYS = () => D.pays()?.id || '';
const ou = () => D.uniteDe(E.ou) ? E.ou : PAYS();
const route = () => ['indicateurs', 'qualite', 'changements', 'formules', 'connexion'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'indicateurs';
let export_ = null, tour = 0;

// ---------- Filtres communs ----------
function filtres() {
  const z = $('#filtres'), r = route(), sans = r === 'formules' || r === 'connexion';
  z.hidden = sans || !D.meta.unites.length; if (z.hidden) return;
  const cur = D.uniteDe(ou()), prov = cur.level === 2 ? cur.id : cur.level === 3 ? cur.parent.id : '', a = E.pe.slice(0, 4);
  const opt = (l, s) => l.map(([v, t]) => `<option value="${h(v)}"${v === s ? ' selected' : ''}>${h(t)}</option>`).join('');
  const pes = M.periodesAnnee(E.type, +a).filter(p => +M.periode(p).debut <= Date.now()).reverse();
  z.innerHTML = `<label>Province<select data-f="prov">${opt([['', 'RDC, niveau national'], ...D.enfants(PAYS()).map(x => [x.id, D.nomU(x.id)])], prov)}</select></label>
  <label>Zone de santé<select data-f="zone"${prov ? '' : ' disabled'}>${opt([['', prov ? 'Toute la province' : 'Choisir une province'], ...(prov ? D.enfants(prov) : []).map(x => [x.id, D.nomU(x.id)])], cur.level === 3 ? cur.id : '')}</select></label>
  ${r === 'changements' ? '' : `<label>Type de période<select data-f="type">${opt(Object.entries(M.TYPES), E.type)}</select></label>
  <label>Année<select data-f="an">${opt(Array.from({ length: an - 2009 }, (_, n) => [String(an - n), String(an - n)]), a)}</select></label>
  ${E.type === 'A' ? '' : `<label>Période<select data-f="pe">${opt(pes.map(p => [p, maj(M.periode(p).nom)]), E.pe)}</select></label>`}
  <button type="button" data-a="actualiser">Actualiser les données</button>`}`;
}
$('#filtres').addEventListener('change', e => {
  const f = e.target.dataset.f, v = e.target.value;
  if (f === 'prov') E.ou = v || PAYS();
  if (f === 'zone') { const c = D.uniteDe(ou()); E.ou = v || (c.level === 3 ? c.parent.id : c.id); }
  if (f === 'pe') E.pe = v;
  if (f === 'type' || f === 'an') {
    if (f === 'type') E.type = v;
    const l = M.periodesAnnee(E.type, f === 'an' ? +v : +E.pe.slice(0, 4)), ok = l.filter(p => M.complete(p));
    const memeMois = f === 'an' && l.find(p => p.slice(4) === E.pe.slice(4) && +M.periode(p).debut <= Date.now());
    E.pe = memeMois || ok.at(-1) || l[0];
  }
  E.page = 0; garder(); rendre();
});

// ---------- Exécution avec suivi, erreurs et mode fichiers ----------
const avance = $('#avance');
const suivi = (n, t, txt = 'Lecture de DHIS2') => { avance.hidden = n >= t; $('progress', avance).max = t; $('progress', avance).value = n; $('span', avance).textContent = `${txt} : ${n} sur ${t}`; };
async function tenter(f, cible = vue) {
  try { return await f(); } catch (e) { avance.hidden = true; if (e.code !== 'annule') console.warn(e.message); cible.insertAdjacentHTML('beforeend', probleme(e)); return null; }
}
function probleme(e) {
  if (e instanceof D.FichiersRequis) return `<div class="avis" data-requis><h2>Fichiers à importer</h2>
    <p><strong>Le plus simple</strong> : importez votre classeur Tableau_de_bord_SNIS_DHIS2, actualisé et enregistré dans Excel. Il doit contenir ce mois et ce territoire.</p><p>Sinon, connectez-vous à DHIS2 dans ce navigateur, ouvrez chaque lien, enregistrez la page (Ctrl+S), puis importez les fichiers ici. Une page peut mettre une minute à s’afficher.</p>
    <ol class="liens">${e.liens.map((l, n) => `<li><a href="${h(D.lien(l))}" target="_blank" rel="noopener">Ouvrir le fichier ${n + 1} sur ${e.liens.length}</a></li>`).join('')}</ol>
    ${zoneImport}</div>`;
  const aide = { jeton: '<p><a href="#connexion">Ouvrir la feuille Connexion</a> pour enregistrer votre jeton.</p>', 401: '<p><a href="#connexion">Vérifier le jeton</a></p>',
    mdp: '<p><a href="#connexion">Saisir le mot de passe</a></p>',
    cors: `<p>L’administrateur du DHIS2 doit ajouter <code>${h(location.origin)}</code> dans Paramètres système, Accès, liste d’autorisation CORS. En attendant, vous pouvez travailler par import de fichiers.</p><button type="button" data-a="modefichiers">Passer à l’import de fichiers</button>` }[e.code] || '';
  return `<div class="avis mal" role="alert"><p><strong>${h(e.message)}</strong></p>${aide}</div>`;
}
const zoneImport = '<label>Classeur Excel actualisé, ou fichiers JSON enregistrés depuis DHIS2<input type="file" multiple accept=".xlsx,.json,application/json,text/plain,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" data-import></label><div data-bilan role="status"></div>';

// ---------- Indicateurs ----------
const FACT = {};
function duCatalogue(x) {
  return FACT[x.id] ||= { id: x.id, dom: 'Catalogue', nom: x.name.replace(/^\d[a-z]-/, ''), num: x.numerator, den: x.denominator, f: x.indicatorType?.factor || 1, a: x.annualized ? 1 : 0, u: x.indicatorType?.factor === 100 ? '%' : '', dn: x.numeratorDescription || 'Numérateur', dd: x.denominatorDescription || 'Dénominateur', src: ['SNIS'], ref: x.id, officiel: true };
}
function choisis() {
  if (E.groupe) { const g = D.meta.groupes.find(x => x.id === E.groupe), s = new Set(g?.indicators.map(x => x.id)); return D.meta.ind.filter(x => s.has(x.id)).map(duCatalogue).sort((a, b) => a.nom.localeCompare(b.nom, 'fr')); }
  return PHARES.filter(x => !E.dom || x.dom === E.dom);
}
const trouver = id => PHARES.find(x => x.id === id) || (D.meta.ind.find(x => x.id === id) && duCatalogue(D.meta.ind.find(x => x.id === id)));
function dxs(l, pe) { const s = new Set(); for (const x of l) { const i = version(x, pe); for (const f of [i.num, i.den || '1']) try { M.dxFormule(f, pe).forEach(d => s.add(d)); } catch { /* signalé au calcul */ } } return [...s]; }
const calc = (i, o, p) => M.calculer(version(i, p), D.lecteur(o, p), p);
function etat(i, r) {
  if (r.etat === 'vide') return '<span class="etat gris">Pas de données</span>';
  if (r.etat === 'denominateur') return '<span class="etat gris">Dénominateur absent</span>';
  if (r.etat === 'erreur') return `<span class="etat gris" title="${h(r.msg)}">Non calculable</span>`;
  if (i.u === '%' && !i.officiel && r.v > 100.05) return '<span class="etat mal">Plus de 100 %, à vérifier</span>';
  if (r.v < 0) return '<span class="etat mal">Négatif, à vérifier</span>';
  if (!i.cible) return '';
  const ok = i.sens === 'min' ? r.v >= i.cible : r.v <= i.cible;
  return `<span class="etat ${ok ? 'bon' : 'mal'}">${ok ? 'Cible atteinte' : 'Hors cible'} (${i.sens === 'min' ? '≥' : '≤'} ${i.cible} ${i.u})</span>`;
}
const partielle = pe => M.complete(pe) ? '' : `<p class="avis">Cette période n’est pas terminée. Les couvertures sont rapportées à la période entière et paraissent donc plus basses qu’elles ne le seront.</p>`;

async function vueIndicateurs(force) {
  const n = ++tour, o = ou(), pe = E.pe, l = choisis(), prec = M.precedentes(pe, 2)[0], comp = E.mode === 'comparer';
  const enf = D.enfants(o), titre = `${D.nomU(o)}, ${M.periode(pe).nom}`;
  const gr = D.meta.groupes.filter(g => g.indicators.length).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  vue.innerHTML = `<div class="entete"><div><h1>${h(titre)}</h1><p class="sourd">Source : ${h(new URL(D.reglages.serveur).host)}. ${E.groupe ? 'Indicateurs du catalogue DHIS2, avec leur formule d’origine' : `${l.length} indicateurs phares calculés à partir des données brutes`}</p></div>
  <div class="outils"><label>Affichage<select data-e="mode"><option value="fiche">Tous les indicateurs</option><option value="comparer"${comp ? ' selected' : ''}${enf.length ? '' : ' disabled'}>Comparer les ${D.uniteDe(o).level === 1 ? 'provinces' : 'zones'}</option></select></label>
  <label>Thème<select data-e="theme"><option value="">Tous les indicateurs phares</option>${DOMAINES.map(d => `<option value="d:${h(d)}"${!E.groupe && E.dom === d ? ' selected' : ''}>${h(d)}</option>`).join('')}
  ${gr.length ? `<optgroup label="Catalogue DHIS2 complet">${gr.map(g => `<option value="g:${g.id}"${E.groupe === g.id ? ' selected' : ''}>${h(g.name)} (${g.indicators.length})</option>`).join('')}</optgroup>` : ''}</select></label>
  <button type="button" data-a="csv" disabled>Exporter (Excel)</button></div></div>${partielle(pe)}<div id="res"></div>`;
  const res = $('#res');
  if (comp && enf.length && !E.dom && !E.groupe) { res.innerHTML = '<p class="avis">Choisissez un thème pour comparer les territoires.</p>'; return; }
  const dem = comp && enf.length ? [{ dx: dxs(l, pe), pe: [pe], ou: [o, ...enf.map(x => x.id)] }] : [{ dx: dxs(l, pe), pe: [pe], ou: [o] }, ...(D.reglages.mode !== 'direct' ? [] : [{ dx: dxs(l, prec), pe: [prec], ou: [o] }])];
  const dessiner = () => comp && enf.length ? matrice(l, [o, ...enf.map(x => x.id)], pe) : tableau(l, o, pe, prec);
  await tenter(async () => {
    if (D.reglages.mode !== 'direct') await D.precharger([o], [prec]);
    await D.assurer(dem, { force, suivi: (a, b) => { if (n !== tour) return; suivi(a, b); if (a) res.innerHTML = dessiner(); } });
    if (n !== tour) return;
    res.innerHTML = dessiner(); $('[data-a=csv]').disabled = false;
    const t = D.dateCellule(o, pe); if (t) res.insertAdjacentHTML('beforeend', `<p class="sourd">Données lues le ${dt(t)}. Elles viennent des tables analytiques de DHIS2, mises à jour par le serveur en général chaque nuit.</p>`);
  }, res);
}
function tableau(l, o, pe, prec) {
  let dom = ''; const lignes = [['Thème', 'Indicateur', 'Valeur', 'Unité', 'Numérateur', 'Dénominateur', M.periode(prec).nom]];
  const c = l.map(i => {
    const r = calc(i, o, pe), a = calc(i, o, prec); lignes.push([i.dom, i.nom, r.v, i.u, r.num, r.den, a.v]);
    const t = i.dom !== dom && !E.groupe ? `<tr class="dom"><th colspan="6">${h(dom = i.dom)}</th></tr>` : '';
    return `${t}<tr><th scope="row"><button class="lien" type="button" data-i="${i.id}">${h(i.nom)}</button></th><td class="n"><span class="val">${val(r.v, i)}</span>${r.v === null ? '' : ` <span class="u">${h(i.u)}</span>`}</td><td>${etat(i, r)}</td><td class="n det">${nf(r.num, 0)}</td><td class="n det">${i.den === '1' ? '' : nf(r.den, 0)}</td><td class="n det">${val(a.v, i)}</td></tr>`;
  }).join('');
  export_ = { nom: 'indicateurs', lignes };
  return `<div class="cadre tableau"><table><thead><tr><th>Indicateur</th><th class="n">Valeur</th><th>Lecture</th><th class="n det">Numérateur</th><th class="n det">Dénominateur</th><th class="n det">${h(maj(M.periode(prec).nom))}</th></tr></thead><tbody>${c}</tbody></table></div>`;
}
function matrice(l, ous, pe) {
  const R = ous.map(o => l.map(i => calc(i, o, pe)));
  export_ = { nom: 'comparaison', lignes: [['Territoire', ...l.map(i => `${i.nom}${i.u ? ` (${i.u})` : ''}`)], ...ous.map((o, a) => [D.nomU(o), ...R[a].map(r => r.v)])] };
  const ext = l.map((_, c) => { const v = R.slice(1).map(r => r[c].v).filter(x => x !== null); return [Math.min(...v), Math.max(...v)]; });
  return `<p class="sourd">Plus la case est bleue, plus la valeur est élevée dans sa colonne.</p><div class="cadre matrice"><table><thead><tr><th>Territoire</th>${l.map(i => `<th class="n"><button class="lien" type="button" data-i="${i.id}">${h(i.nom)}</button><br>${h(i.u)}</th>`).join('')}</tr></thead><tbody>
  ${ous.map((o, a) => `<tr><th scope="row">${h(D.nomU(o))}${a ? '' : ' (ensemble)'}</th>${R[a].map((r, c) => { const [m, x] = ext[c], p = a && r.v !== null && x > m ? (r.v - m) / (x - m) : 0; return `<td style="background:rgba(23,105,170,${(p * .38).toFixed(2)})">${val(r.v, l[c])}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div>`;
}

// ---------- Fiche d'un indicateur ----------
const lisible = (s, pe) => { let t = s; for (const o of M.analyser(s).ops) { const d = M.dxDe(o, pe); t = t.split(`${o.type}{${o.id}}`).join('[' + nomDx(d) + ']'); } return t; };
const RAP = { ACTUAL_REPORTS: 'rapports reçus', EXPECTED_REPORTS: 'rapports attendus', ACTUAL_REPORTS_ON_TIME: 'rapports reçus à temps' };
function nomDx(d) {
  if (!d) return '?'; if (D.noms.has(d)) return D.noms.get(d); const [a, b] = d.split('.');
  return (D.noms.get(a) || D.meta.ds.find(x => x.id === a)?.name || a) + (b ? ', ' + (RAP[b] || D.noms.get(b) || b) : '');
}
async function ouvrirFiche(id) {
  const pe = E.pe, i = version(trouver(id), pe), o = ou(), r = calc(i, o, pe), pes = M.precedentes(pe, E.type === 'A' ? 5 : E.type === 'W' ? 26 : 12), enf = D.enfants(o);
  let ops = [], form; try { ops = dxs([i], pe); form = `${lisible(i.num, pe)}\n÷ ${lisible(i.den || '1', pe)}`; } catch (e) { form = `${i.num}\n÷ ${i.den}`; }
  const lire = D.lecteur(o, pe);
  fiche.innerHTML = `<button class="fermer" type="button" data-a="fermer">Fermer</button><div class="corps"><h1>${h(i.nom)}</h1><p class="sourd">${h(D.nomU(o))}, ${h(M.periode(pe).nom)}</p>
  <p><span class="grand">${val(r.v, i)}</span> <span class="u">${h(i.u)}</span> ${etat(i, r)}</p>
  ${i.note ? `<p class="avis">${h(i.note)}</p>` : ''}
  <h2>Évolution</h2><div id="evo"></div>${enf.length ? `<h2>${D.uniteDe(o).level === 1 ? 'Par province' : 'Par zone de santé'}</h2><div id="rep"></div>` : ''}
  <h2>Calcul</h2><p>${h(i.dn)}${i.dd ? ` ÷ ${h(i.dd)}` : ''}${i.f !== 1 ? ` × ${nf(i.f, 0)}` : ''}${i.a ? ' × 365 ÷ jours de la période' : ''}</p>
  <div class="cadre"><table><thead><tr><th>Donnée brute DHIS2</th><th class="n">Valeur</th></tr></thead><tbody>${ops.map(d => `<tr><th>${h(nomDx(d))}<br><code class="u">${h(d)}</code></th><td class="n">${lire(d) === undefined ? 'non lue' : lire(d) === null ? 'vide' : nf(lire(d), 1)}</td></tr>`).join('')}</tbody></table></div>
  <details><summary>Formule complète</summary><code style="white-space:pre-wrap">${h(form)}</code></details>
  <p class="sourd">Source : ${i.src.map(s => SOURCES[s].u ? `<a href="${SOURCES[s].u}" target="_blank" rel="noopener">${h(SOURCES[s].t)}</a>` : h(SOURCES[s].t)).join(' ; ')}</p>
  ${i.ref && D.reglages.mode === 'direct' ? `<p id="off"><button type="button" data-a="officiel" data-id="${i.id}">Comparer avec le calcul de DHIS2</button></p>` : ''}</div>`;
  fiche.showModal();
  const evo = $('#evo'), rep = $('#rep');
  const groupes = {}; for (const p of pes) (groupes[dxs([i], p).join()] ||= []).push(p); // le canevas peut changer en cours de série
  await tenter(async () => { await D.assurer(Object.values(groupes).map(l => ({ dx: dxs([i], l[0]), pe: l, ou: [o] })), { suivi, souple: true }); evo.innerHTML = courbe(pes.map(p => ({ p, v: calc(i, o, p).v })), i); }, evo);
  if (rep) await tenter(async () => { await D.assurer([{ dx: ops, pe: [pe], ou: enf.map(x => x.id) }], { suivi }); rep.innerHTML = barres(enf.map(x => ({ n: D.nomU(x.id), v: calc(i, x.id, pe).v })), i); }, rep);
}
function courbe(l, i) {
  const x = l.filter(d => d.v !== null); if (!x.length) return '<p class="sourd">Aucune donnée sur ces périodes.</p>';
  const W = 780, H = 210, g = 62, b = 26, mx = Math.max(...x.map(d => d.v), i.cible && i.u === '%' ? i.cible : 0) || 1, mn = Math.min(0, ...x.map(d => d.v));
  const pas = 10 ** Math.floor(Math.log10(mx - mn)), k = [1, 2, 5, 10].find(q => (mx - mn) / (pas * q) <= 4) * pas, hi = Math.ceil(mx / k) * k, lo = Math.floor(mn / k) * k;
  const X = n => g + 14 + n * (W - g - 40) / Math.max(1, l.length - 1), Y = v => 12 + (hi - v) / (hi - lo) * (H - b - 12);
  let d = '', p = false; l.forEach((q, n) => { if (q.v === null) { p = false; return; } d += `${p ? 'L' : 'M'}${X(n).toFixed(1)} ${Y(q.v).toFixed(1)}`; p = true; });
  let gr = ''; for (let v = lo; v <= hi + k / 1e6; v += k) gr += `<line x1="${g}" x2="${W}" y1="${Y(v)}" y2="${Y(v)}" stroke="${Math.abs(v) < 1e-9 ? '#8da2b3' : '#dde6ed'}"/><text x="${g - 8}" y="${Y(v) + 4}" text-anchor="end">${nf(v, 2)}</text>`;
  const c = i.cible ? `<line x1="${g}" x2="${W}" y1="${Y(i.cible)}" y2="${Y(i.cible)}" stroke="#51677a" stroke-dasharray="5 4"/><text x="${g + 4}" y="${Y(i.cible) + 15}">Cible ${i.cible}</text>` : '';
  const saut = Math.ceil(l.length / 6), court = q => M.periode(q).type === 'M' ? q.slice(4) + '/' + q.slice(2, 4) : q;
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Évolution de ${h(i.nom)}">${gr}${c}<path d="${d}" fill="none" stroke="#1769aa" stroke-width="2"/>${l.map((q, n) => `${q.v === null ? '' : `<circle cx="${X(n)}" cy="${Y(q.v)}" r="4" fill="#1769aa" stroke="#fff" stroke-width="2"/>`}<rect x="${X(n) - 20}" y="0" width="40" height="${H}" fill="transparent" data-b="${h(maj(M.periode(q.p).nom))} : ${q.v === null ? 'pas de données' : val(q.v, i) + ' ' + h(i.u)}"/>${(l.length - 1 - n) % saut ? '' : `<text x="${X(n)}" y="${H - 5}" text-anchor="middle">${court(q.p)}</text>`}`).join('')}</svg>
  <details><summary>Voir les valeurs</summary><table>${l.map(q => `<tr><th>${h(maj(M.periode(q.p).nom))}</th><td class="n">${val(q.v, i)}</td></tr>`).join('')}</table></details>`;
}
function barres(l, i) {
  l.sort((a, b) => (b.v ?? -Infinity) - (a.v ?? -Infinity)); const m = Math.max(...l.map(x => x.v ?? 0), 1e-9);
  return `<div class="barres">${l.map(x => `<span>${h(x.n)}</span><span>${x.v > 0 ? `<i style="width:${x.v / m * 100}%"></i>` : ''}</span><span class="n">${x.v === null ? 'pas de données' : val(x.v, i)}</span>`).join('')}</div>`;
}
let bulle; document.addEventListener('pointermove', e => {
  const t = e.target.dataset?.b; if (!t) { bulle?.remove(); bulle = null; return; }
  if (!bulle) { bulle = document.createElement('div'); bulle.className = 'bulle'; (fiche.open ? fiche : document.body).append(bulle); }
  bulle.textContent = t; bulle.style.left = Math.min(e.clientX + 12, innerWidth - 220) + 'px'; bulle.style.top = e.clientY - 40 + 'px';
});

// ---------- Qualité ----------
async function vueQualite(force) {
  const n = ++tour, o = ou(), enf = D.enfants(o), ous = enf.length ? enf.map(x => x.id) : [o];
  let ref = E.pe; if (M.periode(ref).type !== 'M') { const f = Math.min(+M.periode(ref).fin, Date.now()), d = new Date(f - 864e5); if (+M.periode(ref).fin > Date.now()) d.setUTCMonth(d.getUTCMonth() - 1, 1); ref = d.getUTCFullYear() + String(d.getUTCMonth() + 1).padStart(2, '0'); }
  let mois = M.precedentes(ref, 12); const nomRef = M.periode(ref).nom, ent = enf.length ? (D.uniteDe(o).level === 1 ? 'Province' : 'Zone de santé') : 'Territoire';
  vue.innerHTML = `<div class="entete"><div><h1>Qualité des données, ${h(D.nomU(o))}</h1><p class="sourd">Mois analysé : ${h(nomRef)}. Tendances sur 12 mois au plus, selon les données disponibles. Méthode : ${h(SOURCES.DQR.t)}.</p></div><div class="outils"><button type="button" data-a="csv" disabled>Exporter (Excel)</button></div></div><div id="res"></div>`;
  const res = $('#res'), cp = PHARES.filter(x => x.dom === 'Rapportage'), dc = COHERENCES.flatMap(c => [...M.dxFormule(c[1], ref), ...M.dxFormule(c[2], ref)]);
  await tenter(async () => {
    if (D.reglages.mode !== 'direct') await D.precharger(ous, mois);
    await D.assurer([{ dx: dxs(cp, ref), pe: [ref], ou: ous }, { dx: dc, pe: [ref], ou: ous }, ...(D.reglages.mode !== 'direct' ? [] : [{ dx: TRACEURS.map(t => t[0]), pe: mois, ou: ous }])], { force, suivi: (a, b) => n === tour && suivi(a, b) });
    if (n !== tour) return;
    if (D.reglages.mode !== 'direct') mois = mois.filter(p => ous.some(u => D.disponible(u, p)));
    const lig = ous.map(u => ({ u, c: calc(cp[0], u, ref).v, p: calc(cp[1], u, ref).v, abs: [], ab: [], co: [], te: [] }));
    for (const L of lig) {
      for (const [dx, nom] of TRACEURS) {
        const s = mois.map(p => ({ p, v: D.lecteur(L.u, p)(dx) ?? null }));
        s.filter(x => x.v === null).forEach(x => L.abs.push([nom, x.p]));
        M.aberrantes(s).forEach(x => L.ab.push({ nom, ...x }));
        const f = s.slice(-1)[0].v, av = s.slice(0, -1).map(x => x.v).filter(x => x !== null);
        if (f !== null && av.length >= 6) { const q = f / M.moyenne(av); if (q < .67 || q > 1.33) L.te.push([nom, f, M.moyenne(av), q]); }
      }
      const lire = D.lecteur(L.u, ref);
      L.te2 = 0; for (const [nom, a, b] of COHERENCES) { const x = M.evaluer(a, lire, ref), y = M.evaluer(b, lire, ref); if (x.vus && y.vus) { L.te2++; if (x.v > y.v) L.co.push([nom, x.v, y.v]); } }
      const nb = TRACEURS.length * mois.length, part = [L.c === null ? 0 : Math.min(100, L.c), L.p === null ? 0 : Math.min(100, L.p), 100 * (1 - L.abs.length / nb), 100 * (1 - L.ab.length / Math.max(1, nb - L.abs.length)), L.te2 ? 100 * (1 - L.co.length / L.te2) : 0];
      L.s = M.moyenne(part);
    }
    const som = k => lig.reduce((a, x) => a + x[k].length, 0), moy = k => { const v = lig.map(x => x[k]).filter(x => x !== null); return v.length ? M.moyenne(v) : null; };
    export_ = { nom: 'qualite', lignes: [[ent, 'Score', 'Complétude %', 'Promptitude %', 'Données manquantes', 'Valeurs aberrantes', 'Incohérences', 'Ruptures de tendance'], ...lig.map(x => [D.nomU(x.u), x.s, x.c, x.p, x.abs.length, x.ab.length, x.co.length, x.te.length]), [], ['Détail', 'Territoire', 'Donnée ou règle', 'Période', 'Valeur', 'Référence'],
      ...lig.flatMap(x => [...x.ab.map(a => ['Valeur aberrante ' + a.niveau, D.nomU(x.u), a.nom, M.periode(a.p).nom, a.v, a.moy]), ...x.co.map(c => ['Incohérence', D.nomU(x.u), c[0], nomRef, c[1], c[2]]), ...x.te.map(c => ['Rupture de tendance', D.nomU(x.u), c[0], nomRef, c[1], c[2]]), ...x.abs.map(c => ['Donnée manquante', D.nomU(x.u), c[0], M.periode(c[1]).nom, '', ''])])] };
    const pc = v => v === null ? '–' : nf(v, 1) + ' %', seuil = v => v === null ? '<span class="etat gris">Aucun rapport</span>' : `${pc(v)} <span class="etat ${v >= 90 ? 'bon' : 'mal'}">${v >= 90 ? 'Bon' : 'Faible'}</span>`;
    const bloc = (t, exp, tete, ls) => `<h2>${t}</h2><p class="sourd">${exp}</p>${ls.length ? `<div class="cadre"><table><thead><tr>${tete.map((x, k) => `<th${k > 1 ? ' class="n"' : ''}>${x}</th>`).join('')}</tr></thead><tbody>${ls.slice(0, 200).join('')}</tbody></table></div>${ls.length > 200 ? `<p class="sourd">200 lignes affichées sur ${ls.length}. L’export contient tout.</p>` : ''}` : '<p>Rien à signaler.</p>'}`;
    res.innerHTML = `<div class="scores"><div><b>${pc(moy('c'))}</b>Complétude moyenne</div><div><b>${pc(moy('p'))}</b>Promptitude moyenne</div><div><b>${nf(som('abs'), 0)}</b>Données manquantes</div><div><b>${nf(som('ab'), 0)}</b>Valeurs aberrantes</div><div><b>${nf(som('co'), 0)}</b>Incohérences</div></div>
    <div class="cadre"><table><thead><tr><th>${ent}</th><th class="n">Score</th><th>Complétude</th><th>Promptitude</th><th class="n">Manquantes</th><th class="n">Aberrantes</th><th class="n">Incohérences</th><th class="n">Ruptures</th></tr></thead><tbody>${[...lig].sort((a, b) => a.s - b.s).map(x => `<tr><th>${h(D.nomU(x.u))}</th><td class="n val">${nf(x.s, 0)}</td><td>${seuil(x.c)}</td><td>${seuil(x.p)}</td><td class="n">${x.abs.length}</td><td class="n">${x.ab.length}</td><td class="n">${x.co.length}</td><td class="n">${x.te.length}</td></tr>`).join('')}</tbody></table></div>
    <p class="sourd">Score sur 100 : moyenne simple de la complétude, de la promptitude, de la part de données présentes, de la part de valeurs non aberrantes et de la part de règles respectées. Les territoires les plus faibles sont en tête.</p>
    ${bloc('Valeurs aberrantes', 'Extrême : au moins 3 écarts-types de la moyenne des 12 mois. Modérée : au moins 2 écarts-types, confirmée par le score z modifié.', ['Territoire', 'Donnée', 'Mois', 'Valeur', 'Moyenne', 'Niveau'], lig.flatMap(x => x.ab.map(a => [Math.abs(a.z), `<tr><th>${h(D.nomU(x.u))}</th><td>${h(a.nom)}</td><td class="n">${h(M.periode(a.p).nom)}</td><td class="n val">${nf(a.v, 0)}</td><td class="n">${nf(a.moy, 0)}</td><td class="n">${a.niveau}</td></tr>`])).sort((a, b) => b[0] - a[0]).map(x => x[1]))}
    ${bloc('Incohérences entre données', `Règles non respectées en ${h(nomRef)}. La première valeur devrait être inférieure ou égale à la seconde.`, ['Territoire', 'Règle', 'Première valeur', 'Seconde valeur'], lig.flatMap(x => x.co.map(c => `<tr><th>${h(D.nomU(x.u))}</th><td>${h(c[0])}</td><td class="n val">${nf(c[1], 0)}</td><td class="n">${nf(c[2], 0)}</td></tr>`)))}
    ${bloc('Ruptures de tendance', `${h(maj(nomRef))} s’écarte de plus de 33 % de la moyenne des mois précédents. Un écart peut être réel : épidémie, campagne, conflit.`, ['Territoire', 'Donnée', 'Valeur du mois', 'Moyenne précédente', 'Rapport'], lig.flatMap(x => x.te.map(c => `<tr><th>${h(D.nomU(x.u))}</th><td>${h(c[0])}</td><td class="n val">${nf(c[1], 0)}</td><td class="n">${nf(c[2], 0)}</td><td class="n">${nf(c[3], 2)}</td></tr>`)))}
    ${bloc('Données manquantes', 'Aucune valeur dans tout le territoire pour ce mois.', ['Territoire', 'Donnée', 'Mois sans valeur'], lig.flatMap(x => TRACEURS.map(t => [t[1], x.abs.filter(a => a[0] === t[1])]).filter(t => t[1].length).map(t => `<tr><th>${h(D.nomU(x.u))}</th><td>${h(t[0])}</td><td class="n" style="white-space:normal">${t[1].map(a => h(M.periode(a[1]).nom)).join(', ')}</td></tr>`)))}`;
    $('[data-a=csv]').disabled = false;
  }, res);
}

// ---------- Changements ----------
const JDS = { '2025': ['ahT7ysZZ913', 'E4BX1ea2iDJ'], 'hop': ['CfCNNEwbTSH'], 'bcz': ['iyeTxWTxDRE'], 'surv': ['YCYOKxjY2vk'], 'vih': ['s3LxFsREA9V'], 'tb': ['WAgvv6vM9Sn'] };
const NDS = { '2025': 'Services de base et secondaires', hop: 'Hôpital', bcz: 'Activités du BCZ', surv: 'Surveillance hebdomadaire', vih: 'PNLS, canevas unique', tb: 'PNLT, rapport mensuel' };
const PLAF = { 1: 1, 2: 3, 3: 30 };
let resume = null;
const PUB = () => D.reglages.mode === 'publie';
async function vueChangements() {
  const n = ++tour, o = ou(), niv = D.uniteDe(o).level, js = [[1, 'Dernières 24 heures'], [3, '3 derniers jours'], [7, '7 derniers jours'], [30, '30 derniers jours']].filter(x => PUB() ? [1, D.pub.index.chg?.jours].includes(x[0]) : x[0] <= PLAF[niv]);
  if (!js.some(x => x[0] === +E.jours)) E.jours = js.at(-1)?.[0] || 1; const ds = JDS[E.ds] || (E.ds ? [E.ds] : JDS['2025']);
  vue.innerHTML = `<div class="entete"><div><h1>Changements dans DHIS2, ${h(D.nomU(o))}</h1><p class="sourd">Valeurs ajoutées, modifiées ou supprimées, avec le compte et le moment de la saisie.</p></div>
  <div class="outils"><label>Changements survenus<select data-e="jours">${js.map(([v, t]) => `<option value="${v}"${+E.jours === v ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
  <label${PUB() ? ' hidden' : ''}>Canevas<select data-e="ds">${Object.entries(NDS).map(([v, t]) => `<option value="${v}"${(E.ds || '2025') === v ? ' selected' : ''}>${t}</option>`).join('')}<optgroup label="Tous les canevas">${D.meta.ds.map(d => `<option value="${d.id}"${E.ds === d.id ? ' selected' : ''}>${h(d.name)}</option>`).join('')}</optgroup></select></label>
  ${PUB() ? '' : '<button type="button" class="fort" data-a="chercher">Rechercher les changements</button>'}<button type="button" data-a="csv" disabled>Exporter (Excel)</button></div></div>
  ${niv === 1 ? '<p class="sourd">Au niveau national, l’application affiche le nombre de changements par province. Choisissez une province ou une zone pour voir chaque valeur.</p>' : ''}<div id="err"></div><div id="res"></div>`;
  vueChangements.ds = ds; if (PUB()) return chercher(); await listeChangements(n);
}
async function chercher() {
  const o = ou(), niv = D.uniteDe(o).level, ds = vueChangements.ds, err = $('#err'); err.innerHTML = ''; E.page = 0; const n = ++tour;
  if (PUB()) { await tenter(async () => {
    const g = D.pub.index.chg; if (!g?.l.length) throw new D.Erreur('publie', 'Les changements n’ont pas pu être lus lors de la dernière publication.');
    if (niv === 1) resume = { t: g.t, l: g.l.map(x => ({ id: x.id, ...(+E.jours === 1 ? x.j1 : x.j) })) };
    else { suivi(0, 1, 'Ouverture des changements'); await D.changementsPublies(niv === 2 ? o : D.uniteDe(o).parent.id); suivi(1, 1); }
    if (n === tour) await listeChangements(n, 0);
  }, err); return; }
  await tenter(async () => {
    if (niv === 1) {
      const L = D.enfants(o), r = []; if (D.reglages.mode === 'fichiers') throw new D.Erreur('niveau', 'En mode import de fichiers, choisissez une province ou une zone.');
      for (const [k, p] of L.entries()) { suivi(k, L.length, `Lecture de ${D.nomU(p.id)}`); const v = (await D.get(D.cheminChangements(ds, p.id, E.jours))).dataValues || []; const mod = v.filter(x => !x.deleted && new Date(x.lastUpdated) - new Date(x.created) > 60000).length, sup = v.filter(x => x.deleted).length; r.push({ id: p.id, aj: v.length - mod - sup, mod, sup, c: new Set(v.map(x => x.storedBy)).size, h: v.reduce((a, x) => x.lastUpdated > a ? x.lastUpdated : a, '') }); if (n !== tour) return; resume = { l: r, t: Date.now() }; await listeChangements(n); }
      suivi(1, 1);
    } else {
      const p = D.cheminChangements(ds, o, E.jours); suivi(0, 1, 'Lecture des changements');
      const v = (await D.get(p)).dataValues || []; await D.journaliser(v, o); suivi(1, 1); if (n !== tour) return; await listeChangements(n, v.length);
    }
  }, err);
  avance.hidden = true;
}
async function listeChangements(n, trouve) {
  const o = ou(), res = $('#res'); if (!res) return;
  if (D.uniteDe(o).level === 1) {
    if (!resume) { res.innerHTML = '<p>Lancez la recherche pour compter les changements des 26 provinces.</p>'; return; }
    export_ = { nom: 'changements', lignes: [['Province', 'Ajouts', 'Modifications', 'Suppressions', 'Comptes', 'Dernier changement'], ...resume.l.map(x => [D.nomU(x.id), x.aj, x.mod, x.sup, x.c, x.h ? dt(x.h) : ''])] }; $('[data-a=csv]').disabled = false;
    res.innerHTML = `<p class="sourd">Recherche du ${dt(resume.t)}.</p><div class="cadre"><table><thead><tr><th>Province</th><th class="n">Ajouts</th><th class="n">Modifications</th><th class="n">Suppressions</th><th class="n">Comptes</th><th>Dernier changement</th></tr></thead><tbody>${resume.l.map(x => `<tr><th><button type="button" class="lien" data-ou="${x.id}">${h(D.nomU(x.id))}</button></th><td class="n">${nf(x.aj, 0)}</td><td class="n">${nf(x.mod, 0)}</td><td class="n">${nf(x.sup, 0)}</td><td class="n">${x.c}</td><td>${x.h ? dt(x.h) : ''}</td></tr>`).join('')}</tbody></table></div>`; return;
  }
  const depuis = (PUB() ? D.pub.index.chg?.t || 0 : Date.now()) - E.jours * 864e5, tous = (await D.bd.tout('journal')).filter(x => (x.z.includes(o) || !x.z.length) && +new Date(x.h) >= depuis).sort((a, b) => a.h < b.h ? 1 : -1);
  if (n !== tour) return;
  if (!tous.length) { res.innerHTML = `<p>${trouve === undefined ? 'Aucun changement enregistré ici. Lancez la recherche.' : 'Aucun changement trouvé sur cette durée.'}</p>${D.reglages.mode === 'fichiers' ? probleme(new D.FichiersRequis([D.cheminChangements(vueChangements.ds, o, E.jours)])) : ''}`; return; }
  const cpt = {}; for (const x of tous) { const c = cpt[x.c] ||= { Ajout: 0, Modification: 0, Suppression: 0, h: x.h }; c[x.type]++; }
  const l = tous.filter(x => (!E.compte || x.c === E.compte) && (!E.chg || x.type === E.chg)), P = 100, pg = l.slice(E.page * P, E.page * P + P);
  const ecrire = msg => {
    const N = id => h(D.noms.get(id) || id);
    res.innerHTML = `${msg || ''}<h2>Par compte</h2><div class="cadre"><table><thead><tr><th>Compte</th><th class="n">Ajouts</th><th class="n">Modifications</th><th class="n">Suppressions</th><th>Dernier changement</th></tr></thead><tbody>${Object.entries(cpt).sort((a, b) => b[1].Modification + b[1].Ajout - a[1].Modification - a[1].Ajout).slice(0, 50).map(([c, x]) => `<tr><th><button type="button" class="lien" data-compte="${h(c)}">${h(c)}</button></th><td class="n">${nf(x.Ajout, 0)}</td><td class="n">${nf(x.Modification, 0)}</td><td class="n">${nf(x.Suppression, 0)}</td><td>${dt(x.h)}</td></tr>`).join('')}</tbody></table></div>
    <div class="entete"><h2>${nf(l.length, 0)} changements${E.compte ? ` du compte ${h(E.compte)}` : ''}</h2><div class="outils">${E.compte ? '<button type="button" data-compte="">Tous les comptes</button>' : ''}<label>Type<select data-e="chg"><option value="">Tous</option>${['Ajout', 'Modification', 'Suppression'].map(t => `<option${E.chg === t ? ' selected' : ''}>${t}</option>`).join('')}</select></label></div></div>
    <div class="cadre"><table><thead><tr><th>Survenu le</th><th>Compte</th><th>Type</th><th>Donnée</th><th>Structure</th><th>Mois de la donnée</th><th class="n">Avant</th><th class="n">Valeur</th><th></th></tr></thead><tbody>${pg.map(x => { let p = x.pe; try { p = M.periode(x.pe).nom; } catch { /* format rare */ } const dé = D.noms.get(x.co); return `<tr><td style="white-space:nowrap">${dt(x.h)}</td><td>${h(x.c)}</td><td><span class="etat ${x.type === 'Ajout' ? 'bon' : x.type === 'Suppression' ? 'mal' : 'gris'}">${x.type}</span></td><td>${N(x.de)}${dé && dé !== 'default' ? `<br><span class="u">${h(dé)}</span>` : ''}</td><td>${N(x.ou)}</td><td>${h(p)}</td><td class="n">${x.av ?? ''}</td><td class="n val">${h(x.v)}</td><td>${x.type === 'Ajout' || PUB() ? '' : `<button type="button" class="lien" data-audit="${h(x.k)}">Historique</button>`}</td></tr>`; }).join('')}</tbody></table></div>
    ${l.length > P ? `<div class="outils" style="margin-top:.8rem"><button type="button" data-page="-1"${E.page ? '' : ' disabled'}>Page précédente</button><span>Page ${E.page + 1} sur ${Math.ceil(l.length / P)}</span><button type="button" data-page="1"${(E.page + 1) * P < l.length ? '' : ' disabled'}>Page suivante</button></div>` : ''}
    <p class="sourd">DHIS2 ne garde ici que le dernier compte ayant enregistré la valeur.${PUB() ? ` Relevé du ${dt(D.pub.index.chg?.t || 0)}.` : ' « Historique » demande au serveur les valeurs et comptes précédents.'} « Avant » est rempli quand cette application avait déjà vu l’ancienne valeur.</p>`;
    $('[data-a=csv]').disabled = false;
  };
  export_ = { nom: 'changements', lignes: () => [['Survenu le', 'Compte', 'Type', 'Donnée', 'Désagrégation', 'Structure', 'Période de la donnée', 'Avant', 'Valeur', 'Créé le', 'Commentaire'], ...l.map(x => [dt(x.h), x.c, x.type, D.noms.get(x.de) || x.de, D.noms.get(x.co) || x.co, D.noms.get(x.ou) || x.ou, x.pe, x.av ?? '', x.v, dt(x.cree), x.com])] };
  ecrire();
  const manque = pg.some(x => !D.noms.has(x.de) || !D.noms.has(x.ou) || !D.noms.has(x.co));
  if (manque) try { await D.nommer('dataElements', l.slice(0, 5000).map(x => x.de)); await D.nommer('categoryOptionCombos', l.slice(0, 5000).map(x => x.co)); await D.nommer('organisationUnits', pg.map(x => x.ou)); if (n === tour) ecrire(); }
  catch (e) { if (n === tour) ecrire(e instanceof D.FichiersRequis ? probleme(e).replace('Fichiers à importer', 'Importer aussi les noms') : ''); }
}
async function audit(k, b) {
  const x = (await D.bd.tout('journal')).find(e => e.k === k); b.disabled = true; let t;
  try {
    const j = await D.get(D.cheminAudit(x), 40000), l = (j.dataValueAudits || []).filter(a => !a.attributeOptionCombo || a.attributeOptionCombo.id === undefined || a.attributeOptionCombo.id === k.split('|')[4]);
    t = l.length ? `<table>${l.map(a => `<tr><td>${dt(a.created)}</td><td>${h(a.modifiedBy)}</td><td>${h({ UPDATE: 'Modification', CREATE: 'Ajout', DELETE: 'Suppression' }[a.auditType] || a.auditType)}</td><td>valeur d’avant : <strong>${h(a.value)}</strong></td></tr>`).join('')}</table>` : 'DHIS2 ne renvoie aucun historique pour cette valeur.';
  } catch (e) { t = e instanceof D.FichiersRequis ? `<a href="${h(D.lien(e.liens[0]))}" target="_blank" rel="noopener">Ouvrir l’historique dans DHIS2</a>` : h(e.message); }
  b.closest('tr').insertAdjacentHTML('afterend', `<tr><td colspan="9">${t}</td></tr>`);
}

// ---------- Formules et connexion ----------
function vueFormules() {
  tour++; let dom = '';
  export_ = { nom: 'formules', lignes: [['Thème', 'Indicateur', 'Numérateur', 'Dénominateur', 'Facteur', 'Annualisé', 'Formule numérateur', 'Formule dénominateur', 'Sources', 'Indicateur DHIS2', 'Remarque'], ...PHARES.map(i => [i.dom, i.nom, i.dn, i.dd, i.f, i.a ? 'oui' : 'non', i.num, i.den, i.src.map(s => SOURCES[s].t).join(' ; '), i.ref || '', i.note || ''])] };
  vue.innerHTML = `<div class="entete"><div><h1>Formules des ${PHARES.length} indicateurs phares</h1><p>Les éléments de données et les parts de population (4 % de grossesses, 3,49 % de survivants, 21 % de femmes en âge de procréer) sont ceux des formules nationales enregistrées dans le DHIS2. Une remarque signale chaque écart avec DHIS2.</p></div><div class="outils"><button type="button" data-a="csv">Exporter (Excel)</button></div></div>
  <div class="cadre"><table><thead><tr><th>Indicateur</th><th>Calcul</th><th>Sources</th></tr></thead><tbody>${PHARES.map(i => `${i.dom !== dom ? `<tr class="dom"><th colspan="3">${h(dom = i.dom)}</th></tr>` : ''}<tr><th>${h(i.nom)}<br><span class="u">${h(i.u)}</span></th><td>${h(i.dn)}${i.dd ? ` ÷ ${h(i.dd)}` : ''}${i.f !== 1 ? ` × ${nf(i.f, 0)}` : ''}${i.a ? ', annualisé' : ''}${i.note ? `<br><span class="u">${h(i.note)}</span>` : ''}<details><summary class="u">Codes DHIS2</summary><code>${h(i.num)}<br>÷ ${h(i.den)}</code></details></td><td class="u">${i.src.join(', ')}</td></tr>`).join('')}</tbody></table></div>
  <h2>Sources</h2><ul>${Object.entries(SOURCES).map(([k, s]) => `<li><strong>${k}</strong> : ${s.u ? `<a href="${s.u}" target="_blank" rel="noopener">${h(s.t)}</a>` : h(s.t)}</li>`).join('')}</ul>`;
}
const zoneMdp = '<div class="champ"><label>Mot de passe d’équipe<input id="mdp" type="password" autocomplete="current-password"></label></div><button type="button" class="fort" data-a="ouvrir">Ouvrir les données</button><div id="emdp" role="alert"></div>';
let invite = null;
function vueConnexion(msg = '') {
  tour++; const r = D.reglages, f = r.mode === 'fichiers', ios = /iphone|ipad|ipod/i.test(navigator.userAgent), inst = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  vue.innerHTML = `<h1>Connexion à DHIS2</h1><p>L’application lit DHIS2 sans jamais y écrire. Les données restent dans cet appareil.</p>${msg}
  ${D.pub.existe ? `<fieldset><legend>Données publiées</legend>${D.pub.ouvert && r.mode === 'publie' ? `<p>Ouvertes. Publication du ${dt(D.pub.index.publie)}, ${Object.keys(D.pub.index.mois).length} mois disponibles. <a href="#indicateurs">Voir les indicateurs</a></p>` : zoneMdp}</fieldset>` : ''}
  <fieldset><legend>Mode de lecture</legend>${D.pub.existe ? `<label class="ligne"><input type="radio" name="mode" value="publie"${r.mode === 'publie' ? ' checked' : ''}> Données publiées chaque nuit, avec le mot de passe d’équipe</label>` : ''}<label class="ligne"><input type="radio" name="mode" value="direct"${r.mode === 'direct' ? ' checked' : ''}> Connexion directe, avec un jeton d’accès</label><label class="ligne"><input type="radio" name="mode" value="fichiers"${f ? ' checked' : ''}> Import de fichiers enregistrés depuis DHIS2</label></fieldset>
  <fieldset${r.mode === 'publie' ? ' hidden' : ''}><legend>${f ? 'Import' : 'Accès'}</legend><div class="champ"><label>Adresse du DHIS2<input id="serveur" type="url" value="${h(r.serveur)}"></label></div>
  ${f ? `${zoneImport}<p>Commencez par la liste des provinces et zones : l’application vous donne le lien dès que vous ouvrez la feuille <a href="#indicateurs">Indicateurs</a>.</p>` : `<div class="champ"><label>Jeton d’accès personnel<input id="jeton" type="password" autocomplete="off" placeholder="${D.aJeton() ? 'Un jeton est enregistré' : 'd2pat_…'}"></label></div>
  <label class="ligne"><input type="checkbox" id="garde"${r.garder ? ' checked' : ''}> Garder le jeton sur cet appareil. À éviter sur un ordinateur partagé.</label>
  <div class="outils" style="margin-top:.8rem"><button type="button" class="fort" data-a="tester">Enregistrer et tester</button>${D.aJeton() ? '<button type="button" data-a="oublier">Oublier le jeton</button>' : ''}</div>
  <details><summary>Créer un jeton dans DHIS2</summary><ol><li>Dans DHIS2, ouvrez votre profil, puis « Jetons d’accès personnels ».</li><li>Créez un jeton de type navigateur, avec une date d’expiration.</li><li>N’autorisez que la méthode GET, et que le site <code>${h(location.origin)}</code>.</li><li>Copiez le jeton et collez-le ici.</li></ol></details>
  <details><summary>Autorisation du serveur, à faire une seule fois par l’administrateur</summary><p>Dans DHIS2 : Paramètres système, Accès, liste d’autorisation CORS, ajouter <code>${h(location.origin)}</code>. Sans cela, le navigateur bloque la connexion directe.</p></details>`}</fieldset>
  <fieldset><legend>Installer l’application</legend>${inst ? '<p>L’application est installée sur cet appareil.</p>' : invite ? '<button type="button" class="fort" data-a="installer">Installer sur cet appareil</button>' : ios ? '<p>Dans Safari, touchez le bouton Partager, puis « Sur l’écran d’accueil ».</p>' : '<p><strong>Ordinateur</strong> : dans Chrome ou Edge, cliquez sur l’icône d’installation dans la barre d’adresse.<br><strong>Android</strong> : dans Chrome, menu à trois points, puis « Installer l’application ».<br><strong>iPhone</strong> : dans Safari, bouton Partager, puis « Sur l’écran d’accueil ».</p>'}</fieldset>
  <fieldset><legend>Données de cet appareil</legend><p>Effacez-les avant de prêter ou de céder l’appareil.</p><div class="outils"><button type="button" data-a="listes">Mettre à jour les territoires et le catalogue</button><button type="button" data-a="effacer">Effacer toutes les données locales</button></div></fieldset>`;
}
addEventListener('beforeinstallprompt', e => { e.preventDefault(); invite = e; if (route() === 'connexion') vueConnexion(); });

// ---------- Export ----------
function csv() {
  if (!export_) return; const l = typeof export_.lignes === 'function' ? export_.lignes() : export_.lignes;
  const c = v => { if (v === null || v === undefined) return ''; if (typeof v === 'number') return String(Math.round(v * 1e4) / 1e4).replace('.', ','); let s = String(v); if (/^[=+\-@\t\r]/.test(s) && !/^-?[\d.,]+$/.test(s)) s = "'" + s; return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + l.map(r => r.map(c).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  a.download = `${export_.nom}-${route() === 'formules' ? 'phares' : D.nomU(ou()).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\W+/g, '-') + '-' + E.pe}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

// ---------- Événements ----------
const actions = {
  stop: () => { tour++; D.annuler(); avance.hidden = true; }, csv, fermer: () => fiche.close(), chercher, actualiser: async () => { if (PUB()) await D.ouvrirPublication().catch(() => {}); rendre(true); },
  modefichiers: () => { D.regler({ mode: 'fichiers', choisi: true }); rendre(); },
  ouvrir: async b => {
    const m = $('#mdp').value; if (!m) return; b.disabled = true; b.textContent = 'Ouverture…';
    try { await D.ouvrirPublication(m); D.regler({ choisi: true }); caler(); garder(); location.hash === '#indicateurs' || !location.hash ? rendre() : (location.hash = '#indicateurs'); }
    catch (e) { b.disabled = false; b.textContent = 'Ouvrir les données'; $('#emdp').innerHTML = `<p class="etat mal">${h(e.message)}</p>`; }
  },
  oublier: () => { D.definirJeton(''); vueConnexion(); },
  installer: async () => { invite.prompt(); await invite.userChoice; invite = null; vueConnexion(); },
  tester: async b => {
    let s; try { s = new URL($('#serveur').value.trim()); } catch { return vueConnexion('<p class="avis mal" role="alert">Adresse incorrecte.</p>'); }
    if (s.protocol !== 'https:' && s.hostname !== 'localhost') return vueConnexion('<p class="avis mal" role="alert">L’adresse doit commencer par https://</p>');
    const j = $('#jeton').value.trim(); const garde = $('#garde').checked; b.disabled = true; await D.changerServeur(s.origin + s.pathname.replace(/\/+$/, '')); D.regler({ garder: garde }); resume = null; if (j) D.definirJeton(j);
    b.textContent = 'Test en cours…';
    try { const m = await D.testerConnexion(); vueConnexion(`<div class="avis" role="status"><p><strong>Connecté : ${h(m.name)}</strong>. ${D.meta.unites.length} territoires et ${D.meta.ind.length} indicateurs du catalogue chargés. <a href="#indicateurs">Voir les indicateurs</a></p></div>`); }
    catch (e) { vueConnexion(probleme(e)); }
  },
  listes: async b => { if (D.reglages.mode !== 'direct') return vueConnexion('<p class="avis">Cette mise à jour demande une connexion directe à DHIS2.</p>'); b.disabled = true; try { await D.rafraichirMeta(); vueConnexion('<p class="avis" role="status">Territoires et catalogue à jour.</p>'); } catch (e) { vueConnexion(probleme(e)); } },
  effacer: async () => { for (const s of ['meta', 'cellules', 'journal']) await D.bd.vider(s); D.definirJeton(''); localStorage.removeItem('ds-etat'); location.reload(); },
  officiel: async b => {
    const i = trouver(b.dataset.id), z = $('#off'); b.disabled = true;
    try { await D.assurer([{ dx: [i.ref], pe: [E.pe], ou: [ou()] }], { suivi }); const v = D.lecteur(ou(), E.pe)(i.ref), r = calc(i, ou(), E.pe).v; z.innerHTML = `Calcul de DHIS2 : <strong>${nf(v ?? null, 2)}</strong>. Cette application : <strong>${nf(r, 2)}</strong>.`; }
    catch (e) { z.innerHTML = probleme(e); }
  }
};
document.addEventListener('click', async e => {
  const t = e.target.closest('button'); if (!t) { if (e.target === fiche) fiche.close(); return; }
  const d = t.dataset;
  if (d.a) return actions[d.a]?.(t);
  if (d.i) return ouvrirFiche(d.i);
  if (d.ou) { E.ou = d.ou; garder(); await rendre(); return chercher(); }
  if (d.compte !== undefined) { E.compte = d.compte; E.page = 0; return listeChangements(tour); }
  if (d.page) { E.page += +d.page; return listeChangements(tour); }
  if (d.audit) return audit(d.audit, t);
});
document.addEventListener('change', async e => {
  const t = e.target, v = t.value;
  if (t.matches('[data-import]')) {
    const l = []; for (const f of t.files) try { l.push(`${f.name} : ${/\.xlsx$/i.test(f.name) ? await D.importerClasseur(await f.arrayBuffer()).then(b => { E.type = 'M'; if (D.importerClasseur.mois) E.pe = D.importerClasseur.mois; garder(); return b; }) : await D.importer(await f.text())}`); } catch (x) { l.push(`${f.name} : ${x.message}`); }
    const conn = route() === 'connexion'; if (!conn) { if (fiche.open) fiche.close(); await rendre(); }
    const b = $('[data-bilan]'), m = `<p>${l.map(h).join('<br>')}</p>`; b ? b.innerHTML = m : vue.insertAdjacentHTML('beforeend', m); return;
  }
  if (t.id === 'serveur' && D.reglages.mode === 'fichiers') {
    let u; try { u = new URL(v.trim()); } catch { return vueConnexion('<p class="avis mal" role="alert">Adresse incorrecte.</p>'); }
    if (u.protocol !== 'https:' && u.hostname !== 'localhost') return vueConnexion('<p class="avis mal" role="alert">L’adresse doit commencer par https://</p>');
    await D.changerServeur(u.origin + u.pathname.replace(/\/+$/, '')); resume = null; return vueConnexion();
  }
  if (t.name === 'mode') { D.regler({ mode: v, choisi: true }); resume = null; return vueConnexion(); }
  const k = t.dataset.e; if (!k) return;
  if (k === 'theme') { E.groupe = v.startsWith('g:') ? v.slice(2) : ''; E.dom = v.startsWith('d:') ? v.slice(2) : ''; }
  else if (k === 'jours') { E.jours = +v; resume = null; } else { E[k] = v; if (k === 'ds') resume = null; }
  E.page = 0; garder(); k === 'chg' ? listeChangements(tour) : rendre();
});
async function rendre(force = false) {
  const r = route(); document.querySelectorAll('nav a').forEach(a => a.hash === '#' + r ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  if (r === 'formules') { filtres(); return vueFormules(); } if (r === 'connexion') { filtres(); return vueConnexion(); }
  vue.innerHTML = ''; const n = ++tour;
  if (PUB() && !D.pub.ouvert) { $('#filtres').hidden = true; vue.innerHTML = `<h1>Les indicateurs de santé de la RDC, calculés à partir du DHIS2</h1><p>Les données sont lues chaque nuit sur DHIS2 et publiées ici sous forme chiffrée. Saisissez le mot de passe remis par le responsable de l’application.</p>${zoneMdp}<p><a href="#connexion">Autres façons de lire les données</a></p>`; return; }
  if (!D.meta.unites.length) {
    if (D.reglages.mode === 'direct' && !D.aJeton()) { vue.innerHTML = `<h1>Les indicateurs de santé de la RDC, calculés à partir du DHIS2</h1><p>Choisissez un territoire et une période : l’application lit les données brutes, applique ${PHARES.length} formules documentées, contrôle la qualité et liste les changements par compte.</p><h2>Sans autorisation du serveur</h2><p>Actualisez le classeur Tableau_de_bord_SNIS_DHIS2 dans Excel, enregistrez-le, puis importez-le ici. Il est lu sur cet appareil et n’est envoyé nulle part.</p>${zoneImport}<h2>Avec une connexion directe</h2><p><a class="bouton" href="#connexion">Se connecter à DHIS2</a></p>`; $('#filtres').hidden = true; return; }
    vue.innerHTML = '<h1>Première lecture</h1><p>L’application a besoin de la liste des provinces et zones de santé.</p>';
    const ok = await tenter(async () => { await D.exigerMeta('unites'); return true; }); if (!ok || n !== tour) return;
    if (D.reglages.mode === 'direct') await D.exigerMeta('ind', 'groupes', 'ds').catch(() => {});
  }
  if (!PAYS()) { vue.innerHTML = '<p class="avis mal">La liste des territoires ne contient pas le niveau national.</p>'; return; }
  filtres(); return { indicateurs: vueIndicateurs, qualite: vueQualite, changements: vueChangements }[r](force);
}
addEventListener('hashchange', () => { if (fiche.open) fiche.close(); rendre(); });
// Période par défaut : dernier mois publié assez complet (l'avant-dernier)
function caler() { const m = Object.keys(D.pub.index?.mois || {}).sort(); if (m.length && !(E.type === 'M' && m.includes(E.pe))) { E.type = 'M'; E.pe = m.at(-2) || m[0]; } }
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'mdp') actions.ouvrir($('[data-a=ouvrir]')); });
await D.initMeta(); await D.chercherPublication(); if (PUB() && D.pub.ouvert) caler(); rendre();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
