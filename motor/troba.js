// Busca imatges i vídeos dins d'una sessió, pel peu, l'autor, el nom del fitxer, la nota o el bloc. El fan
// servir la taula (la sessió oberta) i el servidor (totes les altres, eines/cerca.mjs).
'use strict';
globalThis.TROBA = (() => {
  const net = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  // «Les proves nuclears» ha de trobar «Prova nuclear»: no compten ni els articles ni el final del plural.
  const BUIDES = new Set(['el', 'la', 'els', 'les', 'l', 'd', 'de', 'del', 'dels', 'un', 'una', 'i', 'a', 'al', 'en', 'per', 'the', 'of']);
  const paraules = (q) => net(q).split(/[^a-z0-9]+/).filter((p) => p && !BUIDES.has(p)).map((p) => (p.length > 4 ? p.replace(/(es|s|a)$/, '') : p));

  // Totes les paraules han de sortir en algun lloc. Pesa més el peu o el nom que el bloc on és.
  function punts(claus, camps) {
    let total = 0;
    for (const p of claus) {
      const millor = Math.max(0, ...camps.map(([text, pes]) => (net(text).includes(p) ? pes : 0)));
      if (!millor) return 0;
      total += millor;
    }
    return total;
  }
  // Un resultat per fitxer, amb la fitxa que més s'hi assembla. De més a menys semblant.
  function mitjans(sessio, q) {
    const claus = paraules(q);
    const trobats = new Map();
    if (!claus.length) return [];
    for (const s of sessio.seccions || []) {
      for (const f of s.fitxes || []) {
        for (const m of [f, ...(f.elements || [])]) {
          if (!m.media || /^(https?:|data:)/.test(m.media)) continue;
          const n = punts(claus, [[f.peu, 3], [f.font, 3], [m.media, 3], [f.nota, 2], [s.nom, 1]]);
          const ja = trobats.get(m.media);
          if (!n || (ja && ja.punts >= n)) continue;
          trobats.set(m.media, {
            punts: n, fitxa: f.id, bloc: s.nom || '', media: m.media, tipus: /\.(mp4|m4v|webm|mov)$/i.test(m.media) ? 'video' : 'imatge',
            peu: f.peu || '', font: f.font || '', bucle: !!f.bucle,
          });
        }
      }
    }
    return [...trobats.values()].sort((a, b) => b.punts - a.punts);
  }
  return { mitjans };
})();
