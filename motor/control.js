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
  };

  // ---------- Dades ----------
  function totes() {
    const r = [];
    E.sessio.seccions.forEach((s, iS) => s.fitxes.forEach((f, iF) => r.push({ fitxa: f, seccio: s, iS, iF })));
    return r;
  }
  function troba(id) { return id && E.sessio ? totes().find((x) => x.fitxa.id === id) || null : null; }
  const teFig = (f) => { const o = f.abans || f; return o.tipus === 'imatge' || (o.tipus === 'video' && o.bucle) || teCamp(f, 'fig'); };
  function figNum(id) {
    let n = 0;
    for (const { fitxa } of totes()) if (teFig(fitxa)) { n++; if (fitxa.id === id) return n; }
    return null;
  }
  const teCamp = (f, camp) => (f.elements || []).some((e) => e.camp === camp);
  const copia = (v) => JSON.parse(JSON.stringify(v));
  // El tipus d'una fitxa o, si s'ha passat a lliure, el que tenia: una pregunta continua sent-ho.
  const origen = (f) => (f.abans ? f.abans.tipus : f.tipus);
  const esPregunta = (f) => /^pregunta/.test(origen(f));
  function textPregunta(f) {
    const de = (rol) => (f.elements ? (f.elements.find((e) => e.rol === rol) || {}).text : f[rol]);
    return [de('text'), de('detall')].filter(Boolean).join(' ');
  }
  const esBloc = (s) => s.recollida !== undefined;
  const esConclusions = (s) => s && s.fitxes.some((f) => origen(f) === 'recollides' || teCamp(f, 'preguntes'));
  const recollidesDelsBlocs = () => E.sessio.seccions.filter(esBloc).map((s) => (s.recollida || '').trim()).filter(Boolean);
  function preguntesPerMostrar() {
    const finals = (E.sessio.preguntesFinals || []).map((x) => x.trim()).filter(Boolean);
    return finals.length ? finals : recollidesDelsBlocs();
  }
  function normalitza(s) {
    s.seccions = s.seccions || [];
    s.preguntesFinals = s.preguntesFinals || [];
    for (const sec of s.seccions) {
      sec.id = sec.id || nouId();
      sec.fitxes = sec.fitxes || [];
      for (const f of sec.fitxes) f.id = f.id || nouId();
    }
  }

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
      sessio: { titol: s.titol, activitat: s.activitat, etiqueta: s.etiqueta, dataLlarga: dataLlarga(s.data) },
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
        avis(`No trobo el fitxer media/${nom}.`, true);
        return null;
      }
    }
    return { clau: `${nom}:${f.size}:${f.lastModified || 0}`, blob: f };
  }

  const lletresSessio = () => Promise.all((E.sessio.lletres || []).map(async (l) => ({ nom: l.nom, media: await mediaPer(l.media) })));

  // «versio», si hi és, és la còpia del que es va enviar: d'una fitxa lliure, el públic en veu aquella
  // fins que es torna a enviar, encara que mentrestant s'estigui retocant a l'editor.
  async function missatge(ref, opcions = {}) {
    const ctx = ctxDe(ref, opcions.reproduir);
    const r = ref && ref.id ? troba(ref.id) : null;
    let fitxa;
    if (r) {
      fitxa = copia(ref.versio || r.fitxa);
      ctx.media = await mediaPer(fitxa.media);
      ctx.mitjans = {};
      for (const nom of LLENC.mitjansDe(fitxa)) ctx.mitjans[nom] = await mediaPer(nom);
      ctx.lletres = await lletresSessio();
    } else {
      fitxa = { tipus: ref && ref.especial === 'negre' ? 'negre' : 'portada' };
    }
    return { t: 'mostra', fitxa, ctx, transicio: opcions.transicio };
  }

  async function mostraPreparat() {
    if (!E.sessio) return;
    envia(ifPrep.contentWindow, await missatge(E.seleccio ? { id: E.seleccio } : null));
  }
  async function mostraDirecte(opcions = {}) {
    if (!E.sessio) return;
    // Si s'ha tret del guió la fitxa que hi ha en pantalla, el públic la continua veient fins que
    // s'enviï una altra cosa (si no, li sortiria la portada de cop).
    if (E.directe.id && !troba(E.directe.id)) return;
    const m = await missatge(E.directe, opcions);
    for (const w of finestresDirecte()) envia(w, m);
  }
  // Després d'editar: torna a dibuixar el preparat i, si és el mateix, el que hi ha en pantalla
  // (menys els vídeos llargs, que tornarien a començar).
  function refresca() {
    clearTimeout(E.tRefresca);
    E.tRefresca = setTimeout(() => {
      mostraPreparat();
      const r = troba(E.directe.id);
      if (!(r && r.fitxa.tipus === 'video' && !r.fitxa.bucle)) mostraDirecte({ transicio: false });
    }, 150);
  }

  // ---------- Enviar a la pantalla ----------
  const directeDe = (f) => ({ id: f.id, ...(f.tipus === 'lliure' ? { versio: copia(f) } : {}) });
  async function enviaFitxa(id) {
    const r = troba(id);
    const mateixa = r.fitxa.tipus === 'lliure' && E.directe.id === id;
    E.directe = directeDe(r.fitxa);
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
  }
  // Envia la preparada i en prepara la següent.
  async function enviaPreparat() {
    if (!troba(E.seleccio)) return;
    const enviada = E.seleccio;
    await enviaFitxa(enviada);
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
    if (!E.sessio) return;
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
      t.sorpresa = PREF.sorpresa && !!TEMA.sorpresa && Math.random() < 1 / Math.max(1, PREF.cada);
      SONS.programa({ finsA: t.finsA, tictac: PREF.tictac, alarma: t.sorpresa ? TEMA.sorpresa.so : PREF.alarma });
    } else {
      t.sorpresa = false;
      SONS.atura();
    }
    enviaTemps();
    pintaTemps();
    guardaMoment();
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
    const t = E.temps;
    if (!t.actiu) { posaTemps(segonsDe(blocActual()), true); return; }
    if (t.enMarxa) posaRestant(Math.max(0, restant()), false);
    else posaRestant(t.restant > 0 ? t.restant : t.durada, true);   // si s'havia acabat, torna a començar
    canviTemps();
  }
  function ajustaTemps(segons) {
    const t = E.temps;
    if (!t.actiu) { posaTemps(Math.max(60, segonsDe(blocActual()) + segons), false); return; }
    // Sumar un minut quan ja s'havia acabat vol dir «us en dono un més»: es torna a posar en marxa.
    posaRestant(Math.max(0, restant() + segons), t.enMarxa || (t.acabat && segons > 0));
    canviTemps();
  }
  function reiniciaTemps() {
    if (E.temps.actiu) posaTemps(E.temps.durada, false);
  }
  function vigilaTemps() {
    const t = E.temps;
    if (!t.enMarxa || restant() > 0) return;
    if (!SONS.haSonat(t.finsA)) SONS.toca(t.sorpresa ? TEMA.sorpresa.so : PREF.alarma);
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
        h('button', { type: 'button', class: 'boto petit', 'aria-label': `${m} minuts`, onclick: () => posaTemps(m * 60) }, `${m}`)));
      if (b) p.append(h('button', { type: 'button', class: 'boto petit', onclick: () => posaTemps(segonsDe(blocActual())) }, delBloc));
    }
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
    const t = E.temps;
    const aMig = t.actiu && !t.acabat && (t.enMarxa || t.restant < t.durada);
    if (aMig) { posaRestant(seg, t.enMarxa); canviTemps(); } else posaTemps(seg, false);
  }

  // ---------- Vídeo en pantalla ----------
  function ordreVideo(accio, extra = {}) {
    const m = { t: 'video', accio, ...extra };
    for (const w of finestresDirecte()) envia(w, m);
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
    const n = figNum(f.id);
    return n ? `fig. ${n}` : NOMS[f.tipus] || f.tipus;
  }
  const textsDe = (f) => (f.elements || []).filter((e) => e.mena === 'text' && !e.camp);
  function resum(f) {
    switch (f.tipus) {
      case 'portada': return E.sessio.titol;
      case 'pregunta': case 'pregunta-temps': case 'text': return f.text;
      case 'imatge': case 'video': return f.peu || f.media;
      case 'llista': return f.titol;
      case 'recollides': return f.titol || TEMA.textos.recollides;
      case 'temporitzador': return 'Temporitzador a tota pantalla';
      case 'lliure': return textsDe(f).sort((a, b) => b.mida - a.mida).map((e) => e.text)[0] || 'Fitxa lliure';
      default: return '';
    }
  }
  function pintaGuio() {
    const g = $('#guio');
    const scroll = g.scrollTop;
    g.replaceChildren();
    for (const s of E.sessio.seccions) {
      const sec = h('section', { class: 'g-seccio', 'data-id': s.id });
      sec.append(h('button', { type: 'button', class: 'g-cap', 'data-id': s.id, title: 'Edita el bloc', onclick: () => editaSeccio(s.id) }, [
        h('span', { class: 'g-nom' }, s.nom || 'Sense nom'),
        s.durada ? h('span', { class: 'g-durada' }, `${s.durada} min`) : null,
        s.persona ? h('span', { class: 'g-persona' }, s.persona) : null,
      ]));
      for (const f of s.fitxes) {
        const text = resum(f);
        sec.append(h('button', {
          type: 'button', class: 'g-fitxa', 'data-id': f.id, draggable: 'true',
          onclick: () => selecciona(f.id, false),
          ondblclick: () => { selecciona(f.id, false); enviaPreparat(); },
        }, [
          h('span', { class: 'g-tipus' }, etiqueta(f)),
          h('span', { class: 'g-text' + (text ? '' : ' buit') }, [
            text || 'Per omplir',
            E.nous.has(f.id) ? h('span', { class: 'g-nou' }, 'nou') : null,
          ]),
        ]));
      }
      const tria = h('select', {
        class: 'mini-boto', 'aria-label': `Afegeix una fitxa a ${s.nom}`,
        onchange: (e) => {
          const nova = NOVES.find((x) => x[0] === e.target.value);
          const disseny = (TEMA.dissenys || []).find((x) => x.nom === e.target.value);
          e.target.value = '';
          if (nova) afegeix(s, { tipus: nova[0], ...copia(nova[2]) });
          else novaLliure(s, disseny);
        },
      }, [
        h('option', { value: '' }, '+ Afegeix…'),
        ...NOVES.map(([v, nom]) => h('option', { value: v }, nom)),
        h('optgroup', { label: 'Lliures (es munten a mà)' }, [h('option', { value: 'blanc' }, 'En blanc'), ...(TEMA.dissenys || []).map((d) => h('option', { value: d.nom }, d.nom))]),
      ]);
      sec.append(h('div', { class: 'g-afegeix' }, [
        tria,
        h('button', { type: 'button', class: 'mini-boto', onclick: () => triaFitxers(s) }, '+ Imatge o vídeo'),
      ]));
      g.append(sec);
    }
    g.append(h('button', { type: 'button', class: 'boto g-nou-bloc', onclick: nouBloc }, '+ Bloc'));
    g.scrollTop = scroll;
    marcaGuio();
  }
  function marcaGuio() {
    for (const b of document.querySelectorAll('.g-fitxa')) {
      b.classList.toggle('sel', b.dataset.id === E.seleccio && !E.edicio);
      b.classList.toggle('directe', b.dataset.id === E.directe.id);
    }
    for (const b of document.querySelectorAll('.g-cap')) b.classList.toggle('sel', b.dataset.id === E.edicio);
  }
  function selecciona(id, desplaca = true) {
    E.seleccio = id;
    E.avancat = false;
    E.edicio = null;
    guardaMoment();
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
    imatge: [['peu', 'Peu de la imatge (surt al costat de «fig.»)', 'text'], ['ajust', 'Com es veu', 'select', AJUSTOS]],
    video: [['peu', 'Peu (només surt si va en bucle)', 'text'], ['bucle', 'En bucle i sense so, com un GIF', 'check'], ['ajust', 'Com es veu si va en bucle', 'select', AJUSTOS], ['mut', 'Sense so', 'check']],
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
      s.value = obj[clau] == null ? (defecte != null ? defecte : opcions[0][0]) : obj[clau];
      return h('label', { class: 'camp' }, [h('span', null, etiq), s]);
    }
    if (tipus === 'check') {
      return h('label', { class: 'check' }, [
        h('input', { type: 'checkbox', checked: !!obj[clau], onchange: (e) => { obj[clau] = e.target.checked; onCanvi(); } }),
        etiq,
      ]);
    }
    let input;
    if (tipus === 'area' || tipus === 'linies') {
      input = h('textarea', { rows: tipus === 'linies' ? 7 : 3, value: tipus === 'linies' ? (obj[clau] || []).join('\n') : obj[clau] || '' });
    } else {
      input = h('input', { type: tipus === 'num' ? 'number' : tipus, min: tipus === 'num' ? 0 : null, value: obj[clau] == null ? '' : obj[clau] });
    }
    input.addEventListener('input', () => {
      obj[clau] = tipus === 'linies' ? input.value.split('\n') : tipus === 'num' ? Number(input.value) || 0 : input.value;
      onCanvi();
    });
    return h('label', { class: 'camp' }, [h('span', null, etiq), input]);
  }
  // El que es canvia al costat d'una fitxa lliure que s'està veient surt de seguida, però només allò: el
  // que s'hagi mogut a l'editor sense enviar, o una nota, no ha d'arribar al públic.
  function alDirecte(f, canvia) {
    if (E.directe.id !== f.id || !E.directe.versio) return;
    canvia(E.directe.versio);
    guardaMoment();
  }
  function canviFitxa(f) {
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
  function pintaEditor() {
    const ed = $('#editor');
    ed.replaceChildren();
    $('#b-envia').disabled = !E.seleccio;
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
      for (const e of textsDe(f)) ed.append(camp(e, 'text', { text: 'Text', detall: 'Segona frase', autor: 'Autor o font', peu: 'Peu', titol: 'Títol' }[e.rol] || 'Text', 'area', () => {
        alDirecte(f, (v) => { const x = (v.elements || []).find((y) => y.id === e.id); if (x) x.text = e.text; });
        canvi();
      }));
    }
    for (const [clau, etiq, tipus, opcions] of CAMPS[f.tipus] || []) {
      if (clau.startsWith('s:')) ed.append(camp(E.sessio, clau.slice(2), etiq, tipus, canviSessio));
      else ed.append(camp(f, clau, etiq, tipus, canvi, opcions));
    }
    if (AMB_FONS.includes(f.tipus) && TEMA.fons) {
      ed.append(camp(f, 'fons', 'Fons', 'select', canvi, TEMA.fons, (TEMA.fonsPerDefecte || {})[f.tipus] || TEMA.fons[0][0]));
    }
    const esFoto = teFig(f);
    if (esFoto || (AMB_FONS.includes(f.tipus) && f.tipus !== 'portada')) {
      ed.append(camp(f, 'senseTitol', "Amaga el nom del bloc de dalt a l'esquerra", 'check', canvi));
    }
    if (esFoto) ed.append(camp(f, 'sensePeu', 'Amaga el peu («fig.» i el text)', 'check', canvi));
    if (!teTemps(f)) {
      ed.append(camp(f, 'rellotge', 'Rellotge petit al racó', 'select', () => { alDirecte(f, (v) => { v.rellotge = f.rellotge; }); canvi(); }, RELLOTGE));
    }
    if (f.media) ed.append(h('p', { class: 'fitxer' }, /^https?:/.test(f.media) ? `Enllaç: ${f.media}` : `Fitxer: media/${f.media}`));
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
      ed.append(camp(s, 'recollida', 'Pregunta, inquietud o proposta recollida pel relator', 'area', () => { programaDesa(); if (E.seccioActual === s.id) pintaRelator(); refresca(); }));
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
  function substitueix(f, nova) {
    for (const k of Object.keys(f)) delete f[k];
    Object.assign(f, nova);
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
      if (E.directe.id === f.id) { E.directe.versio = copia(f); guardaMoment(); }
      const { id, nota, rellotge, ...abans } = copia(f);
      substitueix(f, { id, tipus: 'lliure', fons, elements: elements.map((e) => ({ id: nouId(), ...e })), nota, rellotge, abans });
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
    if (E.directe.id === id) { delete E.directe.versio; guardaMoment(); }
    substitueix(f, nova);
    apuntaPas('Torna a tenir el disseny automàtic', () => substitueix(f, vella));
  }
  EDITOR.munta($('#lliure'), {
    ctx: (f) => ctxDe({ id: f.id }),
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
    enPantalla: (f) => (E.directe.id !== f.id ? 'no' : JSON.stringify(E.directe.versio) === JSON.stringify(f) ? 'igual' : 'vella'),
    canvi() { programaDesa(); pintaGuio(); refresca(); },
    envia: (f) => { enviaFitxa(f.id); },
    tanca(f) { selecciona(f.id); },
    avis: (...a) => avis(...a),
  });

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
    g.addEventListener('dragover', (e) => {
      if (!id) return;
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
      if (!id) return;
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
    if (!oberta) { const desti = seccioDesti(); return (files) => afegeixFitxers(files, desti); }
    const punt = ev && EDITOR.punt(ev);
    const r = troba(oberta.id);
    return (files) => (EDITOR.fitxa() === oberta ? EDITOR.afegeixFitxers(files, punt) : afegeixFitxers(files, { seccio: r.seccio, despres: oberta.id }));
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
    if (await jaDesat(net, file)) return net;
    const nom = await nomLliure(net);
    try {
      await E.magatzem.desaMedia(nom, file);
    } catch (e) {
      avis(`No s'ha pogut desar ${nom}: ${e.message}`, true);
      return null;
    }
    E.media.set(nom, file);
    return nom;
  }
  async function afegeixFitxers(files, desti) {
    let darrera = desti.despres;
    for (const file of files) {
      const tipus = file.type.startsWith('image/') ? 'imatge' : file.type.startsWith('video/') ? 'video' : null;
      if (!tipus) { avis(`${file.name || 'Aquest fitxer'} no és una imatge ni un vídeo.`, true); continue; }
      const nom = await desaFitxer(file);
      if (!nom) continue;
      const dades = { tipus, media: nom, peu: '' };
      if (tipus === 'video' && (await duradaVideo(file)) < 20) dades.bucle = true;
      darrera = afegeix(desti.seccio, dades, darrera, false).id;
      avis(`Afegit a ${desti.seccio.nom}: ${nom}`);
    }
  }
  // A la web, l'ordinador de qui munta les sessions (eines/servidor.mjs) baixa el vídeo i el torna
  // en H.264: queda desat com qualsevol altre fitxer i funciona sense internet.
  async function baixaYoutube(url, ini, fi) {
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
      await posa([new File([b], `${titol}.mp4`, { type: 'video/mp4' })]);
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

  document.addEventListener('paste', (e) => {
    if (!E.sessio) return;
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
  function pintaRelator() {
    const box = $('#relator');
    box.replaceChildren();
    if (!E.sessio) return;
    const s = E.sessio.seccions.find((x) => x.id === E.seccioActual);
    if (esConclusions(s)) {
      box.append(h('h2', null, 'Preguntes per als experts'));
      box.append(h('p', null, "Una per línia. Surten a la pantalla de conclusions mentre les acordeu amb el públic."));
      const ta = h('textarea', { rows: 7, value: (E.sessio.preguntesFinals || []).join('\n') });
      ta.addEventListener('input', () => { E.sessio.preguntesFinals = ta.value.split('\n'); programaDesa(); refresca(); });
      box.append(ta);
      box.append(h('button', {
        type: 'button', class: 'boto',
        onclick: () => {
          const rec = recollidesDelsBlocs();
          E.sessio.preguntesFinals = rec;
          ta.value = rec.join('\n');
          programaDesa();
          refresca();
        },
      }, 'Porta-hi el que s\'ha recollit als blocs'));
      return;
    }
    if (s && esBloc(s)) {
      box.append(h('h2', null, `Recollit: ${s.nom}`));
      box.append(h('p', null, 'La pregunta, inquietud o proposta que formula el relator en tancar el bloc. Va al registre i a les conclusions.'));
      const ta = h('textarea', { rows: 3, value: s.recollida || '' });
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
      L.push(`Recollit: ${sec.recollida || ''}`, '');
    }
    L.push('PREGUNTES PER ALS EXPERTS', '');
    preguntesPerMostrar().forEach((q, i) => L.push(`${i + 1}. ${q}`));
    return '﻿' + L.join('\r\n') + '\r\n';
  }

  // ---------- Desar ----------
  function programaDesa() {
    $('#desat').textContent = 'Desant…';
    if (E.magatzem && E.magatzem.envia && !E.enviant) $('#b-envia-canvis').textContent = 'Envia els meus canvis';
    clearTimeout(E.desaPendent);
    E.desaPendent = setTimeout(desa, 600);
  }
  async function desa() {
    clearTimeout(E.desaPendent);
    E.desaPendent = null;
    try {
      await E.magatzem.desaSessio(E.sessio);
      await E.magatzem.escriu('registre.txt', registre());
      const d = new Date();
      $('#desat').textContent = E.magatzem.tipus === 'url' ? 'Només lectura: no es desa' : `Desat a les ${d.getHours()}:${dosXifres(d.getMinutes())}`;
    } catch (e) {
      $('#desat').textContent = 'Sense desar';
      avis(`No s'ha pogut desar: ${e.message}`, true);
    }
  }
  addEventListener('beforeunload', (e) => {
    if (E.desaPendent) { desa(); e.preventDefault(); e.returnValue = ''; }
  });

  // ---------- Barra, avisos, menú ----------
  function pintaBarra() {
    $('#b-edita-directe').hidden = !E.directe.id;
    $('#activitat').textContent = E.sessio.activitat || TEMA.nom;
    $('#titol-sessio').textContent = E.sessio.titol;
    $('#b-repos').classList.toggle('actiu', E.directe.especial === 'repos');
    $('#b-negre').classList.toggle('actiu', E.directe.especial === 'negre');
    document.title = `Taula: ${E.sessio.titol}`;
  }
  function pintaTot() {
    pintaBarra();
    marcaGuio();
    pintaEditor();
    pintaNota();
    pintaVideo();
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
  $('#m-registre').addEventListener('click', () => {
    const b = new Blob([registre()], { type: 'text/plain;charset=utf-8' });
    const a = h('a', { href: URL.createObjectURL(b), download: `registre-${netejaNom(E.sessio.titol)}.txt` });
    document.body.append(a);
    a.click();
    a.remove();
    tancaMenu();
  });
  // Versió web: envia la còpia d'aquest dispositiu (guió i fitxers afegits) a qui munta les sessions.
  async function enviaCanvis() {
    if (E.enviant) return;
    let nom = localStorage.getItem(`${CONFIG.id}-nom`) || '';
    nom = (prompt('Com et dius? (perquè sàpiguen de qui són aquests canvis)', nom) || '').trim();
    if (!nom) return;
    localStorage.setItem(`${CONFIG.id}-nom`, nom);
    let dispositiu = localStorage.getItem(`${CONFIG.id}-dispositiu`);
    if (!dispositiu) {
      dispositiu = [...crypto.getRandomValues(new Uint8Array(6))].map((b) => b.toString(16).padStart(2, '0')).join('');
      localStorage.setItem(`${CONFIG.id}-dispositiu`, dispositiu);
    }
    const b = $('#b-envia-canvis');
    E.enviant = true;
    b.disabled = true;
    try {
      if (E.desaPendent) await desa();
      await E.magatzem.enviaCanvis(nom, dispositiu, (fet, total) => {
        b.textContent = total > 1 ? `Enviant… ${fet}/${total}` : 'Enviant…';
      });
      const d = new Date();
      b.textContent = `Enviat a les ${d.getHours()}:${dosXifres(d.getMinutes())}`;
      avis('Canvis enviats. Si en fas més, torna a prémer el botó: arribarà la versió nova.');
    } catch (e) {
      b.textContent = 'Envia els meus canvis';
      avis(`No s'han pogut enviar: ${e.message}. Els canvis continuen desats en aquest dispositiu.`, true);
    } finally {
      E.enviant = false;
      b.disabled = false;
    }
  }
  $('#b-envia-canvis').addEventListener('click', enviaCanvis);

  $('#m-canvia').addEventListener('click', async () => {
    if (E.desaPendent) await desa();
    location.href = location.pathname;
  });

  // ---------- Botons i tecles ----------
  $('#b-pantalla').addEventListener('click', obrePantalla);
  $('#b-repos').addEventListener('click', () => especial('repos'));
  $('#b-negre').addEventListener('click', () => especial('negre'));
  $('#b-envia').addEventListener('click', enviaPreparat);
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
  $('#t-visible').addEventListener('change', (e) => { E.temps.visible = e.target.checked; enviaTemps(); guardaMoment(); });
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
  $('#t-sorpresa-fila').hidden = !TEMA.sorpresa;
  $('#t-sorpresa-nom').textContent = TEMA.sorpresa ? TEMA.sorpresa.nom : '';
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
  $('#t-prova').addEventListener('click', () => { if (prova(TEMA.sorpresa.so)) envia(ifPrep.contentWindow, { t: 'sorpresa' }); });
  $('#v-play').addEventListener('click', videoPlayPausa);
  $('#v-enrere').addEventListener('click', () => ordreVideo('salta', { segons: -10 }));
  $('#v-inici').addEventListener('click', () => ordreVideo('inici'));
  $('#v-so').addEventListener('click', () => ordreVideo('so'));

  document.addEventListener('keydown', (e) => {
    if (!E.sessio || !$('#inici').hidden) return;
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
      else envia(w, await missatge(E.directe, {}));
    } else if (m.t === 'video-estat') {
      const projector = !!(E.pantalla && !E.pantalla.closed);
      if (!m.mini || (!projector && w === ifDir.contentWindow)) { E.videoEstat = m; pintaVideo(); }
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
  async function obre(m) {
    try {
      let s = await m.llegeixSessio();
      if (!s) { s = TEMA.plantilla(); await m.desaSessio(s); }
      normalitza(s);
      E.magatzem = m;
      E.sessio = s;
      E.media.clear();
      E.nous.clear();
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
      $('#b-envia-canvis').hidden = !m.envia;
      if (m.precarrega) {
        m.precarrega((n, total, errors) => {
          if (n < total) $('#desat').textContent = `Baixant per anar sense internet (${n}/${total})`;
          else if (errors) $('#desat').textContent = `Sense internet hi faltarien ${errors} fitxers`;
          else $('#desat').textContent = 'Llest per anar sense internet';
        });
      }
    } catch (e) {
      $('#inici').hidden = false;
      $('#inici-avis').textContent = `No s'ha pogut obrir la sessió: ${e.message}`;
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
  let clausWeb = null;
  async function iniciaWeb() {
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
  async function llistaSessions(clau) {
    let index;
    try {
      const r = await fetch('d/index.bin', { cache: 'no-cache' });
      index = JSON.parse(await XIFRAT.text(clau, await r.arrayBuffer()));
    } catch (e) {
      return false;   // clau d'un codi antic, o sense connexió ni còpia
    }
    $('#web-codi').hidden = true;
    const ul = $('#web-sessions');
    ul.replaceChildren(...index.sessions.map((s) => h('li', null, h('button', {
      type: 'button', class: 'boto gran', onclick: () => obre(new MagatzemXifrat(clau, s, index.envia)),
    }, [h('span', null, [s.etiqueta ? `${s.etiqueta}. ` : '', s.titol]), s.data ? h('span', { class: 'web-data' }, dataLlarga(s.data)) : null]))));
    $('#web-llista').hidden = false;
    return true;
  }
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
  $('#web-surt').addEventListener('click', async () => {
    await BD.put(`${CONFIG.id}-control`, 'clau-web', null).catch(() => {});
    location.reload();
  });

  $('#inici-titol').textContent = TEMA.nom;
  if (TEMA.inici) { $('#inici-imatge').src = CONFIG.ruta + TEMA.inici; $('#inici-imatge').hidden = false; }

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
