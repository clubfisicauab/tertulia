// Biblioteques d'estil: carpetes amb retalls, logos, fons, lletres i colors per fer servir a les fitxes
// lliures. Les dels estils venen amb l'app («biblioteca» i «colors», mira estils.js). Les altres són carpetes de
// l'ordinador: les imatges s'agrupen per subcarpeta, i un «colors.txt» amb codis #rrggbb és la paleta.
// El que es posa en una fitxa es copia a la sessió: la carpeta no cal per projectar.
'use strict';
window.BIBLIOTECA = (() => {
  const IMATGE = /\.(png|jpe?g|webp|svg|avif|gif)$/i;
  const LLETRA = /\.(woff2?|ttf|otf)$/i;
  const nomNet = (n) => n.replace(/\.\w+$/, '').replace(/[-_]+/g, ' ').replace(/['"\\]/g, '');

  function deEstil(id) {
    const e = ESTIL.de(id);
    return {
      nom: e.nom, colors: e.colors || [], lletres: [],
      grups: (e.biblioteca || []).map((g) => ({
        nom: g.nom, peces: g.peces.map((p) => ({ nom: nomNet(p.split('/').pop()), peca: ESTIL.ref(id, p), src: ESTIL.ruta(ESTIL.ref(id, p)) })),
      })),
    };
  }

  // fitxers: [{ cami: ['subcarpeta', 'nom.png'], file }]
  async function deFitxers(nom, fitxers) {
    const b = { nom, grups: [], colors: [], lletres: [] };
    for (const { cami, file } of fitxers.sort((x, y) => x.cami.join('/').localeCompare(y.cami.join('/')))) {
      const fitxer = cami[cami.length - 1];
      if (IMATGE.test(fitxer)) {
        const nomGrup = cami.slice(0, -1).map(nomNet).join(', ') || nom;
        let g = b.grups.find((x) => x.nom === nomGrup);
        if (!g) b.grups.push(g = { nom: nomGrup, peces: [] });
        g.peces.push({ nom: nomNet(fitxer), file, src: URL.createObjectURL(file) });
      } else if (LLETRA.test(fitxer)) {
        b.lletres.push({ nom: nomNet(fitxer), file });
      } else if (/^colors\.txt$/i.test(fitxer)) {
        b.colors = [...new Set((await file.text()).match(/#[0-9a-f]{6}\b/gi) || [])];
      }
    }
    return b;
  }
  async function recorre(dir, cami = []) {
    const r = [];
    for await (const [nom, x] of dir.entries()) {
      if (nom.startsWith('.')) continue;
      if (x.kind === 'file') r.push({ cami: [...cami, nom], file: await x.getFile() });
      else if (cami.length < 3) r.push(...(await recorre(x, [...cami, nom])));
    }
    return r;
  }
  const deCarpeta = async (dir) => deFitxers(dir.name, await recorre(dir));

  // Carpetes obertes abans. Chrome i Edge les recorden, però cal tornar a donar permís cada vegada.
  const recordades = async () => (await BD.get(`${CONFIG.id}-control`, 'estils').catch(() => null)) || [];
  async function recorda(dir) {
    const totes = [];
    for (const d of await recordades()) if (!(await d.isSameEntry(dir))) totes.push(d);
    await BD.put(`${CONFIG.id}-control`, 'estils', [...totes, dir]).catch(() => {});
  }
  async function obreRecordada(dir) {
    if ((await dir.requestPermission({ mode: 'read' })) !== 'granted') throw new Error('sense permís');
    return deCarpeta(dir);
  }
  // Demana una carpeta. Els navegadors que no les poden recordar també en poden llegir els fitxers.
  async function tria() {
    if (window.showDirectoryPicker) {
      const dir = await window.showDirectoryPicker({ id: 'estil', mode: 'read' });
      await recorda(dir);
      return deCarpeta(dir);
    }
    return new Promise((ok) => {
      const i = COMU.h('input', { type: 'file', webkitdirectory: true });
      i.onchange = () => {
        const fitxers = [...i.files].map((file) => ({ cami: file.webkitRelativePath.split('/').slice(1), file }));
        ok(deFitxers(i.files[0].webkitRelativePath.split('/')[0], fitxers));
      };
      i.click();
    });
  }

  return { deEstil, recordades, obreRecordada, tria };
})();
