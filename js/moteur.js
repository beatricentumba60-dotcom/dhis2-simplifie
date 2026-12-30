// Analyse et calcul des formules (sans eval), périodes et statistiques. Aucune dépendance au navigateur.
const JOUR = 864e5;
const RE = /\s*(?:(#|R|C|N|OUG|D|A|I|PS_EVENTDATE)\{([^}]*)\}|(\[[A-Za-z]+\])|(\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|([A-Za-z]+(?:\.[A-Za-z]+)?)|(&&|\|\||==|!=|<=|>=|[-+*/%^()<>!,]))/y;
const cache = new Map();

function jetons(s) {
  const t = []; RE.lastIndex = 0; s = s.trim();
  while (RE.lastIndex < s.length) {
    const m = RE.exec(s);
    if (!m) throw new Error('Formule illisible : ' + s.slice(0, 60));
    if (m[1]) t.push({ k: 'op', type: m[1], id: m[2].trim() });
    else if (m[3]) t.push({ k: 'var', v: m[3].toLowerCase() });
    else if (m[4]) t.push({ k: 'n', v: +m[4] });
    else if (m[5]) t.push({ k: 'f', v: m[5].toLowerCase() });
    else t.push({ k: 's', v: m[6] });
  }
  return t;
}
const PRIO = { '||': 1, '&&': 2, '==': 3, '!=': 3, '<': 4, '>': 4, '<=': 4, '>=': 4, '+': 5, '-': 5, '*': 6, '/': 6, '%': 6, '^': 8 };

export function analyser(s) {
  if (cache.has(s)) return cache.get(s);
  const t = jetons(s); let p = 0;
  const est = v => t[p]?.k === 's' && t[p].v === v;
  const veut = v => { if (!est(v)) throw new Error('« ' + v + ' » attendu'); p++; };
  const prim = () => {
    const x = t[p++];
    if (!x) throw new Error('Formule incomplète');
    if (x.k === 'n' || x.k === 'op' || x.k === 'var') return x;
    if (x.k === 'f') { veut('('); const a = []; if (!est(')')) do a.push(expr(1)); while (est(',') && ++p); veut(')'); return { k: 'appel', v: x.v, a }; }
    if (x.v === '(') { const e = expr(1); veut(')'); return e; }
    if (x.v === '-' || x.v === '+' || x.v === '!') return { k: 'un', v: x.v, a: expr(7) };
    throw new Error('Symbole inattendu ' + x.v);
  };
  const expr = min => {
    let g = prim();
    while (t[p]?.k === 's' && PRIO[t[p].v] >= min) { const o = t[p++].v; g = { k: 'bin', v: o, g, d: expr(PRIO[o] + 1) }; }
    return g;
  };
  const arbre = expr(1);
  if (p < t.length) throw new Error('Formule illisible');
  const ops = [...new Map(t.filter(x => x.k === 'op').map(x => [x.type + x.id, x])).values()];
  const r = { arbre, ops }; cache.set(s, r); return r;
}

// Identifiant analytics (dx) d'un opérande, selon la période (changement de canevas en 2025).
export function dxDe(op, pe) {
  const choix = x => { const [neuf, ancien] = x.split('|'); return ancien && +pe.slice(0, 4) < 2025 ? ancien : neuf; };
  if (op.type === '#') return op.id.replace(/\.\*/g, '').split('.').map(choix).join('.');
  if (op.type === 'R') {
    const [ds, m] = op.id.split('.');
    return `${choix(ds)}.${m}`;
  }
  return null; // C, OUG, N, D, A, I : non pris en charge
}
export const dxFormule = (s, pe) => analyser(s).ops.map(o => {
  const d = dxDe(o, pe); if (!d) throw new Error('Opérande non pris en charge : ' + o.type + '{' + o.id + '}'); return d;
});

export function evaluer(s, lire, pe) {
  const { arbre, ops } = analyser(s);
  let vus = 0; const per = periode(pe);
  for (const o of ops) if (!dxDe(o, pe)) throw new Error('Opérande non pris en charge : ' + o.type);
  const val = o => { const v = lire(dxDe(o, pe)); return v === null || v === undefined ? null : +v; };
  for (const o of ops) if (val(o) !== null) vus++;
  const ev = n => {
    if (n.k === 'n') return n.v;
    if (n.k === 'op') return val(n) ?? 0;
    if (n.k === 'var') { if (n.v === '[j]' || n.v === '[days]') return per.jours; if (n.v === '[m]') return per.mois; throw new Error('Variable inconnue ' + n.v); }
    if (n.k === 'un') { const a = ev(n.a); return n.v === '-' ? -a : n.v === '!' ? +!a : a; }
    if (n.k === 'bin') {
      const a = ev(n.g), b = ev(n.d);
      switch (n.v) {
        case '+': return a + b; case '-': return a - b; case '*': return a * b; case '/': return a / b; case '%': return a % b; case '^': return a ** b;
        case '<': return +(a < b); case '>': return +(a > b); case '<=': return +(a <= b); case '>=': return +(a >= b);
        case '==': return +(a === b); case '!=': return +(a !== b); case '&&': return +(a && b); case '||': return +(a || b);
      }
    }
    const nul = x => x.k === 'op' && val(x) === null;
    switch (n.v) {
      case 'if': return ev(n.a[0]) ? ev(n.a[1]) : ev(n.a[2]);
      case 'isnull': return +nul(n.a[0]); case 'isnotnull': return +!nul(n.a[0]);
      case 'firstnonnull': { const x = n.a.find(z => !nul(z)); return x ? ev(x) : 0; }
      case 'greatest': return Math.max(...n.a.map(ev)); case 'least': return Math.min(...n.a.map(ev));
    }
    throw new Error('Fonction non prise en charge : ' + n.v);
  };
  return { v: ev(arbre), vus, total: ops.length };
}

// Résultat d'un indicateur : { v, num, den, etat } ; etat = ok | vide | denominateur | erreur
export function calculer(ind, lire, pe) {
  try {
    const n = evaluer(ind.num, lire, pe), d = evaluer(ind.den || '1', lire, pe);
    if (n.total && !n.vus) return { v: null, num: null, den: d.vus || !d.total ? d.v : null, etat: 'vide' };
    if ((d.total && !d.vus) || !d.v) return { v: null, num: n.v, den: null, etat: 'denominateur' };
    if (ind.zeroVide && !n.v) return { v: null, num: null, den: d.v, etat: 'vide' };
    const v = n.v / d.v * ind.f * (ind.a ? 365 / periode(pe).jours : 1);
    return { v: Number.isFinite(v) ? v : null, num: n.v, den: d.v, etat: 'ok' };
  } catch (e) { return { v: null, num: null, den: null, etat: 'erreur', msg: e.message }; }
}

// ---------- Périodes ----------
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const u = (a, m, j = 1) => new Date(Date.UTC(a, m, j));
const pad = n => String(n).padStart(2, '0');
const lundi1 = a => { const d = u(a, 0, 4); return new Date(+d - ((d.getUTCDay() + 6) % 7) * JOUR); };
export const TYPES = { A: 'Année', S: 'Semestre', T: 'Trimestre', M: 'Mois', W: 'Semaine' };
export function periode(id) {
  let m, d, f, nom, type, mois;
  if ((m = /^(\d{4})$/.exec(id))) { type = 'A'; d = u(+id, 0); f = u(+id + 1, 0); nom = id; mois = 12; }
  else if ((m = /^(\d{4})(\d\d)$/.exec(id))) { type = 'M'; d = u(+m[1], m[2] - 1); f = u(+m[1], +m[2]); nom = MOIS[m[2] - 1] + ' ' + m[1]; mois = 1; }
  else if ((m = /^(\d{4})Q(\d)$/.exec(id))) { type = 'T'; d = u(+m[1], (m[2] - 1) * 3); f = u(+m[1], m[2] * 3); nom = `${m[2] === '1' ? '1er' : m[2] + 'e'} trimestre ${m[1]}`; mois = 3; }
  else if ((m = /^(\d{4})S(\d)$/.exec(id))) { type = 'S'; d = u(+m[1], (m[2] - 1) * 6); f = u(+m[1], m[2] * 6); nom = `${m[2] === '1' ? '1er' : '2e'} semestre ${m[1]}`; mois = 6; }
  else if ((m = /^(\d{4})W(\d+)$/.exec(id))) { type = 'W'; d = new Date(+lundi1(+m[1]) + (m[2] - 1) * 7 * JOUR); f = new Date(+d + 7 * JOUR); nom = `semaine ${m[2]}, ${m[1]}`; mois = 7 / 30.4375; }
  else throw new Error('Période inconnue ' + id);
  return { id, type, nom, debut: d, fin: f, jours: Math.round((f - d) / JOUR), mois };
}
export function periodesAnnee(type, a) {
  if (type === 'A') return [String(a)];
  if (type === 'S') return [1, 2].map(n => `${a}S${n}`);
  if (type === 'T') return [1, 2, 3, 4].map(n => `${a}Q${n}`);
  if (type === 'M') return MOIS.map((_, n) => a + pad(n + 1));
  return Array.from({ length: Math.round((lundi1(a + 1) - lundi1(a)) / JOUR / 7) }, (_, n) => `${a}W${n + 1}`);
}
// n périodes du même type se terminant à id (incluse), de la plus ancienne à la plus récente
export function precedentes(id, n) {
  const { type } = periode(id); let a = +id.slice(0, 4), l = periodesAnnee(type, a); l = l.slice(0, l.indexOf(id) + 1);
  while (l.length < n) l = [...periodesAnnee(type, --a), ...l];
  return l.slice(-n);
}
export const complete = (id, now = Date.now()) => +periode(id).fin <= now;

// ---------- Statistiques ----------
export const moyenne = l => l.reduce((a, b) => a + b, 0) / l.length;
export const mediane = l => { const s = [...l].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
// Valeurs aberrantes (OMS, DQR) : écart-type ; z modifié en complément. Au moins 6 valeurs requises.
export function aberrantes(l) {
  const x = l.filter(o => o.v !== null); if (x.length < 6) return [];
  const vs = x.map(o => o.v), m = moyenne(vs), et = Math.sqrt(vs.reduce((a, v) => a + (v - m) ** 2, 0) / (vs.length - 1));
  const md = mediane(vs), mad = mediane(vs.map(v => Math.abs(v - md)));
  return x.map(o => ({ ...o, moy: m, med: md, z: et ? (o.v - m) / et : 0, zm: mad ? 0.6745 * (o.v - md) / mad : 0 }))
    .map(o => ({ ...o, niveau: Math.abs(o.z) >= 3 ? 'extrême' : Math.abs(o.z) >= 2 && Math.abs(o.zm) > 3.5 ? 'modérée' : null })).filter(o => o.niveau);
}
