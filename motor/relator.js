// La vista del relator, pensada per al mòbil: fotografiar la pissarra i apuntar les preguntes que surten de cada
// bloc; a les conclusions, triar i reformular les que van als experts. Treballa sobre la mateixa sessió que la
// taula, i ho demana tot a D (mira «munta»). Les preguntes es desen una per línia: les d'un bloc a «recollida» i
// les dels experts a «preguntesFinals».
'use strict';
window.RELATOR = (() => {
  const { h } = COMU;
  let D = null;
  let arrel = null;
  let obert = false;
  let triat = null;         // bloc triat a mà; null: el que hi ha en pantalla
  let foto = null;          // la que s'està retallant: { bitmap, punts, seccio, ombres }
  let pendent = false;      // s'ha de tornar a pintar quan es deixi d'escriure
  let pintat = '';          // el que ensenya ara: si no canvia, no es refà (es perdria el toc de qui hi té el dit)

  const seccions = () => D.sessio().seccions.filter((s) => D.esBloc(s) || D.esConclusions(s));
  function seccio() {
    const l = seccions();
    return l.find((s) => s.id === triat) || l.find((s) => s.id === D.actual()) || l[0] || null;
  }
  const boto = (text, onclick, classe = 'boto', mes = {}) => h('button', { type: 'button', class: classe, onclick, ...mes }, text);

  // Un quadre tan alt com el seu text (field-sizing encara no és a tots els mòbils).
  function creix(t) { t.style.height = 'auto'; t.style.height = `${t.scrollHeight + t.offsetHeight - t.clientHeight}px`; }

  // ---------- Llista de preguntes, una per camp ----------
  // llegeix() i desa(línies). Sempre hi ha un camp buit al final per a la següent.
  function preguntes(nom, llegeix, desa) {
    const linies = () => { const l = llegeix().filter((t) => t.trim()); return [...l, '']; };
    const posa = (i, text) => { const l = linies(); l[i] = text; desa(l.filter((t) => t.trim())); };
    return h('ol', { class: 're-preguntes' }, linies().map((text, i, l) => {
      const t = h('textarea', {
        rows: 1, value: text, 'aria-label': `${nom} ${i + 1}`, placeholder: i === l.length - 1 ? (i ? 'Una altra pregunta' : 'Escriu-hi una pregunta') : '', enterkeyhint: 'next',
        oninput: () => { creix(t); posa(i, t.value.replace(/\n/g, ' ')); },
        onkeydown: (e) => {
          if (e.key !== 'Enter' || e.isComposing) return;
          e.preventDefault();
          if (!t.value.trim()) { t.blur(); return; }
          pinta(true);
          const camps = arrel.querySelectorAll(`[aria-label^="${nom} "]`);
          camps[Math.min(i + 1, camps.length - 1)].focus();
        },
      });
      t._llegeix = () => linies()[i] || '';
      return h('li', null, [t, text && boto('×', () => { const n = linies(); n.splice(i, 1); desa(n.filter((x) => x.trim())); pinta(true); }, 're-treu', { 'aria-label': `Treu la pregunta ${i + 1}` })]);
    }));
  }

  // ---------- Bloc ----------
  function pintaBloc(s) {
    const pregunta = D.preguntaDe(s);
    const fotos = s.fitxes.filter((f) => f.pissarra);
    return [
      pregunta && h('p', { class: 're-pregunta' }, pregunta),
      h('label', { class: 're-foto' }, ['Fotografia la pissarra', h('input', { type: 'file', accept: 'image/*', capture: 'environment', onchange: (e) => obreFoto(e.target, s.id) })]),
      h('label', { class: 're-tria' }, ['o tria una foto que ja tinguis', h('input', { type: 'file', accept: 'image/*', onchange: (e) => obreFoto(e.target, s.id) })]),
      fotos.length > 0 && h('ul', { class: 're-fotos' }, fotos.map((f) => {
        const img = h('img', { alt: `Pissarra de ${s.nom}` });
        D.srcDe(f.media).then((src) => { if (src) img.src = src; });
        return h('li', null, [h('button', { type: 'button', class: 're-mini', 'aria-label': 'Mira la foto en gran', onclick: () => mira(img.src) }, img), boto('Treu-la', () => D.treu(f.id), 'boto petit')]);
      })),
      h('h2', null, 'Preguntes que han sortit'),
      preguntes('Pregunta', () => (s.recollida || '').split('\n'), (l) => { s.recollida = l.join('\n'); D.canvi(); }),
    ];
  }
  function mira(src) {
    const d = h('dialog', { class: 're-gran', onclick: () => d.close(), onclose: () => d.remove() }, h('img', { src, alt: 'Foto de la pissarra' }));
    arrel.append(d);
    d.showModal();
  }

  // ---------- Conclusions ----------
  // «passades» recorda quines s'han triat, encara que després s'hagin reformulat.
  function pintaConclusions() {
    const S = D.sessio();
    const finals = () => S.preguntesFinals || [];
    const blocs = seccions().filter(D.esBloc).map((s) => [s, (s.recollida || '').split('\n').map((t) => t.trim()).filter(Boolean)]).filter(([, l]) => l.length);
    const passa = (text, si) => {
      const p = new Set(S.passades || []);
      if (si) { p.add(text); S.preguntesFinals = [...finals().filter((t) => t.trim()), text]; } else { p.delete(text); S.preguntesFinals = finals().filter((t) => t !== text); }
      S.passades = [...p];
      D.canvi();
      pinta(true);
    };
    return [
      h('h2', null, 'Les que han sortit als blocs'),
      blocs.length ? h('p', { class: 're-ajuda' }, 'Marca les que voleu fer arribar als experts. A sota les podeu reformular.') : h('p', { class: 're-ajuda' }, "Encara no n'hi ha cap. S'apunten a cada bloc."),
      ...blocs.map(([s, l]) => h('fieldset', { class: 're-bloc' }, [h('legend', null, s.nom), ...l.map((t) => h('label', { class: 're-marca' }, [
        h('input', { type: 'checkbox', checked: (S.passades || []).includes(t), onchange: (e) => passa(t, e.target.checked) }), h('span', null, t)]))])),
      h('h2', null, 'Preguntes per als experts'),
      preguntes('Per als experts', finals, (l) => { S.preguntesFinals = l; D.canvi(); }),
    ];
  }

  // ---------- Retallar la foto ----------
  async function obreFoto(input, idSeccio) {
    const file = input.files[0];
    input.value = '';
    if (!file) return;
    try {
      const bitmap = await createImageBitmap(file);
      foto = { bitmap, seccio: idSeccio, ombres: true, punts: PISSARRA.detecta(pixels(bitmap, PISSARRA.MIDA_DETECTA)) };
      pinta(true);
    } catch (e) { D.avis("No s'ha pogut obrir aquesta foto.", true); }
  }
  function pixels(bitmap, maxim) {
    const k = Math.min(1, maxim / Math.max(bitmap.width, bitmap.height));
    const c = h('canvas', { width: Math.round(bitmap.width * k), height: Math.round(bitmap.height * k) });
    const x = c.getContext('2d', { willReadFrequently: true });
    x.imageSmoothingQuality = 'high';
    x.drawImage(bitmap, 0, 0, c.width, c.height);
    return x.getImageData(0, 0, c.width, c.height);
  }
  function pintaFoto() {
    const { bitmap, punts } = foto;
    const s = D.sessio().seccions.find((x) => x.id === foto.seccio);
    const c = h('canvas', { width: 900, height: Math.round((900 * bitmap.height) / bitmap.width) });
    c.getContext('2d').drawImage(bitmap, 0, 0, c.width, c.height);
    const linia = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    linia.setAttribute('viewBox', '0 0 100 100');
    linia.setAttribute('preserveAspectRatio', 'none');
    const marc = h('div', { class: 're-marc' }, [c, linia]);
    const noms = ["dalt a l'esquerra", 'dalt a la dreta', 'baix a la dreta', "baix a l'esquerra"];
    const nanses = punts.map((p, i) => h('button', { type: 'button', class: 're-nansa', 'aria-label': `Cantonada de ${noms[i]}. Mou-la amb les fletxes.` }));
    const posa = () => {
      linia.innerHTML = `<polygon points="${punts.map(([x, y]) => `${x * 100},${y * 100}`).join(' ')}" vector-effect="non-scaling-stroke"/>`;
      nanses.forEach((n, i) => { n.style.left = `${punts[i][0] * 100}%`; n.style.top = `${punts[i][1] * 100}%`; });
    };
    const topa = (v) => Math.max(0, Math.min(1, v));
    nanses.forEach((n, i) => {
      n.addEventListener('pointerdown', (e) => { e.preventDefault(); n.setPointerCapture(e.pointerId); n.focus(); });
      // Sense això, després d'una estrebada ràpida el navegador es menja el toc següent.
      n.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
      n.addEventListener('pointermove', (e) => {
        if (!n.hasPointerCapture(e.pointerId)) return;
        const r = marc.getBoundingClientRect();
        punts[i] = [topa((e.clientX - r.left) / r.width), topa((e.clientY - r.top) / r.height)];
        posa();
      });
      n.addEventListener('keydown', (e) => {
        const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
        if (!d) return;
        e.preventDefault();
        punts[i] = [topa(punts[i][0] + d[0] * 0.01), topa(punts[i][1] + d[1] * 0.01)];
        posa();
      });
    });
    marc.append(...nanses);
    posa();
    const envia = boto(`Envia-la a ${s ? s.nom : 'la sessió'}`, () => enviaFoto(envia), 'envia');
    return [
      h('p', { class: 're-ajuda' }, 'Mou les quatre cantonades fins a les del paper.'),
      marc,
      h('label', { class: 'check re-ombres' }, [h('input', { type: 'checkbox', checked: foto.ombres, onchange: (e) => { foto.ombres = e.target.checked; } }), 'Treu les ombres i posa el paper en blanc']),
      envia,
      boto('Deixa-ho córrer', () => { foto = null; pinta(true); }),
    ];
  }
  async function enviaFoto(b) {
    const f = foto;
    b.disabled = true;
    b.textContent = 'Preparant la foto…';
    await new Promise((ok) => setTimeout(ok, 50));     // que es vegi el text abans de fer comptes
    try {
      let im = PISSARRA.redreca(pixels(f.bitmap, 2600), f.punts);
      if (f.ombres) im = PISSARRA.neteja(im);
      const c = h('canvas', { width: im.width, height: im.height });
      c.getContext('2d').putImageData(new ImageData(im.data, im.width, im.height), 0, 0);
      const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.85));
      await D.afegeixFoto(f.seccio, new File([blob], 'pissarra.jpg', { type: 'image/jpeg' }));
      f.bitmap.close();
      foto = null;
    } catch (e) { D.avis(`No s'ha pogut enviar la foto: ${e.message}.`, true); }
    pinta(true);
  }

  // ---------- Pintar ----------
  // Mentre s'escriu no es refà res: només es posen els valors nous als altres camps.
  function pinta(ja = false) {
    if (!obert) return;
    const escrivint = arrel.contains(document.activeElement) && document.activeElement.matches('textarea');
    if (!ja && (escrivint || foto)) {
      pendent = true;
      for (const t of arrel.querySelectorAll('textarea')) if (t !== document.activeElement && t._llegeix && t.value !== t._llegeix()) { t.value = t._llegeix(); creix(t); }
      return;
    }
    pendent = false;
    const s = seccio();
    const S = D.sessio();
    const ara = JSON.stringify([S.titol, seccions().map((x) => [x.id, x.nom, D.esConclusions(s) ? x.recollida : 0]), s && s.id, D.actual(), s && s.recollida, s && s.fitxes.filter((f) => f.pissarra).map((f) => f.media), s && D.preguntaDe(s), S.preguntesFinals, S.passades]);
    if (!ja && ara === pintat) return;
    pintat = ara;
    const dalt = arrel.scrollTop;
    arrel.replaceChildren(
      h('header', { class: 're-cap' }, [
        h('span', { class: 're-titol' }, D.sessio().titol), h('span', { class: 're-temps' }), h('span', { class: 're-estat' }, D.estat()), boto('Taula', D.surt, 'boto petit'),
      ]),
      h('nav', { class: 're-blocs', 'aria-label': 'Blocs' }, seccions().map((x) => h('button', {
        type: 'button', class: x === s ? 'actiu' : '', 'aria-pressed': String(x === s), onclick: () => { triat = x.id === D.actual() ? null : x.id; foto = null; pinta(true); },
      }, [x.nom, x.id === D.actual() && h('span', { class: 're-ara' }, 'ara')]))),
      h('div', { class: 're-cos' }, foto ? pintaFoto() : !s ? h('p', { class: 're-ajuda' }, 'Aquesta sessió no té cap bloc.') : D.esConclusions(s) ? pintaConclusions() : pintaBloc(s)),
    );
    arrel.querySelectorAll('textarea').forEach(creix);
    arrel.scrollTop = dalt;
    pintaTemps();
  }
  function pintaTemps() {
    if (!obert) return;
    const { queda, corre } = D.temps();
    const t = arrel.querySelector('.re-temps');
    const s = Math.max(0, Math.ceil(queda));
    t.textContent = corre ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : '';
    t.classList.toggle('poc', s < 60);
    arrel.querySelector('.re-estat').textContent = D.estat();
  }

  return {
    munta(on, deps) {
      arrel = on;
      D = deps;
      arrel.addEventListener('focusout', () => setTimeout(() => { if (pendent) pinta(); }));
    },
    obre() { obert = true; arrel.hidden = false; triat = null; pinta(true); },
    tanca() { obert = false; foto = null; arrel.hidden = true; arrel.replaceChildren(); },
    pinta, pintaTemps, obert: () => obert,
  };
})();
