// El llenç de les fitxes lliures: quins elements hi pot haver i com es dibuixen. El fan servir la
// pantalla i l'editor, perquè el que s'edita sigui exactament el que es projecta.
//
// Les mides van en centèsimes de l'amplada del llenç, que sempre és 16:9: fa 100 x 56,25.
// Element: { id, mena, x, y, w, h, gir, opacitat } i, segons la mena:
//   text    text (o camp: un text que es posa sol), lletra, mida, pes, cursiva, color, farcit, alinea,
//           llista, columnes, interlinia, equilibrat (línies semblants). Sense w fa l'amplada del text; l'alçada surt sola.
//           rol: a quin camp de la fitxa automàtica d'on ve correspon.
//   imatge  media (fitxer de la sessió) o peca (imatge d'un estil, mira estils.js), fx i fy (quin punt queda centrat si
//           la caixa la retalla), efecte, vora, gruix. Sense media ni peca, és un lloc per omplir.
//   video   media, fx, fy, vora, gruix. Sempre en bucle i sense so.
//   forma   forma (rect, cercle, linia, fletxa, regle), farcit, vora, gruix.
'use strict';
window.LLENC = (() => {
  const { h, xifres } = COMU;
  const AMPLE = 100;
  const ALT = 56.25;

  const LLETRES = {
    titol: { nom: 'Títols', css: 'var(--p-font-titol)', pes: 400, interlinia: 1.08, color: 'titol', equilibrat: true },
    text: { nom: 'Text', css: 'var(--p-font-text)', pes: 600, interlinia: 1.25, color: 'text' },
    peu: { nom: 'Peus', css: 'var(--p-font-peu)', pes: 400, interlinia: 1.2, color: 'text', cursiva: true },
  };
  // Colors de l'estil: si la fitxa canvia de fons, canvien sols.
  const COLORS = {
    text: ['Text', 'var(--p-text)'],
    titol: ['Títols', 'var(--p-titol)'],
    accent: ['Destacat', 'var(--p-accent)'],
    fons: ['Fons', 'var(--p-fons)'],
    vora: ['Vora', 'var(--p-vora)'],
  };
  // Textos que es posen sols: nom, d'on surten i, si cal, què hi posa mentre no n'hi ha.
  const CAMPS = {
    bloc: ['Nom del bloc', (c) => (c.seccio && c.seccio.nom) || ''],
    titol: ['Títol de la sessió', (c) => c.sessio.titol || ''],
    activitat: ['Activitat', (c) => c.sessio.activitat || ''],
    data: ['Sessió i data', (c) => [c.sessio.etiqueta, c.sessio.dataLlarga].filter(Boolean).join(', ')],
    fig: ['Número de figura', (c) => (c.fig ? `fig. ${c.fig}` : '')],
    preguntes: ['Preguntes recollides', (c) => (c.preguntes || []).join('\n'), 'Aquí apareixeran les preguntes que recollim de cada bloc.'],
    temps: ['Temporitzador', () => ''],
  };
  const FILTRES = { bn: 'grayscale(1) contrast(1.15)', impres: 'grayscale(1) contrast(1.35)' };

  const lletra = (nom) => LLETRES[nom] || { nom, css: `'${nom}', var(--p-font-text)`, pes: 400, interlinia: 1.2, color: 'text' };
  const color = (c) => (COLORS[c] ? COLORS[c][1] : c || '');
  const esLinia = (e) => e.mena === 'forma' && (e.forma === 'linia' || e.forma === 'fletxa');
  const textDe = (e, ctx) => (CAMPS[e.camp] ? CAMPS[e.camp][1](ctx) : e.text || '');

  function esFosc(hex) {
    const n = parseInt(hex.slice(1), 16);
    return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 < 110;
  }
  // Fons d'una fitxa: un dels de l'estil (classe fons-...) o un color qualsevol («#rrggbb»).
  function posaFons(node, fons) {
    for (const c of [...node.classList]) if (c.startsWith('fons-')) node.classList.remove(c);
    node.style.removeProperty('--p-fons');
    node.style.removeProperty('--p-text');
    if (!fons) return;
    if (fons[0] !== '#') { node.classList.add(`fons-${fons}`); return; }
    node.style.setProperty('--p-fons', fons);
    if (esFosc(fons)) node.style.setProperty('--p-text', '#FFFFFF');
  }

  function construeix(e, x) {
    const n = h('div', { class: `e e-${e.mena}`, 'data-id': e.id });
    if (e.mena === 'text') {
      n.classList.toggle('viu-digits', e.camp === 'temps');
      const text = textDe(e, x.ctx);
      if (e.llista && text) {
        const linies = text.split('\n').filter((t) => t.trim());
        n.classList.toggle('dues-xifres', e.llista === 'numeros' && linies.length > 9);
        n.append(...linies.map((t) => h('div', { class: 'e-linia' }, h('span', null, t))));
      } else {
        const [nom, , siBuit] = CAMPS[e.camp] || [];
        n.textContent = text || siBuit || (x.buits && nom && e.camp !== 'temps' ? nom : '');
        n.classList.toggle('e-buit', !text && e.camp !== 'temps');
      }
    } else if (e.mena === 'forma') {
      n.classList.add(`f-${e.forma}`);
      if (e.forma === 'regle') { n.classList.add('viu-regle'); n.append(h('div', { class: 'viu-ple' })); }
    } else {
      const src = e.media ? x.media(e.media) : e.peca ? x.peca(e.peca) : '';
      if (src) {
        const m = h(e.mena === 'video' ? 'video' : 'img', { src, alt: '', draggable: 'false' });
        if (e.mena === 'video') { m.muted = m.loop = m.autoplay = m.playsInline = true; }
        n.append(m);
      } else if (x.buits) {
        n.classList.add('forat');
        n.append(h('span', null, e.media ? `No trobo ${e.media}` : 'Posa-hi una imatge'));
      }
    }
    return n;
  }
  // Tot el que es pot canviar sense tornar a construir el node.
  function posa(n, e) {
    const s = n.style;
    const u = (v) => `${v}cqw`;
    s.left = u(e.x);
    s.top = u(e.y);
    s.transform = e.gir ? `rotate(${e.gir}deg)` : '';
    s.opacity = e.opacitat == null ? '' : e.opacitat / 100;
    if (e.mena === 'text') {
      const l = lletra(e.lletra);
      s.width = e.w == null || e.camp === 'temps' ? 'max-content' : u(e.w);
      s.fontSize = u(e.mida);
      s.fontFamily = l.css;
      s.fontWeight = e.pes || (l === LLETRES.titol ? 'var(--p-pes-titol, 400)' : l.pes);
      s.fontStyle = (e.cursiva == null ? l.cursiva : e.cursiva) ? 'italic' : 'normal';
      s.lineHeight = e.interlinia || (e.camp === 'temps' ? 1 : l.interlinia);
      s.textAlign = e.alinea || 'left';
      s.textWrap = e.llista ? 'wrap' : e.equilibrat || l.equilibrat ? 'balance' : 'pretty';
      s.color = color(e.color || l.color);
      s.background = color(e.farcit);
      n.classList.toggle('farcit', !!e.farcit);
      n.dataset.llista = e.llista || '';
      s.columnCount = e.llista && e.columnes > 1 ? e.columnes : '';
      return;
    }
    s.width = u(e.w);
    s.height = u(e.h);
    if (esLinia(e)) {
      s.color = color(e.vora || 'text');
      s.setProperty('--g', u(e.gruix || 0.3));
      return;
    }
    s.border = e.gruix ? `${u(e.gruix)} solid ${color(e.vora || 'text')}` : '';
    if (e.mena === 'forma') {
      if (e.forma === 'regle') s.color = color(e.vora || 'text');
      else s.background = color(e.farcit);
      return;
    }
    const m = n.firstElementChild;
    if (m) m.style.objectPosition = `${e.fx == null ? 50 : e.fx}% ${e.fy == null ? 50 : e.fy}%`;
    s.filter = FILTRES[e.efecte] || '';
    s.mixBlendMode = e.efecte === 'impres' ? 'multiply' : '';
  }

  const clau = (e, x) => JSON.stringify(e.mena === 'text' ? [e.camp, e.llista, textDe(e, x.ctx)]
    : e.mena === 'forma' ? [e.forma] : [e.media ? x.media(e.media) : e.peca]);

  // Dibuixa els elements, de sota a sobre. Els nodes que ja hi eren i tenen el mateix contingut només
  // es mouen de lloc: així els vídeos no tornen a començar a cada canvi de l'editor.
  // x: { ctx, media(nom) i peca(camí) -> adreça, buits: ensenya els llocs per omplir, quiet: id }
  function dibuixa(llenc, elements, x) {
    const abans = llenc._nodes || new Map();
    const ara = new Map();
    elements.forEach((e, i) => {
      const c = clau(e, x);
      let n = abans.get(e.id);
      const quiet = n && x.quiet === e.id;             // s'hi està escrivint: no es toca
      if (!n || (n._clau !== c && !quiet)) { n = construeix(e, x); n._clau = c; }
      if (!quiet) posa(n, e);
      if (llenc.children[i] !== n) llenc.insertBefore(n, llenc.children[i] || null);
      ara.set(e.id, n);
    });
    while (llenc.children.length > elements.length) llenc.lastElementChild.remove();
    llenc._nodes = ara;
  }

  // El temporitzador, a qualsevol lloc on es vegi: xifres i regle que es buida.
  function pintaTemps(arrel, { queda, total, corre }) {
    const s = Math.max(0, Math.ceil(queda));
    const txt = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
    for (const d of arrel.querySelectorAll('.viu-digits')) {
      xifres(d, txt);
      d.classList.toggle('poc', corre && queda < 60);
    }
    for (const r of arrel.querySelectorAll('.viu-regle')) {
      r.style.setProperty('--minuts', Math.max(1, Math.round(total / 60)));
      r.firstElementChild.style.width = `${Math.max(0, Math.min(1, queda / total)) * 100}%`;
      r.classList.toggle('poc', corre && queda < 60);
    }
  }

  // Lletres que porta la sessió: [{ nom, media }], amb media tal com viatja entre finestres.
  const registrades = new Set();
  function registraLletres(llista) {
    for (const { nom, media } of llista || []) {
      if (!media || registrades.has(nom)) continue;
      registrades.add(nom);
      const f = new FontFace(nom, `url("${COMU.url(media)}")`);
      document.fonts.add(f);
      f.load().catch(() => registrades.delete(nom));
    }
  }

  // Els fitxers de la sessió que necessita una fitxa, del tipus que sigui.
  const mitjansDe = (f) => [...new Set([f.media, f.original, ...(f.elements || []).map((e) => e.media)].filter(Boolean))];

  return { AMPLE, ALT, LLETRES, COLORS, CAMPS, lletra, color, esLinia, textDe, posaFons, posa, dibuixa, pintaTemps, registraLletres, mitjansDe };
})();
