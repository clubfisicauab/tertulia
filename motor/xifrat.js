// Xifrat de les sessions publicades al web. El web és estàtic (GitHub Pages) i no hi ha cap servidor
// que comprovi el codi: el que protegeix les sessions és que estan xifrades (AES-GCM) i només el codi
// en dona la clau. Format (el mateix que fa eines/publica.mjs):
// - claus.json: { hash, iteracions, claus: [{ sal, dek }] }. Cada codi vàlid té una entrada: de codi
//   + sal en surt (PBKDF2-SHA512) una clau que desxifra "dek", la clau de debò dels fitxers.
// - d/*.bin: 12 bytes de vector inicial i, a continuació, el fitxer xifrat.
'use strict';
const XIFRAT = (() => {
  const enc = new TextEncoder();
  const dec = new TextDecoder();
  const deBase64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

  // Igual que al script: sense accents, en minúscules, i espais o comes com a guions.
  function normalitza(codi) {
    return String(codi).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()
      .replace(/[\s,._·]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
  }

  async function clauDelCodi(codi, sal, iteracions, hash) {
    const base = await crypto.subtle.importKey('raw', enc.encode(normalitza(codi)), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt: sal, iterations: iteracions, hash },
      base, { name: 'AES-GCM', length: 256 }, false, ['decrypt'],
    );
  }

  function desxifra(clau, buf) {
    const b = new Uint8Array(buf);
    return crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.subarray(0, 12) }, clau, b.subarray(12));
  }

  // Torna la clau dels fitxers (no exportable) o null si el codi no és bo.
  async function obre(claus, codi) {
    for (const c of claus.claus || []) {
      try {
        const k = await clauDelCodi(codi, deBase64(c.sal), claus.iteracions, claus.hash || 'SHA-512');
        const raw = await desxifra(k, deBase64(c.dek));
        return await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
      } catch (e) { /* aquest codi no obre aquesta entrada */ }
    }
    return null;
  }

  return {
    normalitza,
    obre,
    desxifra,
    text: async (clau, buf) => dec.decode(await desxifra(clau, buf)),
  };
})();
