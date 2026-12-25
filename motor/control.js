// Taula de control: el guió de la sessió, el que està preparat (blau) i el que veu el públic (vermell).
'use strict';
(() => {
  const $ = (s) => document.querySelector(s);
  const ifPrep = $('#if-prep');
  const ifDir = $('#if-dir');

  const { h } = COMU;
  const nouId = () => Math.random().toString(36).slice(2, 9);
  const dosXifres = (n) => String(n).padStart(2, '0');
  const MESOS = ['gener', 'febrer', 'març', 'abril', 'maig', 'juny', 'juliol', 'agost', 'setembre', 'octubre', 'novembre', 'desembre'];
  function dataLlarga(iso) {
    const [a, m, d] = String(iso || '').split('-').map(Number);
    if (!a || !m || !d) return '';
    const mes = MESOS[m - 1];
    return `${d} ${/^[aeiou]/.test(mes) ? "d'" : 'de '}${mes} de ${a}`;
  }
  const format = (s) => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${dosXifres(s % 60)}`; };
  const formatVideo = (s) => { s = Math.max(0, Math.floor(s || 0)); return `${Math.floor(s / 60)}:${dosXifres(s % 60)}`; };
  const editant = (t) => t && t.closest && t.closest('input:not([type=checkbox]):not([type=range]):not([type=color]), textarea, select, [contenteditable]');

  const E = {
    magatzem: null,
    sessio: null,
    media: new Map(),              // nom del fitxer -> File (memòria cau)
    seleccio: null,                // fitxa preparada
    edicio: null,                  // secció que s'està editant (quan es clica el nom del bloc)
    directe: { especial: 'repos' },// el que veu el públic: { id } o { especial: 'repos' | 'negre' }
    abansNegre: null,
    seccioActual: null,            // el bloc on som (el de l'última fitxa enviada)
    nous: new Set(),               // fitxes afegides en aquesta sessió
    avancat: false,                // la fitxa preparada l'ha triat la taula en enviar l'anterior
    blocTemps: null,               // l'últim bloc que ha tocat el temporitzador (si l'opció hi és)
    desfer: [],                    // com tornar enrere els últims canvis del guió
    temps: { actiu: false, visible: true, durada: 900, restant: 900, enMarxa: false, finsA: 0, acabat: false, sorpresa: false },
    pantalla: null,
    esperaHola: false,
    videoEstat: null,
    desaPendent: null,
    ordre: [],                     // ids de les fitxes, tal com es van pintar
    compartit: null,               // la connexió amb els altres (compartit.js), si la sessió n'és
    gent: [],
    xarxa: {},                     // { estat, puja }
    porten: [],                    // qui porta la pantalla: [{ clau, nom, hiEs }]
    obert: false,                  // la porta tothom
    pantalles: [],                 // les d'altres ordinadors
    sona: null,                    // on ha de sonar l'alarma
    vista: null,                   // el que hi ha a la pantalla, tal com es comparteix (mira vistaDe)
    envio: null,                   // canvia cada vegada que s'hi envia una cosa diferent
    fetSol: false,                 // s'ha tocat la pantalla mentre no hi havia connexió
  };

  // ---------- Dades ----------
  function totes() {
    const r = [];
    E.sessio.seccions.forEach((s, iS) => s.fitxes.forEach((f, iF) => r.push({ fitxa: f, seccio: s, iS, iF })));
    return r;
  }
  function troba(id) { return id && E.sessio ? totes().find((x) => x.fitxa.id === id) || null : null; }
  const teFig = (f) => { if (f.pissarra) return false; const o = f.abans || f; return o.tipus === 'imatge' || (o.tipus === 'video' && o.bucle) || teCamp(f, 'fig'); };
  function figNum(id) {
    let n = 0;
    for (const { fitxa } of totes()) if (teFig(fitxa)) { n++; if (fitxa.id === id) return n; }
    return null;
  }
  const teCamp = (f, camp) => (f.elements || []).some((e) => e.camp === camp);
  const { copia } = CANVIS;
  const estil = () => ESTIL.de(E.sessio && E.sessio.estil);     // com es veu el que es projecta: el tria cada sessió
  // El tipus d'una fitxa o, si s'ha passat a lliure, el que tenia: una pregunta continua sent-ho.
  const origen = (f) => (f.abans ? f.abans.tipus : f.tipus);
  const esPregunta = (f) => /^pregunta/.test(origen(f));
  function partsPregunta(f) {
    const de = (rol) => (f.tipus === 'lliure' ? (f.elements.find((e) => e.rol === rol) || {}).text : f[rol]);
    return { text: de('text') || '', detall: de('detall') || '' };
  }
  const textPregunta = (f) => Object.values(partsPregunta(f)).filter(Boolean).join(' ');
  const esCinema = (f) => f.tipus === 'video' && !f.bucle;
  const esBloc = (s) => s.recollida !== undefined;
  const esConclusions = (s) => s && s.fitxes.some((f) => origen(f) === 'recollides' || teCamp(f, 'preguntes'));
  // El relator apunta les preguntes de cada bloc a «recollida», una per línia.
  const recollidesDe = (s) => (s.recollida || '').split('\n').map((t) => t.trim()).filter(Boolean);
  const recollidesDelsBlocs = () => E.sessio.seccions.filter(esBloc).flatMap(recollidesDe);
  function preguntesPerMostrar() {
    const finals = (E.sessio.preguntesFinals || []).map((x) => x.trim()).filter(Boolean);
    return finals.length ? finals : recollidesDelsBlocs();
  }
  // Tots els fitxers que fa servir la sessió.
  const fitxersSessio = () => [...new Set([
    ...totes().flatMap(({ fitxa: f }) => [...LLENC.mitjansDe(f), f.abans && f.abans.media]), ...(E.sessio.lletres || []).map((l) => l.media),
  ])].filter((nom) => nom && !/^(https?:|data:)/.test(nom));

  // ---------- Missatges a les pantalles ----------
  // Només amb finestres del mateix lloc: si no, una web de fora que obrís la taula podria fer-se
  // passar per la pantalla i rebre el contingut desxifrat. Amb file:// l'origen és opac ('null').
  const esLocal = location.protocol === 'file:';
  const DESTI = esLocal ? '*' : location.origin;
  const delMateixLloc = (e) => (esLocal ? e.origin === 'null' || e.origin === 'file://' : e.origin === location.origin);
  function envia(w, msg) { try { if (w && !w.closed) w.postMessage(msg, DESTI); } catch (e) { /* tancada */ } }
  const finestresDirecte = () => [ifDir.contentWindow, E.pantalla];

  function ctxDe(ref, reproduir) {
    const s = E.sessio;
    const ctx = {
      sessio: { titol: s.titol, activitat: s.activitat, etiqueta: s.etiqueta, dataLlarga: dataLlarga(s.data), estil: s.estil },
      reproduir: !!reproduir,
      preguntes: preguntesPerMostrar(),
    };
    const r = ref && ref.id ? troba(ref.id) : null;
    if (!r) return ctx;
    ctx.seccio = {
      id: r.seccio.id, nom: r.seccio.nom, durada: Number(r.seccio.durada) || 15,
      idxBloc: Math.max(0, s.seccions.filter(esBloc).indexOf(r.seccio)),
    };
    ctx.fig = figNum(r.fitxa.id);
    return ctx;
  }

  async function mediaPer(nom) {
    if (!nom) return null;
    if (/^(https?:|data:)/.test(nom)) return { url: nom };
    if (E.magatzem.urlMedia) {
      const u = E.magatzem.urlMedia(nom);
      if (u) return { url: u };
    }
    let f = E.media.get(nom);
    if (!f) {
      try {
        f = await E.magatzem.llegeixMedia(nom);
        E.media.set(nom, f);
      } catch (e) {
        // En una sessió compartida pot ser que algú encara l'estigui pujant: quan hi sigui, ja sortirà.
        if (!E.compartit) avis(`No trobo el fitxer media/${nom}.`, true);
        return null;
      }
    }
    return { clau: `${nom}:${f.size}:${f.lastModified || 0}`, blob: f };
  }

  const ambLletres = (llista) => Promise.all((llista || []).map(async (l) => ({ nom: l.nom, media: await mediaPer(l.media) })));
  const lletresSessio = () => ambLletres(E.sessio.lletres);

  // El que s'ha de dibuixar: la fitxa i el que l'envolta, sense els fitxers. Tal com es comparteix amb les
  // altres taules i amb les pantalles d'altres ordinadors.
  // «versio» és la còpia del que es va enviar: el públic veu aquella fins que es torna a enviar, encara que
  // mentrestant algú l'estigui retocant a l'editor o des d'un altre ordinador.
  function vistaDe(ref, reproduir) {
    const ctx = ctxDe(ref, reproduir);
    const r = ref && ref.id ? troba(ref.id) : null;
    if (!r) return { fitxa: { tipus: ref && ref.especial === 'negre' ? 'negre' : 'portada' }, ctx };
    ctx.lletres = copia(E.sessio.lletres || []);
    return { fitxa: copia(ref.versio || r.fitxa), ctx };
  }
  // El missatge per a una pantalla d'aquí, ja amb els fitxers.
  async function ambFitxers({ fitxa, ctx }, opcions = {}) {
    const mitjans = {};
    for (const nom of LLENC.mitjansDe(fitxa)) mitjans[nom] = await mediaPer(nom);
    return { t: 'mostra', fitxa, ctx: { ...ctx, media: await mediaPer(fitxa.media), mitjans, lletres: await ambLletres(ctx.lletres) }, transicio: opcions.transicio };
  }
  const missatge = (ref, opcions = {}) => ambFitxers(vistaDe(ref, opcions.reproduir), opcions);

  async function mostraPreparat(opcions) {
    if (!E.sessio) return;
    envia(ifPrep.contentWindow, await missatge(E.seleccio ? { id: E.seleccio } : null, opcions));
  }
  async function mostraDirecte(opcions = {}) {
    if (!E.sessio) return;
    if (portoJo()) {
      // Si s'ha tret del guió la fitxa que hi ha en pantalla, el públic la continua veient fins que
      // s'enviï una altra cosa (si no, li sortiria la portada de cop).
      if (E.directe.id && !troba(E.directe.id)) return;
      const v = vistaDe(E.directe, opcions.reproduir);
      delete v.fitxa.nota;                                                    // és privada
      if (v.fitxa.abans) v.fitxa.abans = { tipus: v.fitxa.abans.tipus };
      if (v.fitxa.tipus !== 'recollides' && !teCamp(v.fitxa, 'preguntes')) delete v.ctx.preguntes;   // només si s'hi veuen
      const vista = { ...v, envio: E.envio };
      const canvia = !E.vista || !CANVIS.igual({ ...vista, ctx: { ...vista.ctx, reproduir: 0 } }, { ...E.vista, ctx: { ...E.vista.ctx, reproduir: 0 } });
      E.vista = vista;
      if (canvia) comparteixPart('pantalla');
    }
    if (E.vista) await dibuixaDirecte(opcions);
  }
  let tornDirecte = 0;
  async function dibuixaDirecte(opcions) {
    const meu = ++tornDirecte;
    const m = await ambFitxers({ fitxa: E.vista.fitxa, ctx: { ...E.vista.ctx, reproduir: !!opcions.reproduir } }, opcions);
    if (meu !== tornDirecte) return;                  // mentre es llegien els fitxers, ja n'hi ha una altra
    for (const w of finestresDirecte()) envia(w, m);
  }
  // Després d'editar: torna a dibuixar el preparat i, si és el mateix, el que hi ha en pantalla
  // (menys els vídeos llargs, que tornarien a començar).
  function refresca() {
    clearTimeout(E.tRefresca);
    E.tRefresca = setTimeout(() => {
      mostraPreparat({ transicio: false });             // si es veu igual, no es torna a dibuixar
      const r = troba(E.directe.id);
      if (!(r && esCinema(r.fitxa))) mostraDirecte({ transicio: false });
    }, 150);
  }

  // ---------- Enviar a la pantalla ----------
  // La nota no compta: el públic no la veu.
  const esIgualQueLaVersio = (f) => CANVIS.igual({ ...E.directe.versio, nota: 0 }, { ...f, nota: 0 });
  async function enviaFitxa(id) {
    if (!agafaPantalla()) return false;
    const r = troba(id);
    const mateixa = E.directe.id === id && !esCinema(r.fitxa);
    if (!mateixa) E.envio = nouId();
    E.directe = { id, versio: copia(r.fitxa) };
    E.abansNegre = null;
    E.videoEstat = null;
    const canviaDeBloc = E.seccioActual !== r.seccio.id;
    E.seccioActual = r.seccio.id;
    const obreBloc = (esPregunta(r.fitxa) && esBloc(r.seccio)) || origen(r.fitxa) === 'recollides';
    if (obreBloc && E.blocTemps !== r.seccio.id && r.seccio.durada) {
      E.blocTemps = r.seccio.id;
      if (PREF.auto === 'engega') posaTemps(segonsDe(r.seccio), true);
      else if (PREF.auto === 'prepara' && !E.temps.enMarxa) posaTemps(segonsDe(r.seccio), false);
    }
    await mostraDirecte({ reproduir: true, transicio: mateixa ? false : undefined });
    guardaMoment();
    pintaTot();
    if (canviaDeBloc) pintaRelator();
    return true;
  }
  // Envia la preparada i en prepara la següent.
  async function enviaPreparat() {
    if (!troba(E.seleccio)) return;
    const enviada = E.seleccio;
    if (!(await enviaFitxa(enviada))) return;
    const ids = totes().map((x) => x.fitxa.id);
    const seg = ids[ids.indexOf(enviada) + 1];
    if (seg) { E.seleccio = seg; E.avancat = true; }
    E.edicio = null;
    guardaMoment();
    pintaTot();
    mostraPreparat();
    const b = document.querySelector(`.g-fitxa[data-id="${E.seleccio}"]`);
    if (b) b.scrollIntoView({ block: 'nearest' });
  }

  function especial(tipus) {
    if (!E.sessio || !agafaPantalla()) return;
    E.envio = nouId();
    if (tipus === 'negre' && E.directe.especial === 'negre') {
      E.directe = E.abansNegre || { especial: 'repos' };
      E.abansNegre = null;
    } else if (E.directe.especial !== tipus) {
      if (tipus === 'negre') E.abansNegre = E.directe;
      E.directe = { especial: tipus };
    }
    E.videoEstat = null;
    guardaMoment();
    mostraDirecte({});
    pintaBarra();
    marcaGuio();
    pintaVideo();
  }

  // ---------- Temporitzador ----------
  // Va a part de les fitxes: només el mouen els seus botons (o l'opció «Quan surt la pregunta d'un
  // bloc»). El mateix temps surt al racó, a la fitxa de temporitzador i a la pregunta amb temps.
  const PREF = { auto: 'res', tictac: true, alarma: 'bol', volum: 70, sorpresa: false, cada: 20 };
  try { Object.assign(PREF, JSON.parse(localStorage.getItem('taula-temps') || '{}')); } catch (e) { /* res */ }
  const desaPref = () => { try { localStorage.setItem('taula-temps', JSON.stringify(PREF)); } catch (e) { /* res */ } };

  const restant = () => (E.temps.enMarxa ? (E.temps.finsA - Date.now()) / 1000 : E.temps.restant);
  function enviaTemps(w) {
    const msg = (x) => ({ t: 'temps', temps: { ...E.temps, sorpresa: E.temps.sorpresa && x !== ifPrep.contentWindow } });
    for (const x of w ? [w] : [ifPrep.contentWindow, ...finestresDirecte()]) envia(x, msg(x));
  }
  // Després de cada canvi: es torna a sortejar la sorpresa, es reprogramen els sons i s'avisa tothom.
  function canviTemps() {
    const t = E.temps;
    if (t.enMarxa) {
      t.acabat = false;
      const { sorpresa } = estil();
      t.sorpresa = PREF.sorpresa && sorpresa && Math.random() < 1 / Math.max(1, PREF.cada) ? sorpresa.so : false;
    } else {
      t.sorpresa = false;
    }
    t.so = { tictac: PREF.tictac, alarma: PREF.alarma, volum: PREF.volum };
    programaSons();
    comparteixPart('temps');
    enviaTemps();
    pintaTemps();
    guardaMoment();
  }
  // L'alarma sona en un sol lloc: on es projecta (ho diu el servidor) o, sense servidor, aquí.
  // Si es perd la connexió, a qui ja li tocava, o a qui projecta o ha mogut la pantalla mentrestant.
  const sonoJo = () => !E.compartit || E.sona === E.compartit.client || (!compartint() && (E.projecta || E.fetSol));
  const alarmaDe = (t) => (t.sorpresa || (t.so || PREF).alarma);
  let programat = '';
  function programaSons() {
    const t = E.temps;
    const clau = JSON.stringify([sonoJo(), t.enMarxa, t.finsA, t.so, t.sorpresa]);
    if (clau === programat) return;
    programat = clau;
    if (t.enMarxa && sonoJo()) {
      SONS.volum((t.so || PREF).volum / 100);
      SONS.programa({ finsA: t.finsA, tictac: (t.so || PREF).tictac, alarma: alarmaDe(t) });
    } else if (!t.acabat) SONS.atura();               // si s'acaba d'acabar, encara sona
  }
  function posaRestant(segons, enMarxa) {
    const t = E.temps;
    Object.assign(t, { actiu: true, acabat: false, restant: segons, enMarxa, finsA: Date.now() + segons * 1000 });
    t.durada = Math.max(t.durada, segons);
  }
  // Un temps nou de cap a peus: continua en marxa si ja hi anava.
  function posaTemps(segons, enMarxa = E.temps.enMarxa) {
    E.temps.durada = segons;
    posaRestant(segons, enMarxa);
    canviTemps();
  }
  const segonsDe = (seccio) => (Number(seccio && seccio.durada) || 15) * 60;
  function blocActual() {
    const r = troba(E.directe.id) || troba(E.seleccio);
    return (r && r.seccio.durada && r.seccio) || null;
  }
  function marxaTemps() {
    if (!agafaPantalla()) return;
    const t = E.temps;
    if (!t.actiu) { posaTemps(segonsDe(blocActual()), true); return; }
    if (t.enMarxa) posaRestant(Math.max(0, restant()), false);
    else posaRestant(t.restant > 0 ? t.restant : t.durada, true);   // si s'havia acabat, torna a començar
    canviTemps();
  }
  function ajustaTemps(segons) {
    if (!agafaPantalla()) return;
    const t = E.temps;
    if (!t.actiu) { posaTemps(Math.max(60, segonsDe(blocActual()) + segons), false); return; }
    // Sumar un minut quan ja s'havia acabat vol dir «us en dono un més»: es torna a posar en marxa.
    posaRestant(Math.max(0, restant() + segons), t.enMarxa || (t.acabat && segons > 0));
    canviTemps();
  }
  function reiniciaTemps() {
    if (E.temps.actiu && agafaPantalla()) posaTemps(E.temps.durada, false);
  }
  function vigilaTemps() {
    const t = E.temps;
    if (!t.enMarxa || restant() > 0) return;
    if (sonoJo() && !SONS.haSonat(t.finsA)) SONS.toca(alarmaDe(t));
    Object.assign(t, { restant: 0, enMarxa: false, acabat: true });
    enviaTemps();
    pintaTemps();
    guardaMoment();
  }
  // El que es veu ha de sobreviure a una recàrrega de la taula a mitja sessió (F5, un bloqueig):
  // el temps que corre, el que hi ha en pantalla i el que estava preparat.
  const clauMoment = () => `taula-moment:${E.magatzem.nom || ''}:${E.sessio.titol}`;
  function guardaMoment() {
    if (!E.sessio) return;
    const { temps, directe, seccioActual, seleccio } = E;
    try { sessionStorage.setItem(clauMoment(), JSON.stringify({ temps, directe, seccioActual, seleccio })); } catch (e) { /* res */ }
  }
  function recuperaMoment() {
    try {
      const m = JSON.parse(sessionStorage.getItem(clauMoment()) || 'null');
      if (!m) return;
      Object.assign(E.temps, m.temps);
      if (m.directe.especial || troba(m.directe.id)) { E.directe = m.directe; E.seccioActual = m.seccioActual; }
      if (troba(m.seleccio)) E.seleccio = m.seleccio;
      $('#t-visible').checked = E.temps.visible;
    } catch (e) { /* res */ }
  }

  function pintaDigits(txt) {
    const d = $('#t-digits');
    if (d.dataset.txt === txt) return;
    d.dataset.txt = txt;
    COMU.xifres(d, txt);
  }
  function pintaTemps() {
    const t = E.temps;
    const b = blocActual();
    const s = t.actiu ? restant() : segonsDe(b);
    pintaDigits(format(s));
    $('#t-digits').classList.toggle('poc', t.actiu && s < 60);
    const de = `de ${format(t.durada).replace(/:00$/, ' min')}`;
    $('#t-nom').textContent = !t.actiu ? 'Encara no ha començat' : t.acabat ? `S'ha acabat (${de})` : `${t.enMarxa ? 'En marxa' : 'Aturat'}, ${de}`;
    $('#t-marxa').firstChild.textContent = t.enMarxa ? 'Pausa ' : t.actiu && !t.acabat && t.restant < t.durada ? 'Continua ' : 'Comença ';
    const delBloc = b ? `${b.nom}: ${b.durada} min` : '';
    const p = $('#t-presets');
    if (p.dataset.bloc !== delBloc || !p.children.length) {
      p.dataset.bloc = delBloc;
      p.replaceChildren(...[1, 5, 10, 15, 20, 25].map((m) =>
        h('button', { type: 'button', class: 'boto petit', 'aria-label': `${m} minuts`, onclick: () => { if (agafaPantalla()) posaTemps(m * 60); } }, `${m}`)));
      if (b) p.append(h('button', { type: 'button', class: 'boto petit', onclick: () => { if (agafaPantalla()) posaTemps(segonsDe(blocActual())); } }, delBloc));
    }
    for (const v of Object.values(VISTES)) v.pintaTemps();
  }
  // Escriure el temps a mà: «8» són vuit minuts; «7:30», set i mig; «0:45», quaranta-cinc segons.
  function llegeixTemps(txt) {
    const m = /^\s*(\d{1,3})(?:\s*[:.,']\s*(\d{1,2}))?\s*$/.exec(txt);
    if (!m) return null;
    const seg = Number(m[1]) * 60 + Number(m[2] || 0);
    return seg > 0 ? seg : null;
  }
  function editaTemps() {
    const i = $('#t-edita');
    i.value = $('#t-digits').dataset.txt;
    i.dataset.abans = i.value;
    $('#t-digits').hidden = true;
    i.hidden = false;
    i.focus();
    i.select();
  }
  function acabaEditarTemps(aplica) {
    const i = $('#t-edita');
    if (i.hidden) return;
    i.hidden = true;
    $('#t-digits').hidden = false;
    if (!aplica || i.value.trim() === i.dataset.abans) return;
    const seg = llegeixTemps(i.value);
    if (!seg) { avis('Escriu el temps en minuts (8) o en minuts i segons (7:30).', true); return; }
    if (!agafaPantalla()) return;
    const t = E.temps;
    const aMig = t.actiu && !t.acabat && (t.enMarxa || t.restant < t.durada);
    if (aMig) { posaRestant(seg, t.enMarxa); canviTemps(); } else posaTemps(seg, false);
  }

  // ---------- Vídeo en pantalla ----------
  function ordreVideo(accio, extra = {}) {
    if (!agafaPantalla()) return;
    const ordre = { accio, ...extra };
    for (const w of finestresDirecte()) envia(w, { t: 'video', ...ordre });
    if (E.compartit && E.compartit.dins()) E.compartit.demana('video', { ordre }).catch(() => {});
  }
  function videoPlayPausa() {
    const st = E.videoEstat;
    if (st && st.hiHa) ordreVideo(st.pausat ? 'play' : 'pausa');
  }
  function pintaVideo() {
    const r = troba(E.directe.id);
    const esVideo = !!(r && r.fitxa.tipus === 'video' && !r.fitxa.bucle);
    $('#video').hidden = !esVideo;
    if (!esVideo) return;
    const st = E.videoEstat || {};
    $('#v-play').textContent = st.pausat === false ? 'Pausa' : 'Play';
    $('#v-so').textContent = st.mut ? 'Activa el so' : 'Silencia';
    $('#v-temps').textContent = st.durada ? `${formatVideo(st.temps)} / ${formatVideo(st.durada)}` : '';
  }

  // ---------- Guió ----------
  const NOMS = { portada: 'Portada', pregunta: 'Pregunta', 'pregunta-temps': 'Preg.+temps', imatge: 'Imatge', video: 'Vídeo', text: 'Text', llista: 'Llista', recollides: 'Preguntes', temporitzador: 'Temps', lliure: 'Lliure' };
  // Fitxes que es poden afegir des del guió, amb el seu contingut inicial.
  const NOVES = [
    ['pregunta', 'Pregunta', { text: '', detall: '' }],
    ['pregunta-temps', 'Pregunta amb el temps en gran', { text: '', detall: '' }],
    ['text', 'Text o cita', { text: '', autor: '' }],
    ['llista', 'Llista', { titol: '', items: [] }],
    ['recollides', 'Preguntes per als experts (conclusions)', {}],
    ['temporitzador', 'Temporitzador a tota pantalla', {}],
    ['portada', 'Portada', {}],
  ];
  // Dissenys intercanviables per al mateix text: es pot canviar d'un a l'altre sense perdre res.
  const DISSENYS = [['pregunta', 'Pregunta'], ['pregunta-temps', 'Pregunta amb el temps en gran'], ['text', 'Text o cita']];
  function etiqueta(f) {
    if (f.pissarra) return 'Pissarra';
    const n = figNum(f.id);
    return n ? `fig. ${n}` : NOMS[f.tipus] || f.tipus;
  }
  const textsDe = (f) => (f.elements || []).filter((e) => e.mena === 'text' && !e.camp);
  function resum(f) {
    switch (f.tipus) {
      case 'portada': return E.sessio.titol;
      case 'pregunta': case 'pregunta-temps': case 'text': return f.text;
      case 'imatge': case 'video': return f.peu || (f.origen && f.origen.cami.split('/').pop()) || f.media;
      case 'llista': return f.titol;
      case 'recollides': return f.titol || ACTIVITAT.textos.recollides;
      case 'temporitzador': return 'Temporitzador a tota pantalla';
      case 'lliure': return textsDe(f).sort((a, b) => b.mida - a.mida).map((e) => e.text)[0] || ((f.elements || []).some((e) => e.camp === 'titol') ? E.sessio.titol : 'Fitxa lliure');
      default: return '';
    }
  }
  // Deixa a «pare» aquests fills i en aquest ordre, tocant només el que calgui.
  function posaFills(pare, fills) {
    fills.forEach((n, i) => { if (pare.children[i] !== n) pare.insertBefore(n, pare.children[i] || null); });
    while (pare.children.length > fills.length) pare.lastElementChild.remove();
  }
  // Un node del guió que només es torna a fer si canvia el que ensenya. Mentre algú altre escriu, el guió es
  // pinta unes quantes vegades per segon: si es refés tot, es perdrien clics i es tancarien els desplegables.
  const nodesGuio = new Map();
  function node(clau, ensenya, de, fes) {
    const ara = JSON.stringify(ensenya);
    let n = nodesGuio.get(clau);
    if (!n || n._ensenya !== ara || n._de !== de) {
      n = Object.assign(fes(), { _ensenya: ara, _de: de });
      nodesGuio.set(clau, n);
    }
    return n;
  }
  function pintaGuio() {
    E.ordre = totes().map((x) => x.fitxa.id);
    const g = $('#guio');
    const seccions = E.sessio.seccions.map((s) => {
      const sec = node(`s ${s.id}`, 0, s, () => h('section', { class: 'g-seccio', 'data-id': s.id }));
      posaFills(sec, [
        node(`c ${s.id}`, [s.nom, s.durada, s.persona], s, () => h('button', { type: 'button', class: 'g-cap', 'data-id': s.id, title: 'Edita el bloc', onclick: () => editaSeccio(s.id) }, [
          h('span', { class: 'g-nom' }, s.nom || 'Sense nom'),
          s.durada ? h('span', { class: 'g-durada' }, `${s.durada} min`) : null,
          s.persona ? h('span', { class: 'g-persona' }, s.persona) : null,
        ])),
        ...s.fitxes.map(nodeFitxa),
        node(`a ${s.id}`, [s.nom, ESTIL.idDe(E.sessio.estil)], s, () => nodeAfegeix(s)),
      ]);
      return sec;
    });
    posaFills(g, [...seccions, node('nou bloc', 0, null, () => h('button', { type: 'button', class: 'boto g-nou-bloc', onclick: nouBloc }, '+ Bloc'))]);
    marcaGuio();
  }
  function nodeFitxa(f) {
    const text = resum(f);
    const origen = PROJECTE.deFitxa(f);
    return node(`f ${f.id}`, [etiqueta(f), text, E.nous.has(f.id), origen], f, () => h('button', {
      type: 'button', class: 'g-fitxa', 'data-id': f.id, draggable: 'true',
      onclick: () => selecciona(f.id, false),
      ondblclick: () => { selecciona(f.id, false); enviaPreparat(); },
    }, [
      h('span', { class: 'g-tipus' }, etiqueta(f)),
      h('span', { class: 'g-text' + (text ? '' : ' buit') }, [
        text || 'Per omplir',
        E.nous.has(f.id) ? h('span', { class: 'g-nou' }, 'nou') : null,
      ]),
      origen && h('span', { class: `g-origen${origen.vella ? ' vella' : ''}` }, origen.text),
    ]));
  }
  function nodeAfegeix(s) {
    const tria = h('select', {
      class: 'mini-boto', 'aria-label': `Afegeix una fitxa a ${s.nom}`,
      onchange: (e) => {
        const nova = NOVES.find((x) => x[0] === e.target.value);
        const disseny = (estil().dissenys || []).find((x) => x.nom === e.target.value);
        e.target.value = '';
        if (nova) afegeix(s, { tipus: nova[0], ...copia(nova[2]) });
        else novaLliure(s, disseny);
      },
    }, [
      h('option', { value: '' }, '+ Afegeix…'),
      ...NOVES.map(([v, nom]) => h('option', { value: v }, nom)),
      h('optgroup', { label: 'Lliures (es munten a mà)' }, [h('option', { value: 'blanc' }, 'En blanc'), ...(estil().dissenys || []).map((d) => h('option', { value: d.nom }, d.nom))]),
    ]);
    return h('div', { class: 'g-afegeix' }, [
      tria,
      h('button', { type: 'button', class: 'mini-boto', onclick: () => triaFitxers(s) }, '+ Imatge o vídeo'),
    ]);
  }
  function marcaGuio() {
    for (const b of document.querySelectorAll('.g-fitxa')) {
      b.classList.toggle('sel', b.dataset.id === E.seleccio && !E.edicio);
      b.classList.toggle('directe', b.dataset.id === E.directe.id);
    }
    for (const b of document.querySelectorAll('.g-cap')) b.classList.toggle('sel', b.dataset.id === E.edicio);
    pintaActualitza();
    pintaGent();
  }
  function selecciona(id, desplaca = true) {
    E.seleccio = id;
    E.avancat = false;
    E.edicio = null;
    guardaMoment();
    diguesOnSoc();
    marcaGuio();
    pintaEditor();
    pintaNota();
    mostraPreparat();
    if (desplaca) {
      const b = document.querySelector(`.g-fitxa[data-id="${id}"]`);
      if (b) b.scrollIntoView({ block: 'nearest' });
    }
  }
  function mouSeleccio(d) {
    const ids = totes().map((x) => x.fitxa.id);
    if (!ids.length) return;
    const i = ids.indexOf(E.seleccio);
    selecciona(ids[Math.max(0, Math.min(ids.length - 1, i < 0 ? 0 : i + d))]);
  }
  function editaSeccio(id) {
    E.edicio = id;
    marcaGuio();
    pintaEditor();
  }

  // ---------- Editor ----------
  const AJUSTOS = [['sencera', "Sencera, a tota l'alçada (no es retalla)"], ['omple', 'Omple tota la pantalla (retalla les vores)'], ['lamina', 'Petita, enganxada sobre el fons']];
  const RELLOTGE = [['', "Com digui l'interruptor del temporitzador"], ['si', 'Sí, sempre'], ['no', 'No, mai']];
  const PREGUNTA = [['text', 'Pregunta', 'area'], ['detall', 'Segona frase, més petita (opcional)', 'area']];
  const CAMPS = {
    portada: [['s:titol', 'Títol de la sessió', 'text'], ['s:etiqueta', 'Etiqueta (per exemple, Sessió 1)', 'text'], ['s:data', 'Data', 'date'], ['s:activitat', 'Activitat', 'text']],
    pregunta: PREGUNTA,
    'pregunta-temps': PREGUNTA,
    imatge: [['peu', 'Peu de la imatge (surt al costat de «fig.»)', 'text'], ['font', "Autor i llicència (en petit, sota el peu)", 'text'], ['ajust', 'Com es veu', 'select', AJUSTOS]],
    video: [['peu', 'Peu (només surt si va en bucle)', 'text'], ['font', 'Autor (només surt si va en bucle)', 'text'], ['bucle', 'En bucle i sense so, com un GIF', 'check'], ['ajust', 'Com es veu si va en bucle', 'select', AJUSTOS], ['mut', 'Sense so', 'check']],
    text: [['text', 'Text', 'area'], ['autor', 'Autor o font (opcional)', 'text']],
    llista: [['titol', 'Títol', 'text'], ['items', 'Elements, un per línia', 'linies']],
    recollides: [['titol', 'Títol', 'text']],
    temporitzador: [],
  };
  const AMB_FONS = ['portada', 'pregunta', 'pregunta-temps', 'text', 'llista', 'recollides', 'temporitzador'];
  const teTemps = (f) => ['temporitzador', 'pregunta-temps'].includes(f.tipus) || teCamp(f, 'temps');

  function camp(obj, clau, etiq, tipus, onCanvi, opcions, defecte) {
    if (tipus === 'select') {
      const s = h('select', { onchange: (e) => { obj[clau] = e.target.value; onCanvi(); } },
        opcions.map(([v, nom]) => h('option', { value: v }, nom)));
      // Un valor que no és a la llista (el fons d'un altre estil) és com no haver-ne triat cap.
      s._llegeix = () => { const v = String(obj[clau] == null ? '' : obj[clau]); return opcions.some(([o]) => o === v) ? v : String(defecte != null ? defecte : opcions[0][0]); };
      s.value = s._llegeix();
      return h('label', { class: 'camp' }, [h('span', null, etiq), s]);
    }
    if (tipus === 'check') {
      const casella = h('input', { type: 'checkbox', checked: !!obj[clau], onchange: (e) => { obj[clau] = e.target.checked; onCanvi(); } });
      casella._llegeix = () => !!obj[clau];
      return h('label', { class: 'check' }, [casella, etiq]);
    }
    const llegeix = () => (tipus === 'linies' ? (obj[clau] || []).join('\n') : obj[clau] == null ? '' : String(obj[clau]));
    const input = tipus === 'area' || tipus === 'linies' ? h('textarea', { rows: tipus === 'linies' ? 7 : 3, value: llegeix() })
      : h('input', { type: tipus === 'num' ? 'number' : tipus, min: tipus === 'num' ? 0 : null, value: llegeix() });
    input._llegeix = llegeix;
    input.addEventListener('input', () => {
      obj[clau] = tipus === 'linies' ? input.value.split('\n') : tipus === 'num' ? Number(input.value) || 0 : input.value;
      onCanvi();
    });
    return h('label', { class: 'camp' }, [h('span', null, etiq), input]);
  }
  const mostraEstil = (id) => h('span', { class: 'mostra-estil', title: ESTIL.de(id).nom }, ESTIL.de(id).mostra.map((c) => h('i', { style: `background:${c}` })));
  // Com es veu el que es projecta: un botó per estil, amb els seus colors.
  function triaEstil(grup, llegeix, desa) {
    return h('fieldset', { class: 'tria-estil' }, [h('legend', null, 'Estil del que es projecta'), ...ESTIL.llista().map(([id, nom]) => {
      const r = h('input', { type: 'radio', name: grup, value: id, checked: llegeix() === id, onchange: () => desa(id) });
      r._llegeix = () => llegeix() === id;
      return h('label', null, [r, mostraEstil(id), nom]);
    })]);
  }
  // El que es canvia al costat d'una fitxa lliure que s'està veient surt de seguida, però només allò: el
  // que s'hagi mogut a l'editor sense enviar, o una nota, no ha d'arribar al públic.
  function alDirecte(f, canvia) {
    if (E.directe.id !== f.id || !E.directe.versio || !portoJo()) return;
    if (E.compartit && !compartint()) E.fetSol = true;
    canvia(E.directe.versio);
    guardaMoment();
  }
  function canviFitxa(f) {
    if (f.tipus !== 'lliure') alDirecte(f, (v) => posaContingut(v, f));
    programaDesa();
    pintaGuio();
    pintaNota();
    refresca();
  }
  function canviSessio() {
    programaDesa();
    pintaBarra();
    pintaGuio();
    refresca();
  }
  // Quins camps ensenya l'editor: si no canvia, n'hi ha prou de posar-hi els valors nous.
  const DADES_SESSIO = 'sessio';                     // E.edicio, quan s'editen les dades de la sessió i no un bloc
  function formaEditor() {
    if (E.edicio) return `bloc ${E.edicio}`;
    const r = troba(E.seleccio);
    return r ? JSON.stringify([ESTIL.idDe(E.sessio.estil), r.fitxa.id, r.fitxa.tipus, !!r.fitxa.bucle, !!r.fitxa.abans, teTemps(r.fitxa), PROJECTE.deFitxa(r.fitxa), textsDe(r.fitxa).map((e) => e.id)]) : '';
  }
  function pintaEditor() {
    const ed = $('#editor');
    E.forma = formaEditor();
    ed.replaceChildren();
    $('#b-envia').disabled = !E.seleccio;
    if (E.edicio === DADES_SESSIO) {
      for (const [clau, etiq, tipus] of CAMPS.portada) ed.append(camp(E.sessio, clau.slice(2), etiq, tipus, canviSessio));
      ed.append(triaEstil('estil', () => ESTIL.idDe(E.sessio.estil), (id) => { E.sessio.estil = id; canviSessio(); }));
      return;
    }
    if (E.edicio) { editorSeccio(ed); return; }
    const r = troba(E.seleccio);
    if (!r) { ed.append(h('p', { class: 'buit' }, 'Tria una fitxa del guió per preparar-la.')); return; }
    const f = r.fitxa;
    const canvi = () => canviFitxa(f);
    if (f.tipus === 'lliure') {
      ed.append(h('div', { class: 'editor-botons' }, [
        h('button', { type: 'button', class: 'boto', onclick: () => EDITOR.obre(f) }, "Obre l'editor"),
        f.abans && h('button', { type: 'button', class: 'boto', onclick: () => aAutomatica(f) }, 'Torna al disseny automàtic'),
      ]));
    } else if (f.tipus !== 'video' || f.bucle) {
      ed.append(h('div', { class: 'disseny' }, [
        DISSENYS.some(([t]) => t === f.tipus) && camp(f, 'tipus', 'Disseny', 'select', () => { canvi(); pintaEditor(); }, DISSENYS),
        h('button', {
          type: 'button', class: 'boto', title: 'Mou, canvia i afegeix qualsevol cosa de la fitxa. Sempre pots tornar al disseny automàtic.', onclick: () => aLliure(f),
        }, 'Canvia el disseny a mà'),
      ]));
    }
    if (f.tipus === 'lliure') {
      for (const e of textsDe(f)) ed.append(camp(e, 'text', { text: 'Text', detall: 'Segona frase', autor: 'Autor o font', peu: 'Peu', font: 'Autor i llicència', titol: 'Títol' }[e.rol] || 'Text', 'area', () => {
        alDirecte(f, (v) => { const x = (v.elements || []).find((y) => y.id === e.id); if (x) x.text = e.text; });
        canvi();
      }));
    }
    for (const [clau, etiq, tipus, opcions] of CAMPS[f.tipus] || []) {
      if (clau.startsWith('s:')) ed.append(camp(E.sessio, clau.slice(2), etiq, tipus, canviSessio));
      else ed.append(camp(f, clau, etiq, tipus, canvi, opcions));
    }
    const { fons, fonsPerDefecte = {} } = estil();
    if (AMB_FONS.includes(f.tipus) && fons) {
      ed.append(camp(f, 'fons', 'Fons', 'select', canvi, fons, fonsPerDefecte[f.tipus] || fons[0][0]));
    }
    const esFoto = teFig(f) || f.pissarra;
    if (esFoto || (AMB_FONS.includes(f.tipus) && f.tipus !== 'portada')) {
      ed.append(camp(f, 'senseTitol', "Amaga el nom del bloc de dalt a l'esquerra", 'check', canvi));
    }
    if (esFoto) ed.append(camp(f, 'sensePeu', 'Amaga el peu («fig.», el text i l\'autor)', 'check', canvi));
    if (!teTemps(f)) {
      ed.append(camp(f, 'rellotge', 'Rellotge petit al racó', 'select', () => { alDirecte(f, (v) => { v.rellotge = f.rellotge; }); canvi(); }, RELLOTGE));
    }
    if (f.media) ed.append(h('p', { class: 'fitxer' }, /^https?:/.test(f.media) ? `Enllaç: ${f.media}` : `Fitxer: media/${f.media}`));
    const origen = PROJECTE.deFitxa(f);
    if (origen) ed.append(h('div', { class: 'pr-fila' }, [h('p', { class: 'fitxer' }, `${origen.text}.`), h('button', { type: 'button', class: 'boto petit', title: 'La fitxa es queda la imatge que té, i ja no avisarà si el fitxer canvia', onclick: () => PROJECTE.desenllaca(f) }, 'Desenllaça-la')]));
    ed.append(camp(f, 'nota', "Nota per a qui porta l'ordinador (no surt a la pantalla)", 'text', () => canviFitxa(f)));
    ed.append(h('div', { class: 'editor-botons' }, [
      h('button', { type: 'button', class: 'boto', onclick: () => mou(f.id, -1) }, 'Puja'),
      h('button', { type: 'button', class: 'boto', onclick: () => mou(f.id, 1) }, 'Baixa'),
      h('button', { type: 'button', class: 'boto', onclick: () => duplica(f.id) }, 'Duplica'),
      h('button', { type: 'button', class: 'boto perill', title: 'Tecla Supr', onclick: () => elimina(f.id) }, 'Elimina'),
    ]));
  }
  function editorSeccio(ed) {
    const s = E.sessio.seccions.find((x) => x.id === E.edicio);
    if (!s) return;
    const canvi = () => { programaDesa(); pintaGuio(); refresca(); };
    ed.append(camp(s, 'nom', 'Nom', 'text', canvi));
    ed.append(camp(s, 'durada', 'Durada en minuts', 'num', canvi));
    ed.append(camp(s, 'persona', "Qui l'introdueix", 'text', canvi));
    if (esBloc(s)) {
      ed.append(camp(s, 'recollida', 'Preguntes, inquietuds o propostes recollides, una per línia', 'area', () => { programaDesa(); if (E.seccioActual === s.id) pintaRelator(); refresca(); }));
    }
    ed.append(h('div', { class: 'editor-botons' }, [
      h('button', { type: 'button', class: 'boto', onclick: () => mouSeccio(s.id, -1) }, 'Puja el bloc'),
      h('button', { type: 'button', class: 'boto', onclick: () => mouSeccio(s.id, 1) }, 'Baixa el bloc'),
      h('button', { type: 'button', class: 'boto perill', onclick: () => eliminaSeccio(s.id) }, 'Elimina el bloc'),
    ]));
  }
  function pintaNota() {
    const r = troba(E.seleccio);
    const n = $('#nota-prep');
    n.hidden = !(r && r.fitxa.nota);
    n.textContent = r && r.fitxa.nota ? r.fitxa.nota : '';
  }

  // ---------- Canvis al guió ----------
  function afegeix(seccio, dades, despresDe, enfoca = true) {
    const f = { id: nouId(), ...dades };
    const i = despresDe ? seccio.fitxes.findIndex((x) => x.id === despresDe) : -1;
    if (i >= 0) seccio.fitxes.splice(i + 1, 0, f);
    else seccio.fitxes.push(f);
    E.nous.add(f.id);
    programaDesa();
    pintaGuio();
    selecciona(f.id);
    if (enfoca && (f.tipus === 'pregunta' || f.tipus === 'text') && !f.text) {
      const x = $('#editor textarea');
      if (x) x.focus();
    }
    return f;
  }
  function mou(id, d) {
    const r = troba(id);
    if (!r) return;
    const secs = E.sessio.seccions;
    r.seccio.fitxes.splice(r.iF, 1);
    const j = r.iF + d;
    if (j >= 0 && j <= r.seccio.fitxes.length) {
      r.seccio.fitxes.splice(j, 0, r.fitxa);
    } else {
      const s2 = secs[r.iS + d];
      if (!s2) r.seccio.fitxes.splice(r.iF, 0, r.fitxa);
      else if (d < 0) s2.fitxes.push(r.fitxa);
      else s2.fitxes.unshift(r.fitxa);
    }
    programaDesa();
    pintaGuio();
    refresca();
  }
  function elimina(id) {
    const r = troba(id);
    if (!r) return;
    apuntaDesfer(`Treta: ${resum(r.fitxa) || etiqueta(r.fitxa)}`, id);
    const ids = totes().map((x) => x.fitxa.id);
    const seg = ids[ids.indexOf(id) + 1] || ids[ids.indexOf(id) - 1] || null;
    r.seccio.fitxes.splice(r.iF, 1);
    programaDesa();
    pintaGuio();
    selecciona(seg);
  }
  function duplica(id) {
    const r = troba(id);
    if (!r) return;
    const { id: _, ...dades } = copia(r.fitxa);
    afegeix(r.seccio, dades, id, false);
  }
  // Desfer (Ctrl+Z o el botó de l'avís): torna cada fitxa al lloc on era abans de treure-la o moure-la.
  // No toca els textos que s'hagin escrit mentrestant.
  function apuntaDesfer(text, id) {
    const r = troba(id);
    const abans = { fitxa: r.fitxa, seccio: r.seccio, ordre: r.seccio.fitxes.map((f) => f.id) };
    apuntaPas(text, () => {
      const ara = troba(id);
      if (ara) ara.seccio.fitxes.splice(ara.iF, 1);
      const desti = E.sessio.seccions.includes(abans.seccio) ? abans.seccio : E.sessio.seccions[E.sessio.seccions.length - 1];
      // Darrere de la fitxa que tenia al davant, si encara hi és.
      const davant = abans.ordre.slice(0, abans.ordre.indexOf(id)).reverse().find((x) => desti.fitxes.some((f) => f.id === x));
      desti.fitxes.splice(davant ? desti.fitxes.findIndex((f) => f.id === davant) + 1 : 0, 0, abans.fitxa);
      programaDesa();
      pintaGuio();
      selecciona(id);
      refresca();
    });
  }
  function apuntaPas(text, pas) {
    E.desfer.push(pas);
    if (E.desfer.length > 50) E.desfer.shift();
    if (E.avisDesfer) E.avisDesfer.remove();
    const d = h('div', { class: 'avis-c avis-desfer' }, [
      h('span', null, text.length > 60 ? `${text.slice(0, 60)}…` : text),
      h('button', { type: 'button', class: 'boto', onclick: () => { d.remove(); desfes(pas); } }, 'Desfés (Ctrl+Z)'),
    ]);
    E.avisDesfer = d;
    $('#avisos').append(d);
    setTimeout(() => d.remove(), 7000);
  }
  function desfes(pas = E.desfer[E.desfer.length - 1]) {
    if (!pas) return;
    E.desfer = E.desfer.filter((x) => x !== pas);
    if (E.avisDesfer) E.avisDesfer.remove();
    pas();
  }
  // Moure una fitxa davant d'una altra (o al final del bloc, si «davant» és null).
  function mouA(id, seccioId, davant) {
    const r = troba(id);
    const s = E.sessio.seccions.find((x) => x.id === seccioId);
    if (!r || !s || davant === id) return;
    const seguent = r.seccio.fitxes[r.iF + 1];
    if (s === r.seccio && (seguent ? seguent.id : null) === davant) return;   // ja hi és
    apuntaDesfer(`Moguda a ${s.nom}`, id);
    r.seccio.fitxes.splice(r.iF, 1);
    const i = davant ? s.fitxes.findIndex((f) => f.id === davant) : -1;
    s.fitxes.splice(i < 0 ? s.fitxes.length : i, 0, r.fitxa);
    programaDesa();
    pintaGuio();
    selecciona(id, false);
    refresca();
  }
  // ---------- Fitxes lliures ----------
  // El contingut canvia dins del mateix objecte: els passos per desfer el tenen agafat.
  function posaContingut(f, nova) {
    for (const k of Object.keys(f)) delete f[k];
    Object.assign(f, copia(nova));
  }
  function substitueix(f, nova) {
    posaContingut(f, nova);
    programaDesa();
    pintaGuio();
    if (E.seleccio === f.id) selecciona(f.id, false);
    refresca();
  }
  function novaLliure(seccio, disseny = {}) {
    const elements = copia(disseny.elements || []).map((e) => ({ id: nouId(), ...e }));
    EDITOR.obre(afegeix(seccio, { tipus: 'lliure', fons: disseny.fons || '', elements }));
  }
  // La vista prèvia munta la fitxa automàtica, en mesura les peces i les torna com a elements.
  const esperen = new Map();
  async function descompon(id) {
    const m = await missatge({ id });
    return new Promise((ok, ko) => {
      esperen.set(id, ok);
      setTimeout(() => { if (esperen.get(id) === ok) { esperen.delete(id); ko(new Error('la vista prèvia no respon')); } }, 8000);
      envia(ifPrep.contentWindow, { ...m, t: 'descompon' });
    });
  }
  async function aLliure(f) {
    if (esperen.has(f.id)) return;                     // ja s'hi està passant (doble clic)
    try {
      const { elements, fons } = await descompon(f.id);
      for (const e of f.origen ? elements : []) if (e.media === f.media) e.origen = copia(f.origen);
      const vella = copia(f);
      const { id, nota, rellotge, ...abans } = copia(f);
      substitueix(f, { id, tipus: 'lliure', fons, elements: elements.map((e) => ({ id: nouId(), ...e })), nota, rellotge, abans });
      E.acabadaDePassar = { id, vella, nova: copia(f) };
      EDITOR.obre(f);
    } catch (e) {
      avis(`No s'ha pogut obrir l'editor: ${e.message}.`, true);
    }
  }
  // Els textos que s'hagin canviat es queden; el que es perd és on era cada cosa.
  function aAutomatica(f) {
    const vella = copia(f);
    const { id, nota, rellotge, abans, elements } = vella;
    const nova = { id, ...abans, nota, rellotge };
    for (const e of elements) if (e.rol) nova[e.rol] = e.rol === 'items' ? e.text.split('\n') : e.text;
    alDirecte(f, (v) => posaContingut(v, nova));
    substitueix(f, nova);
    apuntaPas('Torna a tenir el disseny automàtic', () => substitueix(f, vella));
  }
  EDITOR.munta($('#lliure'), {
    ctx: (f) => ctxDe({ id: f.id }),
    estil: () => E.sessio.estil,
    mitja: mediaPer,
    desaFitxer: (file) => desaFitxer(file),
    lletres: () => E.sessio.lletres || [],
    async afegeixLletra(nom, file) {
      const ll = E.sessio.lletres = E.sessio.lletres || [];
      if (!ll.some((l) => l.nom === nom)) {
        const media = await desaFitxer(file);
        if (!media) return null;
        ll.push({ nom, media });
        LLENC.registraLletres(await lletresSessio());
        programaDesa();
      }
      return nom;
    },
    async bibliotecaSessio() {
      const noms = [...new Set(totes().flatMap((x) => LLENC.mitjansDe(x.fitxa)))];
      const peces = await Promise.all(noms.map(async (nom) => ({ nom, media: nom, mena: esVideo(nom) ? 'video' : 'imatge', src: COMU.url(await mediaPer(nom)) })));
      return { nom: E.sessio.titol, colors: [], lletres: [], grups: peces.length ? [{ nom: 'Imatges i vídeos', peces }] : [] };
    },
    temps() {
      const s = E.temps.actiu ? restant() : segonsDe((troba(EDITOR.fitxa().id) || {}).seccio);
      return { queda: s, total: E.temps.actiu ? Math.max(E.temps.durada, s) : s, corre: E.temps.actiu };
    },
    enPantalla: (f) => (E.directe.id !== f.id ? 'no' : esIgualQueLaVersio(f) ? 'igual' : 'vella'),
    existeix: (f) => f.tipus === 'lliure' && !!troba(f.id),
    canvi() { programaDesa(); pintaGuio(); refresca(); },
    envia: (f) => { enviaFitxa(f.id); },
    haObert: () => diguesOnSoc(),
    tanca(f) {
      // S'hi ha entrat per mirar i no s'ha tocat res: torna a ser la fitxa automàtica d'abans.
      const p = E.acabadaDePassar;
      E.acabadaDePassar = null;
      if (p && p.id === f.id && troba(f.id) && CANVIS.igual(f, p.nova) && !(E.directe.id === f.id && E.directe.versio.tipus === 'lliure')) substitueix(f, p.vella);
      selecciona(troba(f.id) ? f.id : E.seleccio);
    },
    cerca: () => CERCA.obre(),
    avis: (...a) => avis(...a),
  });

  // ---------- Els documents finals ----------
  DOCUMENTS.munta($('#documents'), {
    sessio: () => E.sessio, esBloc,
    preguntaDe(s) { const f = s.fitxes.find(esPregunta); return f ? partsPregunta(f) : {}; },
    preguntes: preguntesPerMostrar, portaPreguntes, data: () => dataLlarga(E.sessio.data),
    canvi() { programaDesa(); pintaGuio(); posaCamps($('#relator')); refresca(); },
    posaCamps, nomNet: netejaNom, desaFitxer,
    srcDe: async (nom) => COMU.url(await mediaPer(nom)),
    fitxer: async (nom) => { const m = await mediaPer(nom); if (!m) throw new Error('no hi és'); return m.blob || (await fetch(m.url)).blob(); },
    tancat() { pintaTot(); pintaRelator(); },
    avis: (...a) => avis(...a),
  });
  $('#m-documents').addEventListener('click', () => { tancaMenu(); DOCUMENTS.obre(); });

  // ---------- La vista del relator ----------
  RELATOR.munta($('#relator-mobil'), {
    sessio: () => E.sessio, esBloc, esConclusions, actual: () => E.seccioActual,
    preguntaDe: (s) => { const f = s.fitxes.find(esPregunta); return f ? textPregunta(f) : ''; },
    canvi() { programaDesa(); pintaRelator(); refresca(); },
    async afegeixFoto(idSeccio, file) {
      const s = E.sessio.seccions.find((x) => x.id === idSeccio);
      const media = s && await desaFitxer(file);
      if (!media) throw new Error("no s'ha pogut desar");
      s.fitxes.push({ id: nouId(), tipus: 'imatge', media, peu: `Pissarra. ${s.nom}`, pissarra: true });
      programaDesa();
      pintaGuio();
      avis('Foto enviada. Ja surt al guió.');
    },
    treu(id) { elimina(id); RELATOR.pinta(true); },
    srcDe: async (nom) => COMU.url(await mediaPer(nom)),
    temps: () => ({ queda: restant(), corre: E.temps.enMarxa }),
    estat: () => (E.compartit ? $('#desat').textContent.split('. ')[0] : ''),
    surt: surtVista,
    avis: (...a) => avis(...a),
  });

  // ---------- La vista del moderador ----------
  const perModerador = ({ fitxa, seccio }, bloc) => ({
    id: fitxa.id, etiqueta: etiqueta(fitxa), text: esPregunta(fitxa) ? textPregunta(fitxa) : resum(fitxa), pregunta: esPregunta(fitxa), nota: fitxa.nota || '',
    bloc: seccio && seccio.id !== bloc ? seccio.nom : '',
  });
  let ultimaVista = null;                              // en repòs o en negre, «després» continua sent la que toca
  MODERADOR.munta($('#moderador-mobil'), {
    titol: () => E.sessio.titol,
    ara() {
      if (E.directe.especial) return { id: E.directe.especial, etiqueta: E.directe.especial === 'negre' ? 'Pantalla en negre' : 'Pantalla de repòs' };
      ultimaVista = E.directe.id;
      const r = troba(E.directe.id);
      return perModerador(r || { fitxa: E.directe.versio }, r && r.seccio.id);
    },
    cua() {
      const r = troba(E.directe.id || (E.directe.especial === 'negre' && E.abansNegre && E.abansNegre.id) || ultimaVista);
      const l = totes();
      return l.slice(r ? l.findIndex((x) => x.fitxa.id === r.fitxa.id) + 1 : 0).map((x) => perModerador(x, r && r.seccio.id));
    },
    bloc() { const s = E.sessio.seccions.find((x) => x.id === E.seccioActual); return s ? { nom: s.nom, persona: s.persona || '' } : null; },
    recollides() { const s = E.sessio.seccions.find((x) => x.id === E.seccioActual); return s ? recollidesDe(s) : []; },
    porta: () => (laPortaUnAltre() ? { text: `La pantalla la ${quiHiEs().length > 1 ? 'porten' : 'porta'} ${enumera(quiHiEs())}.`, espera: !!E.demanada && !E.demanadaFa, igualment: !!E.demanadaFa } : null),
    demana: () => demanaPantalla(), agafa: () => torn('agafa'),
    envia: (id) => enviaFitxa(id), marxa: marxaTemps, ajusta: ajustaTemps,
    temps: () => ({ queda: E.temps.actiu ? restant() : segonsDe(E.sessio.seccions.find((x) => x.id === E.seccioActual) || blocActual()), corre: E.temps.enMarxa, actiu: E.temps.actiu, acabat: E.temps.acabat, durada: E.temps.durada }),
    estat: () => (E.compartit ? $('#desat').textContent.split('. ')[0] : ''),
    surt: surtVista,
  });

  // Les vistes per al mòbil. L'adreça diu la sessió i la vista: així l'enllaç hi va directe, i recarregar hi torna.
  const VISTES = { relator: RELATOR, moderador: MODERADOR };
  const vistaOberta = () => Object.keys(VISTES).find((k) => VISTES[k].obert());
  function posaAdreca() {
    if (E.magatzem.tipus === 'web') history.replaceState(null, '', `#${[E.magatzem.info.id, vistaOberta()].filter(Boolean).join('/')}`);
  }
  function obreVista(quina) { $('#papers').hidden = true; VISTES[quina].obre(); posaAdreca(); }
  function surtVista() { VISTES[vistaOberta()].tanca(); posaAdreca(); pintaGuio(); }
  const pintaVistes = () => { for (const v of Object.values(VISTES)) v.pinta(); };
  $('#p-taula').addEventListener('click', () => { $('#papers').hidden = true; });
  for (const quina of Object.keys(VISTES)) {
    $(`#p-${quina}`).addEventListener('click', () => obreVista(quina));
    $(`#m-${quina}`).addEventListener('click', () => { tancaMenu(); obreVista(quina); });
    $(`#m-enllac-${quina}`).addEventListener('click', () => {
      tancaMenu();
      const u = `${location.href.split('#')[0]}#${E.magatzem.info.id}/${quina}`;
      navigator.clipboard.writeText(u).then(() => avis("Enllaç copiat. També li caldrà el codi d'accés."), () => avis("No s'ha pogut copiar.", true));
    });
  }

  // Arrossegar fitxes dins del guió
  function preparaArrossega(g) {
    let id = null;
    let lloc = null;     // { seccio, davant }
    const neteja = () => { for (const x of g.querySelectorAll('.cau-abans, .cau-despres')) x.classList.remove('cau-abans', 'cau-despres'); };
    g.addEventListener('dragstart', (e) => {
      const b = e.target.closest && e.target.closest('.g-fitxa');
      if (!b) return;
      id = b.dataset.id;
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('application/x-fitxa', id);
    });
    // Si la fitxa que s'arrossega es torna a pintar, el navegador pot no avisar que s'ha acabat: es mira
    // què porta de debò, i no només l'id que en quedava.
    const esFitxa = (e) => id && e.dataTransfer.types.includes('application/x-fitxa');
    g.addEventListener('dragover', (e) => {
      if (!esFitxa(e)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      const caixa = g.getBoundingClientRect();      // desplaça el guió a prop de les vores
      if (e.clientY < caixa.top + 40) g.scrollTop -= 12;
      else if (e.clientY > caixa.bottom - 40) g.scrollTop += 12;
      neteja();
      lloc = null;
      const sec = e.target.closest('.g-seccio');
      if (!sec) return;
      const files = [...sec.querySelectorAll('.g-fitxa')];
      const sota = files.find((b) => { const r = b.getBoundingClientRect(); return e.clientY < r.top + r.height / 2; });
      if (sota) sota.classList.add('cau-abans');
      else (files[files.length - 1] || sec.querySelector('.g-cap')).classList.add('cau-despres');
      lloc = { seccio: sec.dataset.id, davant: sota ? sota.dataset.id : null };
    });
    g.addEventListener('drop', (e) => {
      if (!esFitxa(e)) return;
      e.preventDefault();
      e.stopPropagation();
      const [quina, on] = [id, lloc];
      id = null;
      neteja();
      if (on) mouA(quina, on.seccio, on.davant);
    });
    g.addEventListener('dragend', () => { id = null; neteja(); });
  }
  preparaArrossega($('#guio'));

  function nouBloc() {
    const secs = E.sessio.seccions;
    const n = secs.filter(esBloc).length + 1;
    const s = { id: nouId(), nom: `Bloc ${n}`, durada: 15, persona: '', recollida: '', fitxes: [{ id: nouId(), tipus: 'pregunta', text: '', detall: '' }] };
    const iConcl = secs.findIndex(esConclusions);
    secs.splice(iConcl >= 0 ? iConcl : secs.length, 0, s);
    programaDesa();
    pintaGuio();
    editaSeccio(s.id);
  }
  function mouSeccio(id, d) {
    const secs = E.sessio.seccions;
    const i = secs.findIndex((x) => x.id === id);
    const j = i + d;
    if (i < 0 || j < 0 || j >= secs.length) return;
    [secs[i], secs[j]] = [secs[j], secs[i]];
    programaDesa();
    pintaGuio();
    refresca();
  }
  function eliminaSeccio(id) {
    const secs = E.sessio.seccions;
    const i = secs.findIndex((x) => x.id === id);
    if (i < 0 || !confirm(`Vols eliminar «${secs[i].nom}» i totes les seves fitxes?`)) return;
    secs.splice(i, 1);
    E.edicio = null;
    programaDesa();
    pintaGuio();
    selecciona((totes()[0] || { fitxa: {} }).fitxa.id || null);
  }

  // ---------- Afegir imatges i vídeos ----------
  // Darrere de la fitxa preparada, si l'ha triada algú. Si la preparada és només la que ve després de
  // la que hi ha en pantalla, el que és nou va entre totes dues: és el que s'ensenyarà a continuació.
  function seccioDesti() {
    const r = (E.avancat && troba(E.directe.id)) || troba(E.seleccio) || troba(E.directe.id);
    if (r) return { seccio: r.seccio, despres: r.fitxa.id };
    const secs = E.sessio.seccions;
    return { seccio: secs[secs.length - 1], despres: null };
  }
  // On van els fitxers que arriben de fora (enganxats, arrossegats, baixats): a la fitxa oberta a
  // l'editor o, si no n'hi ha cap, com a fitxes noves del guió. Es decideix quan es demanen, perquè un
  // vídeo pot trigar un parell de minuts a baixar.
  function destiFitxers(ev) {
    const oberta = EDITOR.fitxa();
    if (!oberta) { const desti = seccioDesti(); return (files, dades) => afegeixFitxers(files, desti, dades); }
    const punt = ev && EDITOR.punt(ev);
    const r = troba(oberta.id);
    return (files, dades) => (EDITOR.fitxa() === oberta ? EDITOR.afegeixFitxers(files, punt, dades) : afegeixFitxers(files, { seccio: r.seccio, despres: oberta.id }, dades));
  }
  let seccioFitxers = null;
  function triaFitxers(s) {
    seccioFitxers = s;
    $('#fitxers').value = '';
    $('#fitxers').click();
  }
  $('#fitxers').addEventListener('change', (e) => {
    const s = seccioFitxers;
    const desti = s ? { seccio: s, despres: s.fitxes.length ? s.fitxes[s.fitxes.length - 1].id : null } : seccioDesti();
    afegeixFitxers([...e.target.files], desti);
  });
  function netejaNom(nom) {
    return nom.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
      .replace(/[^a-z0-9.]+/g, '-').replace(/^-+|-+$/g, '') || 'fitxer';
  }
  async function nomLliure(nom) {
    const p = nom.lastIndexOf('.');
    const base = p > 0 ? nom.slice(0, p) : nom;
    const ext = p > 0 ? nom.slice(p) : '';
    let c = nom;
    let n = 2;
    while (E.media.has(c) || (await E.magatzem.existeixMedia(c))) c = `${base}-${n++}${ext}`;
    return c;
  }
  function duradaVideo(file) {
    return new Promise((ok) => {
      const v = document.createElement('video');
      const u = URL.createObjectURL(file);
      v.preload = 'metadata';
      v.onloadedmetadata = () => { ok(v.duration); URL.revokeObjectURL(u); };
      v.onerror = () => { ok(Infinity); URL.revokeObjectURL(u); };
      v.src = u;
    });
  }
  const esVideo = (nom) => /\.(mp4|m4v|webm|mov)$/i.test(nom);
  // En una sessió compartida, dues persones poden posar alhora dues «foto.png» diferents. El nom porta una
  // marca del contingut: el mateix fitxer sempre té el mateix nom, i dos de diferents, mai.
  async function nomCompartit(net, file) {
    const tros = file.size > 5e7 ? new Blob([String(file.size), file.slice(0, 2e7), file.slice(-2e7)]) : file;
    const h_ = new Uint8Array(await crypto.subtle.digest('SHA-256', await tros.arrayBuffer()));
    const marca = [...h_.slice(0, 4)].map((b) => b.toString(16).padStart(2, '0')).join('');
    const p = net.lastIndexOf('.');
    const [base, ext] = p > 0 ? [net.slice(0, p), net.slice(p)] : [net, ''];
    return `${base.replace(/^[^a-z0-9]+/, '').slice(0, 80) || 'fitxer'}-${marca}${ext}`;
  }
  async function jaDesat(nom, file) {
    const f = E.media.get(nom) || await E.magatzem.llegeixMedia(nom).catch(() => null);
    if (!f || f.size !== file.size) return false;
    // D'un vídeo gran se'n mira el principi i el final: comparar-lo sencer aturaria la taula uns segons.
    const tros = (x) => (x.size > 8e6 ? new Blob([x.slice(0, 4e6), x.slice(-4e6)]) : x).arrayBuffer();
    const [a, b] = (await Promise.all([tros(f), tros(file)])).map((x) => new Uint8Array(x));
    return a.every((v, i) => v === b[i]);
  }
  // Copia un fitxer a la sessió i torna amb quin nom s'hi ha desat (null, si no s'ha pogut). El mateix
  // fitxer dues vegades (un logo que surt a cada fitxa) no es repeteix.
  async function desaFitxer(file) {
    let original = file.name || '';
    if (!original || /^image\.\w+$/.test(original)) {
      const d = new Date();
      const ext = (file.type.split('/')[1] || 'png').replace('jpeg', 'jpg');
      original = `enganxada-${dosXifres(d.getHours())}${dosXifres(d.getMinutes())}${dosXifres(d.getSeconds())}.${ext}`;
    }
    const net = netejaNom(original);
    const nom = E.compartit ? await nomCompartit(net, file) : (await jaDesat(net, file)) ? net : await nomLliure(net);
    if (E.media.has(nom) || (await E.magatzem.existeixMedia(nom))) return nom;
    try {
      await E.magatzem.desaMedia(nom, file);
    } catch (e) {
      avis(`No s'ha pogut desar ${nom}: ${e.message}`, true);
      return null;
    }
    E.media.set(nom, file);
    return nom;
  }
  // «mes»: el que ja se'n sap, si ve del cercador (el peu, l'autor).
  async function afegeixFitxers(files, desti, mes) {
    let darrera = desti.despres;
    let posada = null;
    for (const file of files) {
      const tipus = file.type.startsWith('image/') ? 'imatge' : file.type.startsWith('video/') ? 'video' : null;
      if (!tipus) { avis(`${file.name || 'Aquest fitxer'} no és una imatge ni un vídeo.`, true); continue; }
      const nom = await desaFitxer(file);
      if (!nom) continue;
      const dades = { tipus, media: nom, peu: '', ...mes };
      if (tipus === 'video' && (await duradaVideo(file)) < 20) dades.bucle = true;
      darrera = posada = afegeix(desti.seccio, dades, darrera, false).id;
      avis(`Afegit a ${desti.seccio.nom}: ${mes && mes.origen ? mes.origen.cami.split('/').pop() : nom}`);
    }
    return posada;                                     // l'última, o null si no se n'ha pogut posar cap
  }
  // A la web, l'ordinador de qui munta les sessions (eines/servidor.mjs) baixa el vídeo i el torna
  // en H.264: queda desat com qualsevol altre fitxer i funciona sense internet.
  async function baixaYoutube(url, ini, fi, mes) {
    const srv = E.magatzem && E.magatzem.envia;
    if (!srv) {
      avis("Els vídeos de YouTube s'han de baixar abans de la sessió. Arrossega aquí el fitxer del vídeo.", true);
      return;
    }
    const posa = destiFitxers();
    const d = h('div', { class: 'avis-c' }, 'Baixant el vídeo de YouTube… Pot trigar un minut o dos. Pots continuar treballant.');
    $('#avisos').append(d);
    try {
      const q = new URLSearchParams({ u: url });
      if (ini) q.set('ini', ini);
      if (fi) q.set('fi', fi);
      const r = await fetch(`${srv.url}/yt?${q}`, { headers: { 'x-testimoni': srv.testimoni } });
      if (!r.ok) {
        const err = await r.json().catch(() => ({}));
        throw new Error(err.error || `error ${r.status}`);
      }
      const b = await r.blob();
      const titol = decodeURIComponent(r.headers.get('x-nom') || 'video-youtube') + (ini || fi || /[?&](t|start)=/.test(url) ? '-tros' : '');
      await posa([new File([b], `${titol}.mp4`, { type: 'video/mp4' })], mes);
    } catch (e) {
      const msg = e instanceof TypeError ? "no hi ha connexió amb l'ordinador que els baixa (potser està apagat)" : e.message;
      avis(`No s'ha pogut baixar el vídeo: ${msg}. També el pots baixar tu i arrossegar-lo aquí.`, true);
    } finally { d.remove(); }
  }
  // Si el navegador no pot baixar la imatge (la web no ho permet), ho prova l'ordinador de qui
  // munta les sessions; si l'enllaç és una pàgina, en treu la imatge principal.
  async function imatgeDelServidor(url) {
    const srv = E.magatzem && E.magatzem.envia;
    if (!srv) return null;
    const r = await fetch(`${srv.url}/img?u=${encodeURIComponent(url)}`, { headers: { 'x-testimoni': srv.testimoni } });
    if (!r.ok) return null;
    const b = await r.blob();
    let nom = decodeURIComponent(r.headers.get('x-nom') || 'imatge');
    if (!/\.\w{2,4}$/.test(nom)) nom += '.' + (b.type.split('/')[1] || 'jpg').replace('jpeg', 'jpg').replace('svg+xml', 'svg');
    return new File([b], nom, { type: b.type });
  }
  async function afegeixEnllac(url) {
    if (/youtu\.?be/.test(url)) { baixaYoutube(url); return; }
    const posa = destiFitxers();
    try {
      let file = null;
      try {
        const r = await fetch(url);
        if (!r.ok) throw new Error();
        const b = await r.blob();
        if (!/^(image|video)\//.test(b.type)) throw new Error();
        file = new File([b], decodeURIComponent(new URL(url).pathname.split('/').pop() || 'imatge'), { type: b.type });
      } catch (e) {
        file = await imatgeDelServidor(url).catch(() => null);
      }
      if (!file) throw new Error();
      await posa([file]);
    } catch (e) {
      if (!EDITOR.obert() && /\.(jpe?g|png|gif|webp|avif|svg)(\?|$)/i.test(url)) {
        const d = seccioDesti();
        afegeix(d.seccio, { tipus: 'imatge', media: url, peu: '' }, d.despres, false);
        avis("Aquesta imatge es carrega d'internet cada vegada: si cau la wifi, no sortirà.");
      } else {
        avis("No he pogut fer servir aquest enllaç. Desa la imatge a l'ordinador i arrossega-la aquí.", true);
      }
    }
  }

  // ---------- El cercador ----------
  const servidorDeSessions = () => E.magatzem && E.magatzem.envia;
  async function delServidor(cami) {
    const srv = servidorDeSessions();
    if (!srv) return null;
    return fetch(`${srv.url}/${cami}`, { headers: { 'x-testimoni': srv.testimoni }, signal: AbortSignal.timeout(30000) });
  }
  async function resultats(cami) {
    const r = await delServidor(cami);
    if (!r || !r.ok) throw Object.assign(new Error('servidor'), { avis: r ? '' : 'Els vídeos de YouTube es busquen des de la web compartida, no des d\'una carpeta.' });
    return (await r.json()).resultats;
  }
  // Un fitxer que ve de fora i pot trigar. «dades»: el que ja se'n sap.
  async function portaFitxer(fes, dades, enviaLa, titol) {
    const posa = destiFitxers();
    const d = h('div', { class: 'avis-c' }, `Portant «${titol}»…`);
    $('#avisos').append(d);
    try {
      const id = await posa([await fes()], dades);
      if (enviaLa && id && E.seleccio === id) await enviaPreparat();
    } catch (e) {
      avis(`No s'ha pogut portar «${titol}»: ${e instanceof TypeError || e.name === 'TimeoutError' ? 'no hi ha connexió' : e.message}.`, true);
    } finally { d.remove(); }
  }
  // ---------- El projecte d'on ve la sessió ----------
  PROJECTE.munta({
    fitxes: () => (E.sessio ? totes().map((x) => x.fitxa) : []),
    posa: (titol, fes, dades) => portaFitxer(fes, dades, false, titol),
    // «desa»: el que ha canviat és la sessió, i no només el que se'n sap.
    haCanviat(desa_) {
      if (!E.sessio) return;
      if (desa_) programaDesa();
      pintaGuio();
      if (E.forma !== formaEditor()) pintaEditor();
      if (desa_) refresca();
      pintaActualitza();
    },
    desaFitxer, avis: (...a) => avis(...a),
    projectant: () => !!(E.pantalla && !E.pantalla.closed),
  });
  CERCA.munta($('#d-cerca'), {
    sessio: () => E.sessio,
    potEnviar: () => !EDITOR.obert(),
    maxVideo: 20 * 60,                                 // el que el servidor accepta de baixar
    altresSessions: async (q) => (servidorDeSessions() ? resultats(`cerca?${new URLSearchParams({ q, menys: E.magatzem.info.id })}`) : []),
    youtube: (q) => resultats(`cerca-yt?${new URLSearchParams({ q })}`),
    async mini(r) {
      const res = await delServidor(`s/${r.sessio || E.magatzem.info.id}/mini/${encodeURIComponent(r.media)}`).catch(() => null);
      if (res && res.ok) return res.blob();
      if (esVideo(r.media)) return null;
      return r.sessio ? this.fitxerDe(r) : COMU.url(await mediaPer(r.media));
    },
    async fitxerDe(r) {
      const res = await delServidor(`s/${r.sessio}/media/${encodeURIComponent(r.media)}`);
      if (!res || !res.ok) throw new Error('no hi és');
      const b = await res.blob();
      return new File([b], r.media.replace(/-[0-9a-f]{8}(?=\.\w+$)/, ''), { type: b.type });
    },
    // Del vídeo, la imatge més gran que en tingui YouTube.
    async imatgeVideo(id) {
      for (const mida of ['maxresdefault', 'sddefault', 'hqdefault']) {
        const file = await imatgeDelServidor(`https://i.ytimg.com/vi/${id}/${mida}.jpg`).catch(() => null);
        if (file) return new File([file], `youtube-${id}.jpg`, { type: file.type });
      }
      throw new Error('YouTube no la dona');
    },
    baixaVideo: baixaYoutube,
    // Ja és al guió: es prepara la fitxa que hi ha. A l'editor, s'hi posa el mateix fitxer.
    async prepara(r, enviaLa) {
      if (EDITOR.obert()) { EDITOR.afegeixMedia(r.tipus, r.media, r.font); return; }
      selecciona(r.fitxa, false);
      if (enviaLa) await enviaPreparat();
    },
    posa: portaFitxer,
  });
  $('#b-cerca').addEventListener('click', CERCA.obre);

  document.addEventListener('paste', (e) => {
    if (!E.sessio || document.querySelector('dialog[open]') || DOCUMENTS.obert()) return;
    if (EDITOR.obert() ? EDITOR.enganxa(e) : editant(e.target)) return;
    const files = [...(e.clipboardData.files || [])];
    if (files.length) { e.preventDefault(); destiFitxers()(files); return; }
    const text = (e.clipboardData.getData('text/plain') || '').trim();
    if (!text) return;
    e.preventDefault();
    if (/^https?:\/\/\S+$/.test(text)) { afegeixEnllac(text); return; }
    const tros = /^(https?:\/\/\S*youtu\.?be\S*)\s+(\d[\d:.hms]*)\s*[-–]\s*(\d[\d:.hms]*)$/.exec(text);
    if (tros) { baixaYoutube(tros[1], tros[2], tros[3]); return; }
    const d = seccioDesti();
    afegeix(d.seccio, { tipus: 'text', text }, d.despres, false);
  });

  let arrossega = 0;
  const portaCoses = (e) => [...(e.dataTransfer ? e.dataTransfer.types : [])].some((t) => t === 'Files' || t === 'text/uri-list');
  addEventListener('dragenter', (e) => {
    if (!E.sessio || !portaCoses(e)) return;
    arrossega++;
    document.body.classList.add('arrossegant');
  });
  addEventListener('dragleave', () => {
    arrossega = Math.max(0, arrossega - 1);
    if (!arrossega) document.body.classList.remove('arrossegant');
  });
  addEventListener('dragover', (e) => { if (E.sessio) e.preventDefault(); });
  addEventListener('drop', (e) => {
    e.preventDefault();
    arrossega = 0;
    document.body.classList.remove('arrossegant');
    if (!E.sessio) return;
    const files = [...e.dataTransfer.files];
    if (files.length) { destiFitxers(e)(files); return; }
    const u = (e.dataTransfer.getData('text/uri-list') || e.dataTransfer.getData('text/plain') || '')
      .split('\n').map((x) => x.trim()).find((x) => /^https?:/.test(x));
    if (u) afegeixEnllac(u);
  });

  // ---------- Relator i conclusions ----------
  const formaRelator = () => { const s = E.sessio.seccions.find((x) => x.id === E.seccioActual); return s ? `${s.id} ${esConclusions(s)} ${s.nom}` : ''; };
  function portaPreguntes() {
    E.sessio.preguntesFinals = recollidesDelsBlocs();
    E.sessio.passades = recollidesDelsBlocs();         // a la vista del relator, ja surten triades
    programaDesa();
    refresca();
  }
  function pintaRelator() {
    const box = $('#relator');
    if (E.sessio) E.formaRelator = formaRelator();
    box.replaceChildren();
    if (!E.sessio) return;
    const s = E.sessio.seccions.find((x) => x.id === E.seccioActual);
    if (esConclusions(s)) {
      box.append(h('h2', null, 'Preguntes per als experts'));
      box.append(h('p', null, "Una per línia. Surten a la pantalla de conclusions mentre les acordeu amb el públic."));
      const ta = h('textarea', { rows: 7 });
      ta._llegeix = () => (E.sessio.preguntesFinals || []).join('\n');
      ta.value = ta._llegeix();
      ta.addEventListener('input', () => { E.sessio.preguntesFinals = ta.value.split('\n'); programaDesa(); refresca(); });
      box.append(ta);
      box.append(h('button', {
        type: 'button', class: 'boto',
        onclick: () => { portaPreguntes(); posaCamps(box); },
      }, 'Porta-hi el que s\'ha recollit als blocs'));
      box.append(h('button', { type: 'button', class: 'boto', onclick: () => DOCUMENTS.obre() }, 'Fes els documents finals'));
      return;
    }
    if (s && esBloc(s)) {
      box.append(h('h2', null, `Recollit: ${s.nom}`));
      box.append(h('p', null, 'Les preguntes, inquietuds o propostes que en surten, una per línia. Van al registre i a les conclusions.'));
      const ta = h('textarea', { rows: 4 });
      ta._llegeix = () => s.recollida || '';
      ta.value = ta._llegeix();
      ta.addEventListener('input', () => { s.recollida = ta.value; programaDesa(); });
      box.append(ta);
      return;
    }
    box.append(h('p', null, "Quan surti la pregunta d'un bloc, aquí podràs apuntar el que recull el relator."));
  }

  function registre() {
    const s = E.sessio;
    const L = [`${s.activitat ? s.activitat + '. ' : ''}${s.titol}`, [s.etiqueta, dataLlarga(s.data)].filter(Boolean).join(', '), ''];
    L.push('REGISTRE DE LA CONVERSA', '');
    for (const sec of s.seccions.filter(esBloc)) {
      const p = sec.fitxes.find(esPregunta);
      L.push(sec.nom + (sec.persona ? ` (${sec.persona})` : ''));
      L.push(`Pregunta inicial: ${p ? textPregunta(p) : ''}`);
      L.push('Recollit:', ...recollidesDe(sec).map((t) => `- ${t}`), ...sec.fitxes.filter((f) => f.pissarra).map((f) => `Pissarra: media/${f.media}`), '');
    }
    L.push('PREGUNTES PER ALS EXPERTS', '');
    preguntesPerMostrar().forEach((q, i) => L.push(`${i + 1}. ${q}`));
    if (s.aclariment) L.push('', s.aclariment);
    return '﻿' + L.join('\r\n') + '\r\n';
  }

  // ---------- Desar ----------
  function programaDesa() {
    if (E.compartit) E.compartit.haCanviat();
    else $('#desat').textContent = 'Desant…';
    desaAviat();
  }
  function desaAviat() {
    clearTimeout(E.desaPendent);
    E.desaPendent = setTimeout(desa, 600);
  }
  async function desa() {
    clearTimeout(E.desaPendent);
    E.desaPendent = null;
    try {
      await E.magatzem.desaSessio(E.sessio);
      await E.magatzem.escriu('registre.txt', registre());
      if (E.compartit) return;
      const d = new Date();
      $('#desat').textContent = E.magatzem.tipus === 'url' ? 'Només lectura: no es desa' : `Desat a les ${d.getHours()}:${dosXifres(d.getMinutes())}`;
    } catch (e) {
      $('#desat').textContent = 'Sense desar';
      avis(`No s'ha pogut desar: ${e.message}`, true);
    }
  }
  addEventListener('beforeunload', (e) => {
    if (E.desaPendent) desa();
    // Queda desat en aquest dispositiu, però els altres encara no ho tenen.
    if (E.desaPendent || (E.compartit && E.compartit.dins() && !E.compartit.tot())) { e.preventDefault(); e.returnValue = ''; }
  });

  // ---------- Sessió compartida ----------
  // Tothom qui té oberta la mateixa sessió a la web hi treballa alhora (compartit.js). Els canvis dels altres
  // arriben al mateix objecte E.sessio; aquí només s'ha de tornar a pintar el que toqui.
  const NOM = `${CONFIG.id}-nom`;
  const elMeuNom = () => (localStorage.getItem(NOM) || '').trim() || 'Algú';
  function comparteix(m) {
    E.gent = [];
    E.xarxa = {};
    E.compartit = new Compartit({
      ...m.envia, sessio: m.info.id, nom: elMeuNom(), clau: CLAU, local: E.sessio, acord: m.acord,
      enAcord() { m.acord = E.compartit.acord; desaAviat(); },
      enCanvi: arribenCanvis,
      enEstat(e) { E.xarxa.estat = e; pintaXarxa(); if (e === 'fora') { miraBloqueig(); programaSons(); } pintaPorta(); },
      enGent({ gent, porten, obert, pantalles, sona }) {
        const [portava, laPortava] = [portoJo(), laPortaUnAltre()];
        Object.assign(E, { gent, porten, obert, sona });
        if (pantalles.length > E.pantalles.length) { avis("S'ha connectat una pantalla."); $('#d-pantalla').close(); }
        E.pantalles = pantalles;
        // Que encara no hi surti jo no vol dir que la tingui un altre: potser el que acabo d'enviar és de camí.
        if (portava && laPortaUnAltre()) avis('Ara la pantalla la porta algú altre.');
        else if (laPortava && portoJo()) avis('Ara també pots portar la pantalla.');
        pintaGent();
        pintaPorta();
        pintaActualitza();
        programaSons();
      },
      enHola(m, haviaPendent) {
        Object.assign(E, { porten: m.porten, obert: m.obert });
        // Si mentre no hi havia connexió s'ha portat una pantalla des d'aquí, mana el que s'hi veu ara.
        const mana = (E.fetSol && (E.projecta || portoJo() || !m.moment)) || haviaPendent;
        E.fetSol = false;
        PROJECTE.repassa();
        if (mana) { comparteixPart('pantalla', true); comparteixPart('temps', true); } else adoptaTot(m);
        pintaPorta();
      },
      enMoment: adoptaPart,
      enNegat(m) { Object.assign(E, { porten: m.porten, obert: m.obert }); adoptaTot(m); pintaPorta(); },
      enOrdre(m) {
        if (m.t === 'origens') PROJECTE.repMarques(m);
        else if (m.t === 'video' && m.de !== E.compartit.client) for (const w of finestresDirecte()) envia(w, { t: 'video', ...m.ordre });
        else if (m.t === 'video-estat') { E.videoRemot = Date.now(); E.videoEstat = m.estat; pintaVideo(); } else if (m.t === 'demana' && m.clau !== CLAU && portoJo()) {
          avisBotons(`${m.nom} demana la pantalla.`, [['Que la porti també', () => torn('afegeix', m.clau)], ['Passa-la', () => torn('passa', m.clau)], ['Ara no']], 30000);
        }
      },
      enMedia: arribenFitxers,
      enPujada(nom) { E.xarxa.puja = nom; pintaXarxa(); },
      enError(text) { avis(`Un canvi no s'ha pogut compartir: ${text}.`, true); },
      noms: fitxersSessio,
      fitxer: (nom) => m.fitxerLocal(nom),
    });
    diguesOnSoc();
    if (m.antiga) avis("En aquest dispositiu hi havia canvis d'una versió vella que no es van enviar mai. S'obre la d'ara; els altres continuen desats.", true);
  }
  addEventListener('online', () => { if (E.compartit) E.compartit.torna(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && E.compartit) E.compartit.torna(); });   // un mòbil que es desperta
  function pintaXarxa() {
    const { estat, puja, blocada } = E.xarxa;
    $('#desat').textContent = estat === 'fora' ? [blocada ? 'Connexió blocada pel navegador' : 'Sense connexió: es desa aquí', E.baixat].filter(Boolean).join('. ')
      : estat === 'connectant' ? 'Connectant…' : puja ? 'Pujant un fitxer…' : estat === 'enviant' ? 'Enviant…' : ['Compartit', E.baixat].filter(Boolean).join('. ');
    $('#desat').classList.toggle('fora', estat === 'fora');
  }
  // En un ordinador amb Tailscale, el servidor és a la seva xarxa pròpia, i Chrome demana permís per anar-hi.
  // Si es diu que no, no torna a preguntar i només es veuria «Sense connexió».
  async function miraBloqueig() {
    // El permís va canviar de nom: els Chrome nous fan servir el primer; els d'abans, el segon.
    const estats = await Promise.all(['local-network', 'local-network-access'].map((name) => navigator.permissions.query({ name }).then((p) => p.state, () => null)));
    const blocada = estats.includes('denied');
    if (blocada && !E.xarxa.blocada) avis("El navegador no deixa connectar amb els altres. Clica la icona que hi ha a l'esquerra de l'adreça, permet «Xarxa local» i torna a carregar la pàgina.", true);
    E.xarxa.blocada = blocada;
    pintaXarxa();
  }
  function arribenCanvis(ops) {
    if (E.seleccio && !troba(E.seleccio)) {           // l'han tret: passa a la que venia després
      const i = E.ordre.indexOf(E.seleccio);
      E.seleccio = [...E.ordre.slice(i + 1), ...E.ordre.slice(0, i).reverse()].find((id) => troba(id)) || (totes()[0] || { fitxa: {} }).fitxa.id || null;
      diguesOnSoc();
    }
    if (E.edicio && E.edicio !== DADES_SESSIO && !E.sessio.seccions.some((s) => s.id === E.edicio)) E.edicio = null;
    pintaBarra();
    pintaGuio();
    pintaNota();
    PROJECTE.pintaAvis();
    if (E.forma === formaEditor()) posaCamps($('#editor')); else pintaEditor();
    if (E.formaRelator === formaRelator()) posaCamps($('#relator')); else pintaRelator();
    pintaTemps();
    refresca();
    EDITOR.arriba(ops);
    pintaVistes();
    DOCUMENTS.pinta();
    for (const o of ops) if (o.t === 'posa' && o.node.pissarra) avis(`Foto de la pissarra: ${(troba(o.node.id) || { seccio: {} }).seccio.nom || ''}.`);
    if (ops.some((o) => o.k === 'lletres')) lletresSessio().then(LLENC.registraLletres);
    if (fitxersSessio().some((nom) => E.compartit && E.compartit.media.has(nom) && !E.media.has(nom))) arribenFitxers(fitxersSessio());
  }
  // Posa els valors nous als camps sense tornar-los a fer: no es perd ni el focus ni el cursor.
  function posaCamps(on) {
    for (const x of on.querySelectorAll('input, textarea, select')) {
      if (!x._llegeix) continue;
      const v = x._llegeix();
      if (x.type === 'checkbox' || x.type === 'radio') { x.checked = v; continue; }
      if (x.value === v) continue;
      const cursor = x === document.activeElement && x.selectionStart != null ? [x.selectionStart, x.selectionEnd] : null;
      x.value = v;
      if (cursor) x.setSelectionRange(...cursor);
    }
  }
  // Baixa els fitxers dels altres tan bon punt hi són: per veure'ls i per tenir-los si després cau la xarxa.
  async function arribenFitxers(noms) {
    const m = E.magatzem;
    const faltaven = new Set(fitxersSessio());
    let algun = false;
    for (const nom of noms) {
      if (!faltaven.has(nom) || E.media.has(nom) || (await m.existeixMedia(nom))) continue;
      try { E.media.set(nom, await m.baixaCompartida(nom)); algun = true; } catch (e) { /* es tornarà a provar */ }
      if (E.magatzem !== m) return;
    }
    if (algun) { refresca(); lletresSessio().then(LLENC.registraLletres); EDITOR.arriba([]); DOCUMENTS.pinta(); }
  }
  // Qui hi ha, i quina fitxa té oberta cadascú.
  function diguesOnSoc() {
    if (E.compartit) E.compartit.avisaOnSoc({ nom: elMeuNom(), fitxa: E.seleccio, edita: EDITOR.obert() || $('#editor').contains(document.activeElement), projecta: !!E.projecta });
  }
  $('#editor').addEventListener('focusin', diguesOnSoc);
  $('#editor').addEventListener('focusout', () => setTimeout(diguesOnSoc));
  function pintaGent() {
    const g = $('#gent');
    const altres = (E.gent || []).filter((p) => !p.jo);
    g.hidden = !E.compartit;
    if (g.hidden) return;
    const jo = (E.gent || []).find((p) => p.jo);
    // Les etiquetes del guió s'han de tornar a posar si s'ha refet la fitxa on eren.
    const ensenya = JSON.stringify([E.gent, elMeuNom(), document.querySelectorAll('.g-gent').length, E.ordre]);
    if (g._ensenya === ensenya) return;
    g.replaceChildren(
      ...altres.slice(0, 4).map((p) => h('span', { class: `persona c${p.color}`, title: `${p.nom} també hi és` }, p.nom)),
      ...(altres.length > 4 ? [h('span', { class: 'persona', title: altres.slice(4).map((p) => p.nom).join(', ') }, `i ${altres.length - 4} més`)] : []),
      h('button', { type: 'button', class: `persona jo c${jo ? jo.color : 0}`, title: 'Canvia el teu nom', onclick: canviaNom }, `${elMeuNom()} (tu)`),
    );
    for (const x of document.querySelectorAll('.g-gent')) x.remove();
    for (const p of altres) {
      const b = p.fitxa && document.querySelector(`.g-fitxa[data-id="${CSS.escape(p.fitxa)}"]`);
      if (b) b.append(h('span', { class: `g-gent persona c${p.color}${p.edita ? '' : ' mira'}`, title: p.edita ? `${p.nom} l'està editant` : `${p.nom} la té oberta` }, p.nom));
    }
    g._ensenya = JSON.stringify([E.gent, elMeuNom(), document.querySelectorAll('.g-gent').length, E.ordre]);
  }
  function canviaNom() {
    const nom = (prompt('Com vols que et vegin els altres?', localStorage.getItem(NOM) || '') || '').trim().slice(0, 40);
    if (!nom) return;
    localStorage.setItem(NOM, nom);
    diguesOnSoc();
  }

  // ---------- Qui porta la pantalla ----------
  // En una sessió compartida, el que es projecta i el temps són de tots, i els mou qui porta la pantalla: una
  // persona, unes quantes o tothom. Si no la porta ningú que hi sigui, se la queda qui hi envia alguna cosa.
  // Sense connexió, cadascú porta la d'aquí.
  // CLAU és d'aquesta pestanya: en recarregar (F5), la pantalla continua sent de qui la portava.
  const CLAU = (() => {
    const k = `${CONFIG.id}-clau`;
    if (!sessionStorage.getItem(k)) sessionStorage.setItem(k, [...crypto.getRandomValues(new Uint8Array(9))].map((b) => b.toString(16).padStart(2, '0')).join(''));
    return sessionStorage.getItem(k);
  })();
  const compartint = () => !!E.compartit && E.compartit.dins();
  const portoJo = () => !compartint() || E.obert || E.porten.some((p) => p.clau === CLAU);
  const quiHiEs = () => E.porten.filter((p) => p.hiEs && p.clau !== CLAU).map((p) => p.nom);
  const laPortaUnAltre = () => !portoJo() && quiHiEs().length > 0;
  const enumera = (noms) => (noms.length > 1 ? `${noms.slice(0, -1).join(', ')} i ${noms[noms.length - 1]}` : noms[0] || '');
  // Abans de tocar res de la pantalla: cert si es pot. Si és lliure, passa a ser d'aquí.
  function agafaPantalla() {
    if (laPortaUnAltre()) {
      avisBotons(`La pantalla la ${quiHiEs().length > 1 ? 'porten' : 'porta'} ${enumera(quiHiEs())}.`, [['Demana-la', demanaPantalla]], 7000);
      return false;
    }
    if (E.compartit && !compartint()) E.fetSol = true;
    if (!portoJo()) { E.porten = [{ clau: CLAU, nom: elMeuNom(), hiEs: true }]; pintaPorta(); }
    return true;
  }
  const torn = (accio, a) => E.compartit.demana('torn', { accio, a }).catch(() => avis('No hi ha connexió.', true));
  function demanaPantalla() {
    torn('demana');
    const quan = E.demanada = Date.now();
    pintaPorta();
    // Si no contesta ningú (s'ha adormit l'ordinador, per exemple), es pot agafar igualment.
    setTimeout(() => { if (E.demanada === quan && laPortaUnAltre()) { E.demanadaFa = true; pintaPorta(); } }, 10000);
  }
  // Envia la pantalla o el temps d'aquesta taula als altres.
  function comparteixPart(part, forca = false) {
    if (!compartint() || !(portoJo() || forca) || (part === 'pantalla' && !E.vista)) return;
    const { directe, abansNegre, seccioActual, blocTemps, envio, vista, temps } = E;
    E.compartit.posaPart(part, part === 'temps' ? { ...temps, finsA: temps.finsA + E.compartit.canal.desfas } : { directe, abansNegre, seccioActual, blocTemps, envio, vista }, { forca });
  }
  // L'ha mogut algú altre: aquesta taula, i la finestra de la pantalla si la té oberta, ho segueixen.
  function adoptaTot({ moment }) {
    if (!moment) return;
    if (moment.pantalla) adoptaPart({ part: 'pantalla', valor: moment.pantalla });
    if (moment.temps) adoptaPart({ part: 'temps', valor: moment.temps });
  }
  function adoptaPart({ part, valor, nom }) {
    if (part === 'temps') {
      E.temps = { ...valor, finsA: valor.finsA - E.compartit.canal.desfas };
      if (valor.enMarxa && restant() <= 0) Object.assign(E.temps, { enMarxa: false, acabat: true, restant: 0 });   // ja fa estona
      $('#t-visible').checked = valor.visible;
      enviaTemps();
      programaSons();
      pintaTemps();
      guardaMoment();
      return;
    }
    const nova = valor.envio !== E.envio;
    const bloc = E.seccioActual;
    Object.assign(E, valor);
    if (nova) E.videoEstat = null;
    dibuixaDirecte({ transicio: nova ? undefined : false, reproduir: nova && valor.vista.ctx.reproduir });
    if (nova && nom && portoJo()) segueixEnviada(nom);
    guardaMoment();
    pintaBarra();
    marcaGuio();
    pintaVideo();
    if (bloc !== E.seccioActual) pintaRelator();
    pintaVistes();
  }
  // Amb unes quantes persones al comandament, si algú envia la que aquí estava preparada es prepara la següent:
  // si no, el proper Enter d'aquesta taula la tornaria a enviar.
  function segueixEnviada(nom) {
    const i = E.ordre.indexOf(E.directe.id);
    avis(`${nom} ha canviat la pantalla.`);
    if (i < 0 || E.seleccio !== E.directe.id || !E.ordre[i + 1] || EDITOR.obert() || $('#editor').contains(document.activeElement)) return;
    selecciona(E.ordre[i + 1]);
    E.avancat = true;
  }
  function pintaPorta() {
    const box = $('#porta');
    box.hidden = !compartint();
    for (const b of ['#b-envia', '#r-envia']) $(b).classList.toggle('sense', laPortaUnAltre());
    if (!laPortaUnAltre()) { E.demanada = null; E.demanadaFa = false; }
    pintaVistes();
    if (box.hidden) return;
    const altres = new Map(E.gent.filter((p) => p.clau !== CLAU).map((p) => [p.clau, p.nom]));
    const ensenya = JSON.stringify([E.porten, E.obert, [...altres], E.pantalles, E.demanada, E.demanadaFa]);
    if (box._ensenya === ensenya) return;
    box._ensenya = ensenya;
    const boto = (text, onclick) => h('button', { type: 'button', class: 'boto petit', onclick }, text);
    const amb = quiHiEs();
    const falten = [...altres].filter(([clau]) => !E.porten.some((p) => p.clau === clau));
    const comparteixLa = () => {
      const s = h('select', { 'aria-label': 'Que la porti també', onchange: () => (s.value === 'tothom' ? torn('tothom') : torn('afegeix', s.value)) }, [
        h('option', { value: '' }, 'Que la porti també…'), ...falten.map(([v, nom]) => h('option', { value: v }, nom)), h('option', { value: 'tothom' }, 'Tothom')]);
      return s;
    };
    let qui = [];
    if (laPortaUnAltre()) {
      qui = [`La pantalla la ${amb.length > 1 ? 'porten' : 'porta'} ${enumera(amb)}.`,
        E.demanadaFa ? boto('Agafa-la igualment', () => torn('agafa')) : E.demanada ? h('span', { class: 'porta-espera' }, 'Demanada…') : boto('Demana-la', demanaPantalla)];
    } else if (E.obert) qui = ['La pantalla la porta tothom.', boto('Només jo', () => torn('nomes'))];
    else if (!altres.size) qui = [];
    else if (portoJo() && !amb.length) qui = ['La pantalla la portes tu.', comparteixLa(), boto('Deixa-la', () => torn('deixa'))];
    else if (portoJo()) qui = [`La pantalla la porteu ${enumera(['tu', ...amb])}.`, comparteixLa(), boto('Només jo', () => torn('nomes')), boto('Deixa-la', () => torn('deixa'))];
    else qui = ['La pantalla no la porta ningú: serà de qui hi enviï primer.'];
    box.replaceChildren(
      ...(qui.length ? [h('p', null, qui)] : []),
      ...E.pantalles.map((p) => h('p', null, [`Pantalla en un altre ordinador${p.activada ? '' : ', encara sense so: cal fer-hi un clic'}.`, boto('Desconnecta-la', () => E.compartit.demana('treu', { id: p.id }))])),
      h('p', null, boto("Projecta des d'un altre ordinador", demanaCodi)),
    );
  }
  async function demanaCodi() {
    // Una pantalla acabada de connectar ha d'ensenyar alguna cosa: si no la porta ningú, qui la connecta.
    if (!laPortaUnAltre() && agafaPantalla()) { comparteixPart('pantalla'); comparteixPart('temps'); }
    const r = await E.compartit.demana('codi').catch(() => null);
    if (!r || !r.codi) { avis("No s'ha pogut demanar el codi. Mira la connexió.", true); return; }
    const adreca = new URL(location.hostname === 'localhost' ? 'pantalla.html' : 'pantalla', location.href.split(/[?#]/)[0]).href;
    $('#dp-adreca').textContent = adreca.replace(/^https?:\/\//, '');
    $('#dp-codi').textContent = `${r.codi.slice(0, 3)} ${r.codi.slice(3)}`;
    $('#dp-copia').onclick = () => navigator.clipboard.writeText(`${adreca}#${r.codi}`).then(() => avis('Enllaç copiat. Val un sol cop.'), () => avis("No s'ha pogut copiar.", true));
    $('#d-pantalla').showModal();
  }
  $('#dp-tanca').addEventListener('click', () => $('#d-pantalla').close());

  // ---------- Barra, avisos, menú ----------
  // La fitxa que es veu ha canviat (a l'editor, o des d'un altre ordinador) i el públic encara veu la d'abans.
  function pintaActualitza() {
    const r = troba(E.directe.id);
    $('#b-actualitza').hidden = !portoJo() || !r || esCinema(r.fitxa) || !E.directe.versio || esIgualQueLaVersio(r.fitxa);
  }
  function pintaBarra() {
    const { sorpresa } = estil();
    $('#t-sorpresa-fila').hidden = !sorpresa;
    $('#t-sorpresa-nom').textContent = sorpresa ? sorpresa.nom : '';
    $('#b-edita-directe').hidden = !E.directe.id;
    $('#activitat').textContent = E.sessio.activitat || ACTIVITAT.nom;
    $('#titol-sessio').textContent = E.sessio.titol;
    $('#b-repos').classList.toggle('actiu', E.directe.especial === 'repos');
    $('#b-negre').classList.toggle('actiu', E.directe.especial === 'negre');
    document.title = `${E.sessio.titol} · ${CONFIG.nom}`;
  }
  function pintaTot() {
    pintaBarra();
    marcaGuio();
    pintaEditor();
    pintaNota();
    pintaVideo();
    pintaVistes();
  }
  // Un avís amb botons. Qualsevol botó el tanca.
  function avisBotons(text, botons, ms) {
    if (E.avisBotons) E.avisBotons.remove();
    const d = E.avisBotons = h('div', { class: 'avis-c avis-desfer' }, [h('span', null, text),
      ...botons.map(([nom, fes]) => h('button', { type: 'button', class: 'boto', onclick: () => { d.remove(); if (fes) fes(); } }, nom))]);
    $('#avisos').append(d);
    setTimeout(() => d.remove(), ms);
  }
  function avis(text, error) {
    const d = h('div', { class: 'avis-c' + (error ? ' error' : '') }, text);
    $('#avisos').append(d);
    setTimeout(() => d.remove(), error ? 7000 : 3500);
  }
  function pintaPantalla() {
    const ok = !!(E.pantalla && !E.pantalla.closed);
    const b = $('#b-pantalla');
    b.classList.toggle('connectada', ok);
    b.textContent = ok ? 'Pantalla oberta' : 'Obre la pantalla';
    if (ok !== E.projecta) { E.projecta = ok; diguesOnSoc(); }
  }
  function obrePantalla() {
    if (E.pantalla && !E.pantalla.closed) { E.pantalla.focus(); return; }
    const w = window.open('', `${CONFIG.id}-pantalla`, 'popup,width=960,height=540');
    if (!w) {
      avis('El navegador ha bloquejat la finestra nova. Permet les finestres emergents per a aquesta pàgina i torna-ho a provar.', true);
      return;
    }
    E.pantalla = w;
    E.esperaHola = true;
    envia(w, { t: 'ping' });   // si ja hi era (la taula s'ha recarregat), contestarà "hola"
    setTimeout(() => {
      if (E.esperaHola) { try { w.location.href = new URL('pantalla.html', location.href).href; } catch (e) { /* res */ } }
    }, 400);
  }
  const tancaMenu = () => { $('#menu').hidden = true; $('#b-menu').setAttribute('aria-expanded', 'false'); };
  $('#b-menu').addEventListener('click', (e) => {
    e.stopPropagation();
    const obert = $('#menu').hidden;
    $('#menu').hidden = !obert;
    $('#b-menu').setAttribute('aria-expanded', String(obert));
  });
  document.addEventListener('click', (e) => { if (!e.target.closest('.menu-sessio')) tancaMenu(); });
  $('#titol-sessio').addEventListener('click', () => { editaSeccio(DADES_SESSIO); $('#editor input').focus(); });
  $('#m-canvia').addEventListener('click', async () => {
    if (E.desaPendent) await desa();
    if (E.compartit) E.compartit.tanca();
    location.href = location.pathname;
  });

  // ---------- Botons i tecles ----------
  $('#b-pantalla').addEventListener('click', obrePantalla);
  $('#b-repos').addEventListener('click', () => especial('repos'));
  $('#b-negre').addEventListener('click', () => especial('negre'));
  $('#b-envia').addEventListener('click', enviaPreparat);
  $('#b-actualitza').addEventListener('click', () => { if (troba(E.directe.id)) enviaFitxa(E.directe.id); });
  $('#b-edita-directe').addEventListener('click', () => { if (E.directe.id) selecciona(E.directe.id); });
  // Després de triar amb el ratolí, el focus torna a la taula: si no, Enter i les fletxes anirien al
  // desplegable i no al guió. Amb el teclat, el focus es queda on és.
  let ambRatoli = false;
  addEventListener('pointerdown', () => { ambRatoli = true; }, true);
  addEventListener('keydown', () => { ambRatoli = false; }, true);
  document.addEventListener('change', (e) => {
    if (ambRatoli && e.target.matches('select, input[type=checkbox], input[type=range]')) e.target.blur();
  });
  // Pregunta a l'instant: Enter la prepara, Ctrl+Enter l'envia directament.
  function rapida(envia_) {
    const ta = $('#r-text');
    const text = ta.value.trim();
    if (!text || !E.sessio) { ta.focus(); return; }
    const d = seccioDesti();
    afegeix(d.seccio, { tipus: 'pregunta', text, detall: '' }, d.despres, false);
    ta.value = '';
    ta.blur();
    if (envia_) enviaPreparat();
  }
  $('#rapida').addEventListener('submit', (e) => { e.preventDefault(); rapida(false); });
  $('#r-envia').addEventListener('click', () => rapida(true));
  $('#r-text').addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
    e.preventDefault();
    e.stopPropagation();
    rapida(e.ctrlKey || e.metaKey);
  });
  $('#t-marxa').addEventListener('click', marxaTemps);
  $('#t-reinicia').addEventListener('click', reiniciaTemps);
  $('#t-menys').addEventListener('click', () => ajustaTemps(-60));
  $('#t-mes').addEventListener('click', () => ajustaTemps(60));
  $('#t-visible').addEventListener('change', (e) => {
    if (!agafaPantalla()) { e.target.checked = E.temps.visible; return; }
    E.temps.visible = e.target.checked;
    enviaTemps();
    comparteixPart('temps');
    guardaMoment();
  });
  $('#t-digits').addEventListener('click', editaTemps);
  $('#t-edita').addEventListener('blur', () => acabaEditarTemps(true));
  $('#t-edita').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') acabaEditarTemps(true);
    else if (e.key === 'Escape') acabaEditarTemps(false);
    else return;
    e.stopPropagation();
    e.preventDefault();
  });
  // Preferències del temporitzador: es recorden en aquest ordinador. Si el temps corre, valen de seguida.
  const canviaPref = (clau, valor) => {
    PREF[clau] = valor;
    desaPref();
    if (E.temps.enMarxa && clau !== 'auto' && clau !== 'volum') canviTemps();
  };
  $('#t-alarma').append(...SONS.ALARMES.map(([v, nom]) => h('option', { value: v }, nom)));
  $('#t-tictac').checked = PREF.tictac;
  $('#t-alarma').value = PREF.alarma;
  $('#t-volum').value = PREF.volum;
  $('#t-auto').value = PREF.auto;
  $('#t-sorpresa').checked = PREF.sorpresa;
  $('#t-cada').value = PREF.cada;
  SONS.volum(PREF.volum / 100);
  $('#t-tictac').addEventListener('change', (e) => canviaPref('tictac', e.target.checked));
  $('#t-alarma').addEventListener('change', (e) => canviaPref('alarma', e.target.value));
  $('#t-auto').addEventListener('change', (e) => canviaPref('auto', e.target.value));
  $('#t-sorpresa').addEventListener('change', (e) => canviaPref('sorpresa', e.target.checked));
  $('#t-cada').addEventListener('change', (e) => {
    e.target.value = Math.max(1, Math.round(Number(e.target.value)) || 20);
    canviaPref('cada', Number(e.target.value));
  });
  $('#t-volum').addEventListener('input', (e) => { SONS.volum(e.target.value / 100); canviaPref('volum', Number(e.target.value)); });
  // Provar un so mentre el temps corre trauria el que hi ha programat: després es torna a programar.
  const prova = (so) => {
    if (E.temps.enMarxa) { avis('Atura el temporitzador per provar els sons.', true); return false; }
    SONS.toca(so);
    return true;
  };
  $('#t-escolta').addEventListener('click', () => prova(PREF.alarma));
  $('#t-prova').addEventListener('click', () => { if (prova(estil().sorpresa.so)) envia(ifPrep.contentWindow, { t: 'sorpresa' }); });
  $('#v-play').addEventListener('click', videoPlayPausa);
  $('#v-enrere').addEventListener('click', () => ordreVideo('salta', { segons: -10 }));
  $('#v-inici').addEventListener('click', () => ordreVideo('inici'));
  $('#v-so').addEventListener('click', () => ordreVideo('so'));

  document.addEventListener('keydown', (e) => {
    if (!E.sessio || !$('#inici').hidden) return;
    if (document.querySelector('dialog[open]') || vistaOberta() || DOCUMENTS.obert()) return;
    if (EDITOR.obert()) { EDITOR.tecla(e); return; }
    const ctrl = (e.ctrlKey || e.metaKey) && !e.altKey;
    if (editant(e.target)) {
      if (e.key === 'Escape') e.target.blur();
      // Ctrl+Enter mentre s'escriu una fitxa: a la pantalla sense haver de sortir del camp.
      else if (ctrl && e.key === 'Enter' && e.target.closest('#editor') && !E.edicio) { e.preventDefault(); e.target.blur(); enviaPreparat(); }
      return;
    }
    if (ctrl && e.key.toLowerCase() === 'z') { e.preventDefault(); desfes(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === 'p') { e.preventDefault(); $('#r-text').focus(); return; }
    if (k === 'f') { e.preventDefault(); CERCA.obre(); return; }
    if (k === 'j' && PROJECTE.actiu()) { e.preventDefault(); PROJECTE.obre(); return; }
    const accions = {
      delete: () => { if (E.seleccio && !E.edicio) elimina(E.seleccio); },
      enter: enviaPreparat, arrowdown: () => mouSeleccio(1), arrowup: () => mouSeleccio(-1),
      r: () => especial('repos'), b: () => especial('negre'), n: () => especial('negre'),
      t: marxaTemps, ' ': videoPlayPausa,
      c: () => { const cb = $('#t-visible'); cb.checked = !cb.checked; cb.dispatchEvent(new Event('change')); },
    };
    if (accions[k]) { e.preventDefault(); accions[k](); }
  });

  // ---------- Missatges de les pantalles ----------
  addEventListener('message', async (e) => {
    if (!delMateixLloc(e)) return;
    const m = e.data || {};
    const w = e.source;
    if (m.t === 'hola') {
      if (!m.mini) { E.pantalla = w; E.esperaHola = false; pintaPantalla(); }
      if (!E.sessio) return;
      enviaTemps(w);
      if (w === ifPrep.contentWindow) mostraPreparat();
      else if (E.vista) envia(w, await ambFitxers(E.vista));
    } else if (m.t === 'video-estat') {
      const projector = !!(E.pantalla && !E.pantalla.closed);
      const remota = Date.now() - (E.videoRemot || 0) < 3000;         // mana el que es veu a la pantalla de debò
      if (!m.mini || (!projector && !remota && w === ifDir.contentWindow)) { E.videoEstat = m; pintaVideo(); }
    } else if (m.t === 'elements') {
      const ok = esperen.get(m.id);
      if (ok) { esperen.delete(m.id); ok(m); }
    } else if (m.t === 'avis') {
      avis(m.text, true);
    } else if (m.t === 'activat') {
      avis('La pantalla ja pot fer sonar els vídeos.');
    }
  });

  // ---------- Monitors a escala i rellotges ----------
  const escala = () => {
    for (const mon of document.querySelectorAll('.monitor')) {
      mon.querySelector('iframe').style.transform = `scale(${mon.clientWidth / 1920})`;
    }
  };
  const ro = new ResizeObserver(escala);
  document.querySelectorAll('.monitor').forEach((m) => ro.observe(m));
  const pintaHora = () => { const d = new Date(); $('#hora').textContent = `${d.getHours()}:${dosXifres(d.getMinutes())}`; };
  pintaHora();
  setInterval(pintaHora, 5000);
  setInterval(() => {
    if (!E.sessio) return;
    vigilaTemps();
    pintaTemps();
    if (EDITOR.obert()) EDITOR.pintaTemps();
  }, 250);
  setInterval(pintaPantalla, 1000);

  // ---------- Obrir una sessió ----------
  // paper: 'relator' o 'moderador', per entrar directament a la seva vista.
  async function obre(m, paper) {
    try {
      let s = await m.llegeixSessio();
      if (!s) { s = ACTIVITAT.plantilla(); await m.desaSessio(s); }
      CANVIS.normalitza(s);
      if (E.compartit) { E.compartit.tanca(); E.compartit = null; }
      PROJECTE.surt();
      E.magatzem = m;
      E.sessio = s;
      E.media.clear();
      E.nous.clear();
      nodesGuio.clear();
      CERCA.oblida();
      E.directe = { especial: 'repos' };
      E.edicio = null;
      E.seccioActual = null;
      const primera = totes()[0];
      E.seleccio = primera ? primera.fitxa.id : null;
      E.desfer = [];
      recuperaMoment();
      lletresSessio().then(LLENC.registraLletres);
      $('#inici').hidden = true;
      pintaBarra();
      pintaGuio();
      pintaEditor();
      pintaNota();
      pintaRelator();
      pintaTemps();
      pintaVideo();
      mostraPreparat();
      mostraDirecte({});
      enviaTemps();
      $('#desat').textContent = { url: 'Només lectura', navegador: 'Es desa en aquest navegador', web: 'Es desa en aquest dispositiu' }[m.tipus] || `Carpeta: ${m.nom}`;
      for (const quina of Object.keys(VISTES)) $(`#m-enllac-${quina}`).hidden = m.tipus !== 'web';
      if (Object.hasOwn(VISTES, paper || '')) obreVista(paper);
      else { posaAdreca(); $('#papers').hidden = !matchMedia('(max-width: 700px)').matches; }
      if (m.envia) comparteix(m);
      if (WEB.pont && m.tipus === 'web' && WEB.pont.sessio === m.info.id) PROJECTE.entra(WEB.pont);
      if (m.precarrega) {
        m.precarrega(fitxersSessio(), (n, total, errors) => {
          E.baixat = n < total ? `Baixant per anar sense internet (${n}/${total})`
            : errors ? `Sense internet hi faltarien ${errors} fitxers` : 'Llest per anar sense internet';
          if (E.compartit) pintaXarxa(); else $('#desat').textContent = E.baixat;
        });
      }
    } catch (e) {
      $('#inici').hidden = false;
      $('#inici-avis').textContent = `No s'ha pogut obrir la sessió: ${e.message}`;
      if (m.tipus === 'web') avis(`No s'ha pogut obrir la sessió: ${e.message}.`, true);
    }
  }

  $('#b-obre').addEventListener('click', async () => {
    try {
      const d = await window.showDirectoryPicker({ id: CONFIG.id, mode: 'readwrite' });
      BD.put(`${CONFIG.id}-control`, 'carpeta', d).catch(() => {});
      obre(new MagatzemCarpeta(d));
    } catch (e) {
      if (e.name !== 'AbortError') $('#inici-avis').textContent = `No s'ha pogut obrir la carpeta: ${e.message}`;
    }
  });
  $('#b-navegador').addEventListener('click', () => obre(new MagatzemNavegador()));

  // ---------- Versió web: codi d'accés i sessions xifrades ----------
  const PONT = `${CONFIG.id}-pont`;
  let clausWeb = null;
  async function iniciaWeb() {
    // #<sessió>/<vista>~<testimoni>: ve d'un projecte del Weft. El testimoni no es queda a l'adreça.
    const [adreca, pont] = location.hash.slice(1).split('~');
    if (pont) { sessionStorage.setItem(PONT, pont); history.replaceState(null, '', `#${adreca}`); }
    try {
      const r = await fetch('claus.json', { cache: 'no-cache' });
      if (!r.ok) return false;
      clausWeb = await r.json();
    } catch (e) {
      return false;
    }
    document.querySelectorAll('.nomes-local').forEach((x) => { x.hidden = true; });
    $('#web').hidden = false;
    const desada = await BD.get(`${CONFIG.id}-control`, 'clau-web').catch(() => null);
    if (desada && (await llistaSessions(desada))) return true;
    $('#web-codi').hidden = false;
    $('#web-input').focus();
    return true;
  }
  // Les sessions: les publicades (index.bin, que també serveixen sense connexió) i, si hi ha servidor, les seves,
  // que són les bones. Sense connexió, les últimes que se'n van veure des d'aquest dispositiu.
  // «pont»: si s'hi ha entrat des d'un projecte del Weft (projecte.js).
  const WEB = { pont: null, clau: null, envia: null, publicades: [], servidor: [], dins: false };
  const BD_CONTROL = `${CONFIG.id}-control`;
  async function llistaSessions(clau) {
    try {
      const r = await fetch('d/index.bin', { cache: 'no-cache' });
      const index = JSON.parse(await XIFRAT.text(clau, await r.arrayBuffer()));
      Object.assign(WEB, { clau, envia: index.envia, publicades: index.sessions });
    } catch (e) {
      return false;   // clau d'un codi antic, o sense connexió ni còpia
    }
    $('#web-codi').hidden = true;
    $('#web-llista').hidden = false;
    $('#web-qui').hidden = !WEB.envia;
    $('#web-nom').value = localStorage.getItem(NOM) || '';
    WEB.servidor = (await BD.get(BD_CONTROL, 'sessions').catch(() => null)) || [];
    pintaSessions();
    const [volguda, paper] = decodeURIComponent(location.hash.slice(1)).split('/');
    Object.assign(WEB, { volguda, paper });
    const pont = sessionStorage.getItem(PONT);
    if (pont && WEB.envia) {
      WEB.pont = await PROJECTE.qui(WEB.envia.url, pont).catch(() => null);
      if (WEB.pont && WEB.pont.usuari && !localStorage.getItem(NOM)) { localStorage.setItem(NOM, WEB.pont.usuari); $('#web-nom').value = WEB.pont.usuari; }
      if (!WEB.pont) avis('No es pot arribar al projecte: la sessió s\'obre sense els seus fitxers.', true);
    }
    let oberta = false;
    // Si encara no se sap qui és, s'espera que escrigui el nom i triï: la llista pot arribar quan el té a mitges.
    const saQuiEs = !!localStorage.getItem(NOM) || !WEB.envia;
    const enllac = () => { const s = volguda && !oberta && !E.sessio && saQuiEs && sessionsWeb().find((x) => x.id === volguda); if (s) { oberta = true; obreWeb(s, paper); } };
    enllac();
    if (WEB.envia) { await demanaSessions(); enllac(); }
    // Les sessions dels projectes no surten a la llista de l'equip: s'hi entra amb l'enllaç.
    if (volguda && !oberta && saQuiEs && WEB.dins) {
      const s = await demanaServidor(`s/${encodeURIComponent(volguda)}/sessio`).catch(() => null);
      if (s && !E.sessio) obreWeb({ id: volguda, titol: s.sessio.titol, etiqueta: s.sessio.etiqueta, data: s.sessio.data, estil: s.sessio.estil }, paper);
    }
    return true;
  }
  async function demanaServidor(cami, cos) {
    const r = await fetch(`${WEB.envia.url}/${cami}`, {
      headers: { 'x-testimoni': WEB.envia.testimoni, ...(cos ? { 'content-type': 'application/json' } : {}) },
      signal: AbortSignal.timeout(15000), ...(cos ? { method: 'POST', body: JSON.stringify(cos) } : {}),
    });
    const m = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(m.error || `HTTP ${r.status}`);
    return m;
  }
  async function demanaSessions() {
    try {
      WEB.servidor = (await demanaServidor('sessions')).sessions;
      WEB.dins = true;
      BD.put(BD_CONTROL, 'sessions', WEB.servidor).catch(() => {});
    } catch (e) { WEB.dins = false; }
    pintaSessions();
  }
  function sessionsWeb() {
    const totes_ = new Map(WEB.publicades.map((s) => [s.id, s]));
    for (const s of WEB.servidor) totes_.set(s.id, { ...totes_.get(s.id), ...s });
    // Per data, i les que encara no en tenen, al final, per número («Sessió 2» abans de «Sessió 10»).
    const nom = (s) => `${s.etiqueta || ''} ${s.titol || ''}`;
    return [...totes_.values()].sort((a, b) => (a.data || '9').localeCompare(b.data || '9') || nom(a).localeCompare(nom(b), 'ca', { numeric: true }));
  }
  const obreWeb = (s, paper) => obre(new MagatzemXifrat(WEB.clau, s, WEB.envia), paper);
  function pintaSessions() {
    const nomDe = (s) => [s.etiqueta, s.titol].filter(Boolean).join('. ') || s.id;
    const fila = (s) => h('li', null, [
      h('button', { type: 'button', class: 'web-obre', onclick: () => obreWeb(s, s.id === WEB.volguda ? WEB.paper : undefined) }, [mostraEstil(s.estil), h('span', { class: 'web-titol' }, nomDe(s)), h('span', { class: 'web-data' }, s.data ? dataLlarga(s.data) : 'Sense data')]),
      WEB.dins && h('span', { class: 'web-accions' }, [
        !s.arxivada && h('button', { type: 'button', class: 'boto petit', 'aria-label': `Duplica ${nomDe(s)}`, onclick: () => obreNova(s.id) }, 'Duplica'),
        h('button', { type: 'button', class: 'boto petit', 'aria-label': `${s.arxivada ? 'Recupera' : 'Arxiva'} ${nomDe(s)}`, onclick: () => arxiva(s, !s.arxivada) }, s.arxivada ? 'Recupera' : 'Arxiva'),
      ]),
    ]);
    const sessions = sessionsWeb();
    const vives = sessions.filter((s) => !s.arxivada);
    const velles = sessions.filter((s) => s.arxivada);
    $('#web-sessions').replaceChildren(...vives.map(fila), ...(vives.length ? [] : [h('li', { class: 'web-buida' }, "Encara no n'hi ha cap. Comença'n una.")]));
    $('#web-arxiu').hidden = !velles.length;
    $('#web-arxiu summary').textContent = `Arxivades (${velles.length})`;
    $('#web-arxivades').replaceChildren(...velles.map(fila));
    $('#web-nova').disabled = !WEB.dins;
    $('#web-nova').hidden = !WEB.envia;
    $('#web-fora').hidden = !WEB.envia || WEB.dins;
  }
  async function arxiva(s, arxivada) {
    try {
      await demanaServidor(`sessions/${s.id}`, { arxivada });
      if (arxivada) avisBotons(`Arxivada: ${s.titol}.`, [['Desfés', () => arxiva(s, false)]], 7000);
    } catch (e) { avis(`No s'ha pogut fer: ${e.message}.`, true); }
    demanaSessions();
  }
  // Sessió nova. «de»: la que es duplica.
  function obreNova(de = '') {
    const sessions = sessionsWeb();
    const f = $('#nova');
    f.hidden = false;
    $('#web-llista').hidden = true;
    $('#nova-de').replaceChildren(h('option', { value: '' }, "L'estructura de sempre, buida"), ...sessions.map((s) => h('option', { value: s.id }, `Una còpia de: ${[s.etiqueta, s.titol].filter(Boolean).join('. ')}`)));
    $('#nova-de').value = de;
    let triat = '';
    const seu = () => triat || ESTIL.idDe((sessions.find((s) => s.id === $('#nova-de').value) || {}).estil);
    const pintaEstils = () => $('#nova-estil').replaceChildren(triaEstil('nova-estil', seu, (id) => { triat = id; }));
    $('#nova-de').onchange = pintaEstils;              // una còpia comença amb l'estil de l'original
    pintaEstils();
    $('#nova-titol').value = '';
    $('#nova-data').value = '';
    // L'etiqueta següent: «Sessió 1» i «Sessió 2» proposen «Sessió 3».
    const nums = sessions.map((s) => /^(.*?)(\d+)\s*$/.exec(s.etiqueta || '')).filter(Boolean);
    const ultim = nums.sort((a, b) => b[2] - a[2])[0];
    $('#nova-etiqueta').value = ultim ? `${ultim[1]}${Number(ultim[2]) + 1}` : ACTIVITAT.plantilla().etiqueta || '';
    $('#nova-error').textContent = '';
    $('#nova-titol').focus();
  }
  function tancaNova() { $('#nova').hidden = true; $('#web-llista').hidden = false; }
  $('#web-nova').addEventListener('click', () => obreNova());
  $('#nova-cancela').addEventListener('click', tancaNova);
  $('#nova').addEventListener('submit', async (e) => {
    e.preventDefault();
    const [titol, etiqueta, data, de] = ['titol', 'etiqueta', 'data', 'de'].map((k) => $(`#nova-${k}`).value.trim());
    const b = $('#nova-crea');
    const estilNou = $('#nova-estil input:checked').value;
    b.disabled = true;
    $('#nova-error').textContent = '';
    try {
      const { id } = await demanaServidor('sessions', { titol, etiqueta, data, estil: estilNou, per: elMeuNom(), ...(de ? { de } : { sessio: ACTIVITAT.plantilla() }) });
      tancaNova();
      await obreWeb({ id, titol, etiqueta, data, estil: estilNou });
      demanaSessions();
    } catch (err) { $('#nova-error').textContent = `No s'ha pogut crear: ${err.message}.`; }
    b.disabled = false;
  });

  $('#web-codi').addEventListener('submit', async (e) => {
    e.preventDefault();
    $('#web-error').textContent = 'Comprovant el codi…';
    const clau = await XIFRAT.obre(clausWeb, $('#web-input').value);
    if (!clau) { $('#web-error').textContent = 'Aquest codi no és correcte.'; return; }
    $('#web-error').textContent = '';
    $('#web-input').value = '';
    if ($('#web-recorda').checked) await BD.put(`${CONFIG.id}-control`, 'clau-web', clau).catch(() => {});
    if (!(await llistaSessions(clau))) $('#web-error').textContent = "No s'han pogut baixar les sessions. Mira la connexió.";
  });
  $('#web-nom').addEventListener('input', (e) => localStorage.setItem(NOM, e.target.value.trim()));
  $('#web-surt').addEventListener('click', async () => {
    await BD.put(`${CONFIG.id}-control`, 'clau-web', null).catch(() => {});
    location.reload();
  });

  $('#inici-titol').textContent = ACTIVITAT.nom;
  // Clar o fosc, al menú i a la pantalla d'inici
  function pintaAparenca() {
    for (const on of document.querySelectorAll('.tria-aparenca')) {
      on.replaceChildren(...APARENCA.MODES.map(([mode, nom]) => h('button', { type: 'button', 'aria-pressed': String(APARENCA.actual() === mode), onclick: () => { APARENCA.tria(mode); pintaAparenca(); } }, nom)));
    }
  }
  pintaAparenca();

  (async () => {
    const p = new URLSearchParams(location.search);
    if (p.get('sessio')) { obre(new MagatzemURL(p.get('sessio'))); return; }
    if (/^https?:$/.test(location.protocol)) {
      if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
      if (await iniciaWeb()) return;
    }
    if (!('showDirectoryPicker' in window)) {
      $('#b-obre').hidden = true;
      $('#inici-avis').textContent = 'Aquest navegador no pot obrir carpetes. Fes servir Chrome o Edge, o treballa sense carpeta.';
    }
    try {
      const d = await BD.get(`${CONFIG.id}-control`, 'carpeta');
      if (!d) return;
      const b = $('#b-repren');
      b.hidden = false;
      b.textContent = `Reprèn «${d.name}»`;
      b.addEventListener('click', async () => {
        try {
          if ((await d.requestPermission({ mode: 'readwrite' })) !== 'granted') throw new Error('sense permís');
          obre(new MagatzemCarpeta(d));
        } catch (err) {
          $('#inici-avis').textContent = 'No he pogut tornar a obrir la carpeta. Obre-la de nou.';
        }
      });
    } catch (e) { /* sense IndexedDB */ }
  })();
})();
