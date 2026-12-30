// Lecture locale d'un classeur .xlsx (sans bibliothèque) : renvoie { nomFeuille: [[cellules]] } pour les feuilles demandées.
export async function lireClasseur(tampon, voulues) {
  const o = new Uint8Array(tampon), d = new DataView(tampon), txt = new TextDecoder();
  let f = o.length - 22; while (f >= 0 && d.getUint32(f, true) !== 0x06054b50) f--;
  if (f < 0) throw new Error('Ce fichier n’est pas un classeur .xlsx. S’il a un mot de passe, enregistrez-en une copie sans mot de passe.');
  if (!('DecompressionStream' in window)) throw new Error('Ce navigateur est trop ancien pour lire un classeur Excel. Mettez-le à jour.');
  const E = {}; let p = d.getUint32(f + 16, true);
  for (let n = d.getUint16(f + 10, true); n--;) {
    const l = d.getUint16(p + 28, true); E[txt.decode(o.subarray(p + 46, p + 46 + l))] = { m: d.getUint16(p + 10, true), t: d.getUint32(p + 20, true), a: d.getUint32(p + 42, true) };
    p += 46 + l + d.getUint16(p + 30, true) + d.getUint16(p + 32, true);
  }
  const lire = async nom => {
    const e = E[nom]; if (!e) return '';
    const s = e.a + 30 + d.getUint16(e.a + 26, true) + d.getUint16(e.a + 28, true), b = o.subarray(s, s + e.t);
    return e.m ? new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text() : txt.decode(b);
  };
  const clair = s => s.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (m, x, n, w) => x ? String.fromCodePoint(parseInt(x, 16)) : n ? String.fromCodePoint(+n) : ({ lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' })[w] ?? m);
  const textes = s => [...s.replace(/<rPh[\s\S]*?<\/rPh>/g, '').matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map(m => clair(m[1])).join('');
  const att = (s, n) => clair(new RegExp(`\\s${n}="([^"]*)"`).exec(s)?.[1] || '');
  const rel = {}; for (const [b] of (await lire('xl/_rels/workbook.xml.rels')).matchAll(/<Relationship\s[^>]*>/g)) rel[att(b, 'Id')] = att(b, 'Target').replace(/^\/xl\//, '').replace(/^\//, '');
  const part = [...(await lire('xl/sharedStrings.xml')).matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m => textes(m[1])), R = {};
  for (const [b] of (await lire('xl/workbook.xml')).matchAll(/<sheet\s[^>]*>/g)) {
    const nom = att(b, 'name'); if (!voulues.includes(nom)) continue;
    const x = await lire('xl/' + rel[att(b, 'r:id')]), L = [];
    for (const r of x.matchAll(/<row\s([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
      const l = []; let i = -1;
      for (const c of (r[2] || '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const ref = /\br="([A-Z]+)/.exec(c[1])?.[1], t = /\bt="(\w+)"/.exec(c[1])?.[1], v = /<v[^>]*>([\s\S]*?)<\/v>/.exec(c[2] || '')?.[1];
        i = ref ? [...ref].reduce((a, z) => a * 26 + z.charCodeAt(0) - 64, 0) - 1 : i + 1;
        l[i] = t === 'inlineStr' ? textes(c[2]) : v === undefined || t === 'e' ? null : t === 's' ? part[+v] : t === 'str' ? clair(v) : t === 'd' ? v : +v;
      }
      if (l.length) L.push(l);
    }
    R[nom] = L;
  }
  return R;
}
// Date Excel (numéro de série, heure locale) ou texte ISO -> Date
export const dateExcel = v => typeof v === 'number' ? new Date(1899, 11, 30, 0, 0, Math.round(v * 86400)) : new Date(v);
