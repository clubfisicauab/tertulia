// Retallar la foto d'una pissarra: les quatre cantonades es posen soles (pissarra.js) i es poden moure amb el dit,
// el ratolí o les fletxes. El fan servir la vista del relator i els documents finals.
'use strict';
window.RETALL = (() => {
  const { h } = COMU;
  const NOMS = ["dalt a l'esquerra", 'dalt a la dreta', 'baix a la dreta', "baix a l'esquerra"];

  function pixels(bitmap, maxim) {
    const k = Math.min(1, maxim / Math.max(bitmap.width, bitmap.height));
    const c = h('canvas', { width: Math.round(bitmap.width * k), height: Math.round(bitmap.height * k) });
    const x = c.getContext('2d', { willReadFrequently: true });
    x.imageSmoothingQuality = 'high';
    x.drawImage(bitmap, 0, 0, c.width, c.height);
    return x.getImageData(0, 0, c.width, c.height);
  }
  // Una foto a punt de retallar: { bitmap, punts, ombres }.
  async function obre(file) {
    const bitmap = await createImageBitmap(file);
    return { bitmap, ombres: true, punts: PISSARRA.detecta(pixels(bitmap, PISSARRA.MIDA_DETECTA)) };
  }
  // El que s'ensenya per triar com queda. Va canviant «foto».
  function pinta(foto) {
    const { bitmap, punts } = foto;
    const c = h('canvas', { width: 900, height: Math.round((900 * bitmap.height) / bitmap.width) });
    c.getContext('2d').drawImage(bitmap, 0, 0, c.width, c.height);
    const linia = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    linia.setAttribute('viewBox', '0 0 100 100');
    linia.setAttribute('preserveAspectRatio', 'none');
    const marc = h('div', { class: 're-marc' }, [c, linia]);
    const nanses = punts.map((p, i) => h('button', { type: 'button', class: 're-nansa', 'aria-label': `Cantonada de ${NOMS[i]}. Mou-la amb les fletxes.` }));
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
    return [
      h('p', { class: 're-ajuda' }, 'Mou les quatre cantonades fins a les del paper.'),
      marc,
      h('label', { class: 'check re-ombres' }, [h('input', { type: 'checkbox', checked: foto.ombres, onchange: (e) => { foto.ombres = e.target.checked; } }), 'Treu les ombres i posa el paper en blanc']),
    ];
  }
  // La foto retallada i dreta, com a fitxer.
  async function fitxer(foto) {
    await new Promise((ok) => setTimeout(ok, 50));     // que es vegi l'avís de qui ho demana abans de fer comptes
    let im = PISSARRA.redreca(pixels(foto.bitmap, 2600), foto.punts);
    if (foto.ombres) im = PISSARRA.neteja(im);
    const c = h('canvas', { width: im.width, height: im.height });
    c.getContext('2d').putImageData(new ImageData(im.data, im.width, im.height), 0, 0);
    const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.85));
    return new File([blob], 'pissarra.jpg', { type: 'image/jpeg' });
  }
  return { obre, pinta, fitxer };
})();
