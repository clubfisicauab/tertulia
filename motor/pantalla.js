// Pantalla: dibuixa el que li envia la taula de control. No guarda res: si es recarrega, demana
// l'estat a la taula. La mateixa pàgina fa de projector i, amb ?mini, de vista prèvia dins la taula.
'use strict';
(() => {
  const mini = new URLSearchParams(location.search).has('mini');
  document.documentElement.classList.toggle('mini', mini);

  let control = window.opener || (window.parent !== window ? window.parent : null);
  const escena = document.getElementById('escena');
  const rellotge = document.getElementById('rellotge');
  const avis = document.getElementById('avis');
  const { url } = COMU;
  let actual = null;            // { fitxa, ctx, capa, clau }
  let temps = null;             // estat del temporitzador que envia la taula
  let video = null;             // vídeo de la capa actual
  let activat = false;          // algú ha fet clic aquí: el navegador ja deixa sonar els vídeos

  // Només parlem amb pàgines del mateix lloc. Amb file:// l'origen és opac i no es pot dir quin és,
  // però cap web de fora pot obrir fitxers locals.
  const local = location.protocol === 'file:';
  const DESTI = local ? '*' : location.origin;
  const delMateixLloc = (e) => (local ? e.origin === 'null' || e.origin === 'file://' : e.origin === location.origin);
  // Sense cap taula que l'hagi obert, a la web, és la pantalla d'un altre ordinador (remot.js).
  let remot = null;
  const parla = (msg) => {
    if (remot) { remot.parla(msg); return; }
    try { control && control.postMessage(msg, DESTI); } catch (e) { /* taula tancada */ }
  };

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  // Cada peça d'un disseny automàtic diu quin element seria en una fitxa lliure: la mida i el lloc es
  // mesuren tal com es veuen (mira «descompon»), i així no cal repetir enlloc el que ja diu el CSS.
  function marca(node, element) { node._el = element; return node; }

  function decora(capa, tipus, idx) {
    const id = capa.dataset.estil;
    const variants = (ESTIL.de(id).decoracions || {})[tipus];
    if (!variants || !variants.length) return;
    for (const d of variants[(idx || 0) % variants.length]) {
      const i = el('img', 'retall');
      i.src = ESTIL.ruta(ESTIL.ref(id, d.img));
      i.alt = '';
      i.style.cssText = d.css;
      capa.append(marca(i, { mena: 'imatge', peca: ESTIL.ref(id, d.img) }));
    }
  }

  function franja(capa, ctx, fitxa) {
    if (fitxa.senseTitol) return;
    const f = el('header', 'franja');
    const farcit = capa.classList.contains('foto') ? { farcit: 'fons' } : {};
    if (ctx.seccio && ctx.seccio.nom) f.append(marca(el('span', 'franja-seccio', ctx.seccio.nom), { mena: 'text', camp: 'bloc', color: 'accent', auto: true, ...farcit }));
    f.append(marca(el('span', 'franja-titol', ctx.sessio.titol), { mena: 'text', camp: 'titol', auto: true, ...farcit }));
    capa.append(f);
  }

  // Les imatges petites (les de WhatsApp) també han d'omplir la làmina: amplada segons la proporció.
  function ajusta(media) {
    const fes = () => {
      const w = media.naturalWidth || media.videoWidth;
      const hh = media.naturalHeight || media.videoHeight;
      if (w && hh) media.style.width = `min(86vw, ${(72 * w) / hh}vh)`;
    };
    media.addEventListener(media.tagName === 'IMG' ? 'load' : 'loadedmetadata', fes);
  }

  // Imatges i vídeos en bucle. "sencera" (si no es diu res): tota la imatge, amb franges negres si
  // cal; "omple": tota la pantalla (retalla les vores); "lamina": petita, enganxada sobre el fons.
  function foto(f, ctx, capa, media) {
    marca(media, { mena: f.tipus, media: f.media });
    const ajust = f.ajust || 'sencera';
    if (ajust === 'lamina') {
      franja(capa, ctx, f);
      decora(capa, 'imatge', 0);
      const fig = el('figure', 'placa');
      ajusta(media);
      fig.append(media);
      if (!f.sensePeu) fig.append(peu(ctx.fig, f));
      capa.append(fig);
      return;
    }
    capa.classList.add('foto', ajust === 'sencera' ? 'foto-sencera' : 'foto-omple');
    media.classList.add('foto-media');
    capa.append(media);
    franja(capa, ctx, f);
    if ((ctx.fig || f.peu || f.font) && !f.sensePeu) {
      const p = peu(ctx.fig, f);
      p.classList.add('peu-sobre');
      for (const x of p.querySelectorAll('span')) x._el.farcit = 'fons';
      capa.append(p);
    }
  }

  // «fig. 3», el text i, més petit a sota, l'autor de la imatge.
  function peu(fig, { peu: text, font }) {
    const c = el('figcaption', 'peu');
    if (fig) c.append(marca(el('span', 'peu-fig', `fig. ${fig}`), { mena: 'text', lletra: 'peu', camp: 'fig', auto: true }));
    const d = el('div', 'peu-textos');
    if (text) d.append(marca(el('span', 'peu-text', text), { mena: 'text', lletra: 'peu', text, rol: 'peu', auto: true }));
    if (font) d.append(marca(el('span', 'peu-font', font), { mena: 'text', lletra: 'peu', text: font, rol: 'font', auto: true }));
    if (text || font) c.append(d);
    return c;
  }

  // Mida inicial de la pregunta segons la llargada; després s'encongeix si encara no hi cap.
  function midaPregunta(text) {
    const n = (text || '').trim().split(/\s+/).length;
    return n <= 8 ? 6.6 : n <= 14 ? 5.6 : n <= 20 ? 4.8 : n <= 28 ? 4.1 : 3.5;
  }
  // Es mesuren les peces i no scrollHeight: les lletres gruixudes surten una mica de la seva línia, i el que sobresurt
  // per dalt no hi compta.
  function encaixa(caixa, text, mida, minim) {
    let m = mida;
    const costat = (n, quin) => n.getBoundingClientRect()[quin];
    const noHiCap = () => costat(caixa.lastElementChild, 'bottom') - costat(caixa.firstElementChild, 'top') > costat(caixa, 'height') + 1;
    text.style.fontSize = m + 'vw';
    while (noHiCap() && m > minim) {
      m *= 0.94;
      text.style.fontSize = m + 'vw';
    }
  }

  function reprodueix(v) {
    v.play().catch((err) => {
      if (err.name !== 'NotAllowedError') return;
      v.muted = true;
      v.play().catch(() => {});
      parla({ t: 'avis', text: 'El vídeo sona sense so: fes un clic a la finestra de la pantalla i torna-li a donar al play.' });
    });
  }

  const construeix = {
    portada(f, ctx, capa) {
      decora(capa, 'portada', 0);
      const z = el('div', 'portada');
      z.append(marca(el('h1', 'portada-titol', ctx.sessio.titol), { mena: 'text', lletra: 'titol', camp: 'titol' }));
      if (ctx.sessio.activitat) z.append(marca(el('p', 'portada-activitat', ctx.sessio.activitat), { mena: 'text', camp: 'activitat' }));
      const linia = [ctx.sessio.etiqueta, ctx.sessio.dataLlarga].filter(Boolean).join(', ');
      if (linia) z.append(marca(el('p', 'portada-data', linia), { mena: 'text', camp: 'data' }));
      capa.append(z);
      const logos = el('div', 'logos');
      for (const l of ESTIL.de(capa.dataset.estil).logos || []) {
        const peca = ESTIL.ref(capa.dataset.estil, l);
        const i = el('img');
        i.src = ESTIL.ruta(peca);
        i.alt = '';
        logos.append(marca(i, { mena: 'imatge', peca }));
      }
      capa.append(logos);
    },

    negre() {},

    pregunta(f, ctx, capa) {
      franja(capa, ctx, f);
      decora(capa, 'pregunta', ctx.seccio && ctx.seccio.idxBloc);
      const z = el('div', 'pregunta-zona');
      // Una pregunta buida només es veu a la vista prèvia de la taula, mai al projector.
      const p = el('h1', 'pregunta' + (f.text ? '' : ' buida'), f.text || (mini ? 'Pregunta per escriure' : ''));
      z.append(marca(p, { mena: 'text', lletra: 'titol', text: f.text || '', rol: 'text' }));
      if (f.detall) z.append(marca(el('p', 'pregunta-detall', f.detall), { mena: 'text', text: f.detall, rol: 'detall' }));
      capa.append(z);
      capa._encaixa = () => encaixa(z, p, midaPregunta(f.text), 2.6);
    },

    imatge(f, ctx, capa) {
      const i = el('img');
      i.src = url(ctx.media);
      i.alt = f.peu || '';
      foto(f, ctx, capa, i);
    },

    video(f, ctx, capa) {
      const v = el('video');
      v.playsInline = true;
      v.src = url(ctx.media);
      if (f.bucle) {
        v.loop = true;
        v.muted = true;
        v.autoplay = true;
        foto(f, ctx, capa, v);
      } else {
        capa.classList.add('cinema');
        v.preload = 'auto';
        v.muted = mini || !!f.mut;
        capa.append(v);
        if (!mini && ctx.reproduir) reprodueix(v);
        else v.addEventListener('loadedmetadata', () => { v.currentTime = Math.min(1, v.duration / 10); }, { once: true });
      }
      capa._video = v;
    },

    llista(f, ctx, capa) {
      franja(capa, ctx, f);
      decora(capa, 'llista', 0);
      const z = el('div', 'llista-zona');
      if (f.titol) z.append(marca(el('h1', 'llista-titol', f.titol), { mena: 'text', lletra: 'titol', text: f.titol, rol: 'titol' }));
      const ol = el('ol', 'llista-items');
      const items = (f.items || []).filter((x) => x.trim());
      for (const it of items) ol.append(el('li', null, it));
      if (items.length > 4) ol.classList.add('dues-columnes');
      z.append(marca(ol, { mena: 'text', llista: 'numeros', columnes: items.length > 4 ? 2 : undefined, text: items.join('\n'), rol: 'items' }));
      capa.append(z);
    },

    text(f, ctx, capa) {
      franja(capa, ctx, f);
      decora(capa, 'text', 0);
      const z = el('blockquote', 'cita');
      const p = el('p', 'cita-text', f.text || '');
      z.append(marca(p, { mena: 'text', text: f.text || '', rol: 'text' }));
      if (f.autor) z.append(marca(el('p', 'cita-autor', f.autor), { mena: 'text', lletra: 'peu', text: f.autor, rol: 'autor' }));
      capa.append(z);
      capa._encaixa = () => encaixa(z, p, 4, 2.2);
    },

    recollides(f, ctx, capa) {
      franja(capa, ctx, f);
      decora(capa, 'recollides', 0);
      const z = el('div', 'recollides-zona');
      const titol = f.titol || ACTIVITAT.textos.recollides;
      z.append(marca(el('h1', 'recollides-titol', titol), { mena: 'text', lletra: 'titol', text: titol, rol: f.titol ? 'titol' : undefined }));
      const preguntes = ctx.preguntes || [];
      if (preguntes.length) {
        const ol = el('ol', 'recollides-items');
        for (const q of preguntes) ol.append(el('li', null, q));
        if (preguntes.length > 6) ol.classList.add('dues-columnes');
        ol.classList.toggle('dues-xifres', preguntes.length > 9);
        z.append(marca(ol, { mena: 'text', camp: 'preguntes', llista: 'numeros', columnes: preguntes.length > 6 ? 2 : undefined }));
        capa._encaixa = () => encaixa(z, ol, preguntes.length > 6 ? 2.1 : 2.5, 1.2);
      } else {
        z.append(marca(el('p', 'buit', 'Aquí apareixeran les preguntes que recollim de cada bloc.'), { mena: 'text', camp: 'preguntes', llista: 'numeros' }));
      }
      capa.append(z);
    },

    temporitzador(f, ctx, capa) {
      franja(capa, ctx, f);
      decora(capa, 'temporitzador', 0);
      capa.append(marca(el('div', 'temps-gran viu-digits'), { mena: 'text', camp: 'temps', pes: 800 }));
    },

    // La pregunta i, a sota, el temps que queda en gran amb un regle que es va buidant.
    'pregunta-temps'(f, ctx, capa) {
      franja(capa, ctx, f);
      decora(capa, 'pregunta-temps', ctx.seccio && ctx.seccio.idxBloc);
      const z = el('div', 'pt-zona');
      const p = el('h1', 'pt-pregunta', f.text || (mini ? 'Pregunta per escriure' : ''));
      z.append(marca(p, { mena: 'text', lletra: 'titol', text: f.text || '', rol: 'text' }));
      if (f.detall) z.append(marca(el('p', 'pt-detall', f.detall), { mena: 'text', text: f.detall, rol: 'detall' }));
      capa.append(z);
      const t = el('div', 'pt-temps');
      const regle = marca(el('div', 'pt-regle viu-regle'), { mena: 'forma', forma: 'regle', gruix: 0.3 });
      regle.append(el('div', 'viu-ple'));
      t.append(marca(el('div', 'pt-digits viu-digits'), { mena: 'text', camp: 'temps', pes: 800 }), regle);
      capa.append(t);
      capa._encaixa = () => encaixa(z, p, Math.min(4.6, midaPregunta(f.text) * 0.8), 2.4);
    },

    // Fitxa lliure: cada element on l'ha posat qui l'ha fet (mira llenc.js).
    lliure(f, ctx, capa) {
      const llenc = el('div', 'llenc');
      capa.append(llenc);
      LLENC.dibuixa(llenc, f.elements || [], { ctx, media: (nom) => url(ctx.mitjans[nom]), peca: ESTIL.ruta, buits: mini });
    },
  };

  function atura(capa) {
    for (const v of capa.querySelectorAll('video')) { v.pause(); v.removeAttribute('src'); v.load(); }
    capa.remove();
  }

  // Un fons que aquest estil no té (la sessió ha canviat d'estil) és com no haver-ne triat cap.
  function fonsDe(fitxa, id) {
    const { fons = [], fonsPerDefecte = {} } = ESTIL.de(id);
    const seu = fitxa.fons && (fitxa.fons[0] === '#' || fons.some(([v]) => v === fitxa.fons)) ? fitxa.fons : '';
    return seu || fonsPerDefecte[fitxa.tipus] || '';
  }
  function munta(fitxa, ctx) {
    const capa = el('section', `capa tipus-${fitxa.tipus}`);
    LLENC.registraLletres(ctx.lletres);
    ESTIL.posa(capa, ctx.sessio.estil);
    LLENC.posaFons(capa, fonsDe(fitxa, ctx.sessio.estil));
    (construeix[fitxa.tipus] || construeix.negre)(fitxa, ctx, capa);
    return capa;
  }

  // Passa una fitxa automàtica a elements solts: la munta sense que es vegi, mesura cada peça marcada i
  // torna els elements que la deixen igual.
  async function descompon({ fitxa, ctx }) {
    const capa = munta(fitxa, ctx);
    capa.style.visibility = 'hidden';
    document.body.append(capa);
    LLENC.pintaTemps(capa, { queda: 0, total: 60, corre: false });
    const llest = (m) => new Promise((ok) => {
      if (m.naturalWidth || m.videoWidth) { ok(); return; }
      for (const t of ['load', 'loadedmetadata', 'error']) m.addEventListener(t, ok, { once: true });
      setTimeout(ok, 3000);
    });
    await Promise.all([...capa.querySelectorAll('img, video')].map(llest));
    if (capa._encaixa) capa._encaixa();
    await document.fonts.ready;
    if (capa._encaixa) capa._encaixa();
    const u = (px) => Math.round((px / innerWidth) * 100 * 100) / 100;
    const hex = (rgb) => '#' + rgb.match(/\d+/g).slice(0, 3).map((v) => Number(v).toString(16).padStart(2, '0')).join('').toUpperCase();
    const esFoto = capa.classList.contains('foto');
    const pesTitol = Number(getComputedStyle(capa).getPropertyValue('--p-pes-titol')) || 400;
    const elements = [];
    for (const n of capa.querySelectorAll('*')) {
      if (!n._el || !n.getClientRects().length) continue;
      const { auto, ...e } = n._el;
      const cs = getComputedStyle(n);
      const c = n.getBoundingClientRect();
      let caixa = { x: c.left, y: c.top, w: c.width, h: c.height };
      if (e.mena === 'text') {
        const l = LLENC.lletra(e.lletra = e.lletra || 'text');
        const mida = parseFloat(cs.fontSize);
        e.mida = u(mida);
        if (Number(cs.fontWeight) !== (e.lletra === 'titol' ? pesTitol : l.pes) && !e.pes) e.pes = Number(cs.fontWeight);
        if (cs.textWrap === 'balance' && !l.equilibrat) e.equilibrat = true;
        if (esFoto) {      // el fons passa a ser negre: els colors del rètol es queden com es veuen
          e.color = hex(cs.color);
          if (e.farcit) e.farcit = getComputedStyle(capa).getPropertyValue('--p-fons').trim();
        }
        const inter = Math.round((parseFloat(cs.lineHeight) / mida) * 100) / 100;
        if (e.camp === 'temps') {
          const [a, b] = [n.firstElementChild, n.lastElementChild].map((x) => x.getBoundingClientRect());
          caixa = { x: a.left, y: (a.top + a.bottom - mida) / 2, w: b.right - a.left };
        } else if (inter && inter !== l.interlinia) e.interlinia = inter;
        delete caixa.h;
        if (auto || e.camp === 'temps') delete caixa.w;
        if (e.farcit) { caixa.x -= mida * 0.5; caixa.y -= mida * 0.28; }
      } else if (e.mena !== 'forma') {
        const [mw, mh] = [n.naturalWidth || n.videoWidth, n.naturalHeight || n.videoHeight];
        if (cs.objectFit === 'contain' && mw && mh) {   // només el tros on hi ha imatge
          const k = Math.min(c.width / mw, c.height / mh);
          caixa = { x: c.left + (c.width - mw * k) / 2, y: c.top + (c.height - mh * k) / 2, w: mw * k, h: mh * k };
        }
        const vora = parseFloat(cs.borderTopWidth);
        if (vora) Object.assign(e, { vora: 'vora', gruix: u(vora) });
      }
      for (const k of Object.keys(caixa)) caixa[k] = u(caixa[k]);
      elements.push({ ...e, ...caixa });
    }
    // El que l'estil hi afegeix amb CSS (la fletxa dels cartells)
    const mes = getComputedStyle(capa, '::after');
    if (/^".+"$/.test(mes.content)) {
      elements.push({
        mena: 'text', lletra: 'text', text: mes.content.slice(1, -1), mida: u(parseFloat(mes.fontSize)),
        pes: Number(mes.fontWeight), interlinia: 1, x: u(parseFloat(mes.left)), y: u(parseFloat(mes.top)),
      });
    }
    const fons = esFoto ? '#000000' : fonsDe(fitxa, ctx.sessio.estil);
    atura(capa);
    // Les imatges, sota dels textos, com a la fitxa automàtica.
    elements.sort((a, b) => (a.mena === 'text') - (b.mena === 'text'));
    return { elements, fons };
  }

  // Canvi de pantalla: la vella s'esvaeix i després apareix la nova. Mai es veuen les dues alhora.
  function mostra(msg) {
    const { fitxa, ctx } = msg;
    const clau = JSON.stringify([fitxa, { ...ctx, reproduir: 0 }], (k, v) => (k === 'blob' ? undefined : v));
    if (msg.transicio === false && actual && actual.clau === clau) return;   // ja es veu així
    if (msg.transicio !== false) treuSorpresa();   // enviar una altra cosa la treu; editar, no
    const capa = munta(fitxa, ctx);
    const velles = [...escena.children];
    const directe = mini || msg.transicio === false;
    if (!directe) capa.classList.add('entra');
    escena.append(capa);
    escena.style.background = getComputedStyle(capa).backgroundColor;
    if (capa._encaixa) {
      capa._encaixa();
      document.fonts.ready.then(capa._encaixa);
    }
    if (directe) {
      velles.forEach(atura);
    } else {
      velles.forEach((v) => v.classList.add('surt'));
      setTimeout(() => {
        velles.forEach(atura);
        if (!capa.classList.contains('surt')) capa.classList.remove('entra');
      }, 200);
    }
    ESTIL.posa(rellotge, ctx.sessio.estil);
    LLENC.posaFons(rellotge, fonsDe(fitxa, ctx.sessio.estil));
    video = capa._video || null;
    actual = { fitxa, ctx, capa, clau };
    pintaRellotge();
  }

  // Temporitzador
  function restant() {
    if (!temps) return 0;
    return temps.enMarxa ? (temps.finsA - Date.now()) / 1000 : temps.restant;
  }
  // La sorpresa del final del temps (la dibuixa l'estil). Surt un cop per a cada final; si ja fa uns
  // segons que s'ha acabat (la pantalla s'acaba d'obrir), ja no toca.
  let feta = null;
  let treuSorpresa = () => {};
  function mostraSorpresa() {
    treuSorpresa();
    const id = actual ? actual.capa.dataset.estil : '';
    const s = ESTIL.de(id).sorpresa;
    if (!s || !s.dibuixa) return;
    const caixa = el('div', 'sorpresa');
    ESTIL.posa(caixa, id);
    document.body.append(caixa);
    const para = s.dibuixa(caixa);
    const surt = setTimeout(() => caixa.classList.add('surt'), s.durada * 1000 - 600);
    const fi = setTimeout(() => treuSorpresa(), s.durada * 1000);
    treuSorpresa = () => { clearTimeout(surt); clearTimeout(fi); para(); caixa.remove(); treuSorpresa = () => {}; };
  }
  function miraSorpresa() {
    if (!temps || !temps.sorpresa || !(temps.acabat || temps.enMarxa)) return;
    const fa = Date.now() - temps.finsA;
    if (fa < 0 || fa > 5000 || feta === temps.finsA) return;
    feta = temps.finsA;
    mostraSorpresa();
  }
  function pintaRellotge() {
    miraSorpresa();
    if (!actual) return;
    const corre = !!(temps && temps.actiu);
    const s = restant();
    const delBloc = ((actual.ctx.seccio && actual.ctx.seccio.durada) || 15) * 60;
    LLENC.pintaTemps(actual.capa, {
      queda: corre ? s : delBloc, total: corre ? Math.max(temps.durada, s) : delBloc, corre,
    });
    // Rellotge del racó: el decideix l'interruptor general, però cada fitxa el pot forçar (sí/no).
    const { tipus, rellotge: forca } = actual.fitxa;
    const mai = tipus === 'negre' || actual.capa.classList.contains('cinema') || !!actual.capa.querySelector('.viu-digits');
    const perDefecte = !!(temps && temps.visible) && (actual.fitxa.abans || actual.fitxa).tipus !== 'portada';
    const visible = corre && !mai && (forca === 'si' || (forca !== 'no' && perDefecte));
    rellotge.hidden = !visible;
    if (visible) {
      LLENC.pintaTemps(rellotge, { queda: s, total: temps.durada, corre });
      rellotge.classList.toggle('fi', s <= 0);
    }
  }
  setInterval(pintaRellotge, 250);

  // Vídeo: ordres de la taula i estat cap a la taula
  function ordreVideo(m) {
    const v = video;
    if (!v || v.loop) return;
    if (m.accio === 'play') reprodueix(v);
    else if (m.accio === 'pausa') v.pause();
    else if (m.accio === 'inici') v.currentTime = 0;
    else if (m.accio === 'salta') v.currentTime = Math.max(0, Math.min(v.duration || 0, v.currentTime + m.segons));
    else if (m.accio === 'so' && !mini) v.muted = !v.muted;
  }
  setInterval(() => {
    const v = video && !video.loop ? video : null;
    parla({
      t: 'video-estat', mini, hiHa: !!v,
      temps: v ? v.currentTime : 0, durada: v ? v.duration || 0 : 0,
      pausat: v ? v.paused : true, mut: v ? v.muted : false, acabat: v ? v.ended : false,
    });
  }, 500);

  addEventListener('message', async (e) => {
    if (!delMateixLloc(e)) return;
    const m = e.data || {};
    if (m.t === 'ping') {           // la taula s'ha recarregat i ens torna a buscar
      control = e.source;
      parla({ t: 'hola', mini });
      return;
    }
    if (e.source === control) rep(m);
  });
  async function rep(m) {
    if (m.t === 'mostra') mostra(m);
    else if (m.t === 'temps') { temps = m.temps; pintaRellotge(); }
    else if (m.t === 'video') ordreVideo(m);
    else if (m.t === 'sorpresa') mostraSorpresa();
    else if (m.t === 'descompon') parla({ t: 'elements', id: m.fitxa.id, ...(await descompon(m)) });
  }

  // Projector: avís fins que és a pantalla completa, so i cursor
  if (!mini) {
    const plena = () => !!document.fullscreenElement ||
      (Math.abs(innerHeight - screen.height) < 4 && Math.abs(innerWidth - screen.width) < 4);
    const revisa = () => { avis.hidden = plena(); };
    addEventListener('resize', revisa);
    document.addEventListener('fullscreenchange', revisa);
    revisa();
    addEventListener('dblclick', () => {
      if (document.fullscreenElement) document.exitFullscreen();
      else document.documentElement.requestFullscreen().catch(() => {});
    });
    addEventListener('pointerdown', () => {
      if (!activat) { activat = true; avis.classList.add('activat'); parla({ t: 'activat' }); }
    });
    let quiet;
    addEventListener('mousemove', () => {
      document.body.classList.remove('sense-cursor');
      clearTimeout(quiet);
      quiet = setTimeout(() => document.body.classList.add('sense-cursor'), 2000);
    });
  }

  for (const [id] of ESTIL.llista()) {
    if (!ESTIL.de(id).sorpresa) continue;
    const s = el('script');
    s.src = ESTIL.ruta(`${id}:${ESTIL.de(id).sorpresa.fitxer}`);
    document.head.append(s);
  }

  if (!control && !local) remot = REMOT({ rep });
  parla({ t: 'hola', mini });
})();
