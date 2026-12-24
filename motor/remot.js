// La pantalla en un ordinador que no té la taula oberta. S'hi entra amb el codi curt que dona la taula, que
// es canvia per un testimoni que només deixa mirar. Tradueix el que arriba del servidor als mateixos
// missatges que pantalla.js rep d'una taula del costat, i fa sonar l'alarma si és aquí on toca.
'use strict';
window.REMOT = ({ rep }) => {
  const $ = (s) => document.querySelector(s);
  const CLAU = `${CONFIG.id}-pantalla`;         // el testimoni dura el que duri la pestanya
  const fitxers = new Map();                    // nom -> promesa de { clau, blob }
  let url = '';
  let testimoni = sessionStorage.getItem(CLAU);
  let canal = null;
  let torn = 0;
  let envio = null;                             // l'última fitxa que s'hi ha enviat
  let temps = null;
  let sonaAqui = false;
  let programat = '';
  let activada = false;

  const capcal = () => ({ 'x-testimoni': testimoni });

  // ---------- Entrar ----------
  function demanaCodi(text = '') {
    testimoni = null;
    sessionStorage.removeItem(CLAU);
    if (canal) canal.tanca();
    $('#codi').hidden = false;
    $('#codi-error').textContent = text;
    $('#codi-input').value = '';
    $('#codi-input').focus();
  }
  async function entra(codi) {
    $('#codi-error').textContent = 'Connectant…';
    try {
      const r = await fetch(`${url}/p`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ codi }) });
      if (r.status === 403) { demanaCodi('Aquest codi no val, o ja s\'ha fet servir. Demana\'n un de nou a la taula.'); return; }
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      testimoni = (await r.json()).testimoni;
      sessionStorage.setItem(CLAU, testimoni);
      connecta();
    } catch (e) {
      $('#codi-error').textContent = "No s'ha pogut connectar. Mira que hi hagi internet i torna-ho a provar.";
    }
  }
  function connecta() {
    $('#codi').hidden = true;
    canal = new Canal({
      adreca: `${url}/p/canvis`, capcal, en,
      enTall() {},                              // el públic continua veient l'última fitxa, i el temps corre
      enRebuig(estat) { if (estat !== 401) return false; demanaCodi("Aquesta pantalla ja no està connectada. Demana un codi nou a la taula."); return true; },
    });
  }

  // ---------- El que arriba ----------
  function en(m) {
    if (m.t === 'hola') { activada = false; diguesActivada(); precarrega(m.fitxers); }
    if (m.t === 'hola' || m.t === 'moment') {
      if (m.vista) mostra(m.vista);
      if (m.temps) { temps = m.temps; rep({ t: 'temps', temps: { ...temps, finsA: temps.finsA - canal.desfas } }); programaSons(); }
    } else if (m.t === 'video') rep({ t: 'video', ...m.ordre });
    else if (m.t === 'sona') { sonaAqui = m.jo; programaSons(); }
    else if (m.t === 'media') { fitxers.delete(m.nom); baixa(m.nom).catch(() => {}); }
    else if (m.t === 'fora') demanaCodi("L'han desconnectada des de la taula.");
  }
  async function mostra(vista) {
    const meu = ++torn;
    const { fitxa, ctx } = vista;
    const media = (nom) => (!nom ? null : /^(https?:|data:)/.test(nom) ? { url: nom } : baixa(nom).catch(() => null));
    const mitjans = {};
    for (const nom of LLENC.mitjansDe(fitxa)) mitjans[nom] = await media(nom);
    const lletres = await Promise.all((ctx.lletres || []).map(async (l) => ({ nom: l.nom, media: await media(l.media) })));
    if (meu !== torn) return;                   // mentre es baixava, ja n'ha arribat una altra
    const nova = vista.envio !== envio;
    // En connectar-se a mitja sessió, un vídeo no ha d'arrencar sol.
    const reproduir = nova && envio !== null && ctx.reproduir;
    envio = vista.envio;
    rep({ t: 'mostra', fitxa, ctx: { ...ctx, reproduir, media: mitjans[fitxa.media] || null, mitjans, lletres }, transicio: nova ? undefined : false });
  }

  // ---------- Fitxers ----------
  function baixa(nom) {
    if (!fitxers.has(nom)) {
      const p = fetch(`${url}/p/media/${encodeURIComponent(nom)}`, { headers: capcal() })
        .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.blob(); })
        .then((blob) => ({ clau: `${nom}:${blob.size}`, blob }));
      p.catch(() => fitxers.delete(nom));       // es podrà tornar a provar
      fitxers.set(nom, p);
    }
    return fitxers.get(nom);
  }
  // Tots els de la sessió, d'un en un: quan toqui ensenyar-los ja hi seran, encara que caigui la xarxa.
  async function precarrega(noms) {
    let n = 0;
    for (const nom of noms) {
      $('#avis-baixa').textContent = `Baixant les imatges i els vídeos: ${n} de ${noms.length}.`;
      await baixa(nom).then(() => n++, () => {});
    }
    $('#avis-baixa').textContent = n === noms.length ? 'Les imatges i els vídeos ja són aquí.' : `Falten ${noms.length - n} fitxers: es baixaran quan calguin.`;
  }

  // ---------- Sons ----------
  function programaSons() {
    if (!temps) return;
    const clau = JSON.stringify([sonaAqui, temps.enMarxa, temps.finsA, temps.so, temps.sorpresa]);
    if (clau === programat) return;
    programat = clau;
    if (sonaAqui && temps.enMarxa && temps.so) {
      SONS.volum(temps.so.volum / 100);
      SONS.programa({ finsA: temps.finsA - canal.desfas, tictac: temps.so.tictac, alarma: typeof temps.sorpresa === 'string' ? temps.sorpresa : temps.so.alarma });
    } else if (!temps.acabat) SONS.atura();      // si s'acaba d'acabar, encara sona
  }

  // ---------- Cap a la taula ----------
  const digues = (cos) => fetch(`${url}/p/estat`, { method: 'POST', headers: { ...capcal(), 'content-type': 'application/json' }, body: JSON.stringify(cos) }).catch(() => {});
  let haFetClic = false;
  function diguesActivada() { if (haFetClic && !activada && testimoni) { activada = true; digues({ activada: true }); } }
  // El navegador deixa sonar una pàgina des del primer clic o tecla, també el de «Connecta».
  function primerClic() {
    if (haFetClic) return;
    haFetClic = true;
    SONS.toca('cap');                           // obre l'àudio ara, que hi ha hagut el clic
    diguesActivada();
    manteDesperta();
  }
  addEventListener('pointerdown', primerClic);
  addEventListener('keydown', primerClic);
  let ultimVideo = '';
  let quanVideo = 0;
  function parla(m) {
    if (testimoni && m.t === 'video-estat') {
      const { temps: t, mini, ...resta } = m;
      const ara = JSON.stringify(resta);
      if (ara === ultimVideo && (!m.hiHa || m.pausat || Date.now() - quanVideo < 1000)) return;
      ultimVideo = ara;
      quanVideo = Date.now();
      digues({ video: m });
    }
  }
  // Que l'ordinador no apagui la pantalla a mitja sessió.
  const manteDesperta = () => { if (navigator.wakeLock && !document.hidden) navigator.wakeLock.request('screen').catch(() => {}); };
  document.addEventListener('visibilitychange', () => { if (!document.hidden && haFetClic) manteDesperta(); if (!document.hidden && canal) canal.torna(); });
  addEventListener('online', () => { if (canal) canal.torna(); });

  // ---------- Engegar ----------
  document.body.classList.add('remota');
  $('#codi form').addEventListener('submit', (e) => {
    e.preventDefault();
    const codi = $('#codi-input').value.replace(/\D/g, '');
    if (codi.length !== 6) { $('#codi-error').textContent = 'El codi té sis xifres.'; return; }
    entra(codi);
  });
  (async () => {
    const codi = location.hash.replace(/\D/g, '');
    if (location.hash) history.replaceState(null, '', location.pathname);
    try { url = (await (await fetch('servidor.json', { cache: 'no-cache' })).json()).url; } catch (e) { /* sense servidor */ }
    if (!url) { demanaCodi("Aquesta web no té servidor: la pantalla s'ha d'obrir des de la taula de control."); return; }
    if (testimoni) connecta();
    else { demanaCodi(); if (codi.length === 6) entra(codi); }
  })();
  return { parla };
};
