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
  const R = CONFIG.ruta;
  const urls = new Map();       // clau del fitxer -> URL local (blob:)
  let actual = null;            // { fitxa, ctx, capa }
  let temps = null;             // estat del temporitzador que envia la taula
  let video = null;             // vídeo de la capa actual
  let activat = false;          // algú ha fet clic aquí: el navegador ja deixa sonar els vídeos

  // Només parlem amb pàgines del mateix lloc. Amb file:// l'origen és opac i no es pot dir quin és,
  // però cap web de fora pot obrir fitxers locals.
  const local = location.protocol === 'file:';
  const DESTI = local ? '*' : location.origin;
  const delMateixLloc = (e) => (local ? e.origin === 'null' || e.origin === 'file://' : e.origin === location.origin);
  const parla = (msg) => { try { control && control.postMessage(msg, DESTI); } catch (e) { /* taula tancada */ } };

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function url(media) {
    if (!media) return '';
    if (media.url) return media.url;
    let u = urls.get(media.clau);
    if (!u) { u = URL.createObjectURL(media.blob); urls.set(media.clau, u); }
    return u;
  }

  function decora(capa, tipus, idx) {
    const variants = (TEMA.decoracions || {})[tipus];
    if (!variants || !variants.length) return;
    for (const d of variants[(idx || 0) % variants.length]) {
      const i = el('img', 'retall');
      i.src = R + d.img;
      i.alt = '';
      i.style.cssText = d.css;
      capa.append(i);
    }
  }

  function franja(capa, ctx) {
    const f = el('header', 'franja');
    if (ctx.seccio && ctx.seccio.nom) f.append(el('span', 'franja-seccio', ctx.seccio.nom));
    f.append(el('span', 'franja-titol', ctx.sessio.titol));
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

  // Imatges i vídeos en bucle. "omple": tota la pantalla (retalla les vores); "sencera": tota la
  // imatge, amb franges negres si cal; "lamina": petita, enganxada sobre el fons, com un cartell.
  function foto(f, ctx, capa, media) {
    const ajust = f.ajust || 'omple';
    if (ajust === 'lamina') {
      franja(capa, ctx);
      decora(capa, 'imatge', 0);
      const fig = el('figure', 'placa');
      ajusta(media);
      fig.append(media, peu(ctx.fig, f.peu));
      capa.append(fig);
      return;
    }
    capa.classList.add('foto', ajust === 'sencera' ? 'foto-sencera' : 'foto-omple');
    media.classList.add('foto-media');
    capa.append(media);
    franja(capa, ctx);
    if (ctx.fig || f.peu) {
      const p = peu(ctx.fig, f.peu);
      p.classList.add('peu-sobre');
      capa.append(p);
    }
  }

  function peu(fig, text) {
    const c = el('figcaption', 'peu');
    if (fig) c.append(el('span', 'peu-fig', `fig. ${fig}`));
    if (text) c.append(el('span', 'peu-text', text));
    return c;
  }

  // Mida inicial de la pregunta segons la llargada; després s'encongeix si encara no hi cap.
  function midaPregunta(text) {
    const n = (text || '').trim().split(/\s+/).length;
    return n <= 8 ? 6.6 : n <= 14 ? 5.6 : n <= 20 ? 4.8 : n <= 28 ? 4.1 : 3.5;
  }
  function encaixa(caixa, text, mida, minim) {
    let m = mida;
    text.style.fontSize = m + 'vw';
    while (caixa.scrollHeight > caixa.clientHeight + 1 && m > minim) {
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
      z.append(el('h1', 'portada-titol', ctx.sessio.titol));
      if (ctx.sessio.activitat) z.append(el('p', 'portada-activitat', ctx.sessio.activitat));
      const linia = [ctx.sessio.etiqueta, ctx.sessio.dataLlarga].filter(Boolean).join(', ');
      if (linia) z.append(el('p', 'portada-data', linia));
      capa.append(z);
      const logos = el('div', 'logos');
      for (const l of TEMA.logos || []) {
        const i = el('img');
        i.src = R + l;
        i.alt = '';
        logos.append(i);
      }
      capa.append(logos);
    },

    negre() {},

    pregunta(f, ctx, capa) {
      franja(capa, ctx);
      decora(capa, 'pregunta', ctx.seccio && ctx.seccio.idxBloc);
      const z = el('div', 'pregunta-zona');
      // Una pregunta buida només es veu a la vista prèvia de la taula, mai al projector.
      const p = el('h1', 'pregunta' + (f.text ? '' : ' buida'), f.text || (mini ? 'Pregunta per escriure' : ''));
      z.append(p);
      if (f.detall) z.append(el('p', 'pregunta-detall', f.detall));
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
      franja(capa, ctx);
      decora(capa, 'llista', 0);
      const z = el('div', 'llista-zona');
      if (f.titol) z.append(el('h1', 'llista-titol', f.titol));
      const ol = el('ol', 'llista-items');
      const items = (f.items || []).filter((x) => x.trim());
      for (const it of items) ol.append(el('li', null, it));
      if (items.length > 4) ol.classList.add('dues-columnes');
      z.append(ol);
      capa.append(z);
    },

    text(f, ctx, capa) {
      franja(capa, ctx);
      decora(capa, 'text', 0);
      const z = el('blockquote', 'cita');
      const p = el('p', 'cita-text', f.text || '');
      z.append(p);
      if (f.autor) z.append(el('p', 'cita-autor', f.autor));
      capa.append(z);
      capa._encaixa = () => encaixa(z, p, 4, 2.2);
    },

    recollides(f, ctx, capa) {
      franja(capa, ctx);
      decora(capa, 'recollides', 0);
      const z = el('div', 'recollides-zona');
      z.append(el('h1', 'recollides-titol', f.titol || TEMA.textos.recollides));
      const preguntes = ctx.preguntes || [];
      if (preguntes.length) {
        const ol = el('ol', 'recollides-items');
        for (const q of preguntes) ol.append(el('li', null, q));
        z.append(ol);
      } else {
        z.append(el('p', 'buit', 'Aquí apareixeran les preguntes que recollim de cada bloc.'));
      }
      capa.append(z);
    },

    temporitzador(f, ctx, capa) {
      franja(capa, ctx);
      decora(capa, 'temporitzador', 0);
      capa.append(el('div', 'temps-gran'));
    },

    // La pregunta i, a sota, el temps que queda en gran amb un regle que es va buidant.
    'pregunta-temps'(f, ctx, capa) {
      franja(capa, ctx);
      decora(capa, 'pregunta-temps', ctx.seccio && ctx.seccio.idxBloc);
      const z = el('div', 'pt-zona');
      const p = el('h1', 'pt-pregunta', f.text || (mini ? 'Pregunta per escriure' : ''));
      z.append(p);
      if (f.detall) z.append(el('p', 'pt-detall', f.detall));
      capa.append(z);
      const t = el('div', 'pt-temps');
      const dig = el('div', 'pt-digits');
      const regle = el('div', 'pt-regle');
      const ple = el('div', 'pt-ple');
      regle.append(ple);
      t.append(dig, regle);
      capa.append(t);
      const durada = ((ctx.seccio && ctx.seccio.durada) || 15) * 60;
      capa._pt = { dig, ple, regle, durada, seccioId: ctx.seccio && ctx.seccio.id };
      capa._encaixa = () => encaixa(z, p, Math.min(4.6, midaPregunta(f.text) * 0.8), 2.4);
    },
  };

  function atura(capa) {
    const v = capa.querySelector('video');
    if (v) { v.pause(); v.removeAttribute('src'); v.load(); }
    capa.remove();
  }

  function fonsDe(fitxa) {
    const f = fitxa.fons || (TEMA.fonsPerDefecte || {})[fitxa.tipus];
    return f ? `fons-${f}` : '';
  }

  // Canvi de pantalla: la vella s'esvaeix i després apareix la nova. Mai es veuen les dues alhora.
  function mostra(msg) {
    const { fitxa, ctx } = msg;
    const capa = el('section', `capa tipus-${fitxa.tipus} ${fonsDe(fitxa)}`.trim());
    (construeix[fitxa.tipus] || construeix.negre)(fitxa, ctx, capa);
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
    rellotge.className = fonsDe(fitxa);
    video = capa._video || null;
    actual = { fitxa, ctx, capa };
    pintaRellotge();
  }

  // Temporitzador
  function restant() {
    if (!temps) return 0;
    return temps.enMarxa ? (temps.finsA - Date.now()) / 1000 : temps.restant;
  }
  function format(s) {
    s = Math.max(0, Math.ceil(s));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }
  function pintaRellotge() {
    const s = restant();
    const txt = format(s);
    const gran = actual && actual.capa.querySelector('.temps-gran');
    if (gran) {
      gran.textContent = txt;
      gran.classList.toggle('poc', s < 60);
    }
    const pt = actual && actual.capa._pt;
    if (pt) {
      const meu = temps && temps.actiu && temps.seccioId === pt.seccioId;
      const queda = meu ? s : pt.durada;
      const total = meu ? temps.durada : pt.durada;
      pt.dig.textContent = format(queda);
      pt.dig.classList.toggle('poc', meu && queda < 60);
      pt.regle.style.setProperty('--minuts', Math.max(1, Math.round(total / 60)));
      pt.ple.style.width = `${Math.max(0, Math.min(1, queda / total)) * 100}%`;
    }
    // Rellotge del racó: el decideix l'interruptor general, però cada fitxa el pot forçar (sí/no).
    const tipus = actual && actual.fitxa.tipus;
    const forca = actual && actual.fitxa.rellotge;
    const cinema = actual && actual.capa.classList.contains('cinema');
    const mai = ['negre', 'temporitzador', 'pregunta-temps'].includes(tipus) || cinema;
    const perDefecte = !!(temps && temps.visible) && tipus !== 'portada';
    const visible = !!(temps && temps.actiu) && !mai && (forca === 'si' || (forca !== 'no' && perDefecte));
    rellotge.hidden = !visible;
    if (visible) {
      rellotge.textContent = txt;
      rellotge.classList.toggle('poc', s < 60 && s > 0);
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

  addEventListener('message', (e) => {
    if (!delMateixLloc(e)) return;
    const m = e.data || {};
    if (m.t === 'ping') {           // la taula s'ha recarregat i ens torna a buscar
      control = e.source;
      parla({ t: 'hola', mini });
      return;
    }
    if (e.source !== control) return;
    if (m.t === 'mostra') mostra(m);
    else if (m.t === 'temps') { temps = m.temps; pintaRellotge(); }
    else if (m.t === 'video') ordreVideo(m);
  });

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

  parla({ t: 'hola', mini });
})();
