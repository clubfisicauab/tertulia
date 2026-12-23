// Comptes de l'editor, sense tocar la pàgina. Caixa: { x, y, w, h, gir } en les mides del llenç.
'use strict';
window.GEOMETRIA = (() => {
  const rad = (g) => ((g || 0) * Math.PI) / 180;

  // Caixa dreta que conté una caixa girada, i la que en conté unes quantes.
  function dreta(b) {
    const [c, s] = [Math.abs(Math.cos(rad(b.gir))), Math.abs(Math.sin(rad(b.gir)))];
    const [w, h] = [b.w * c + b.h * s, b.w * s + b.h * c];
    return { x: b.x + (b.w - w) / 2, y: b.y + (b.h - h) / 2, w, h };
  }
  function uneix(caixes) {
    const r = caixes.map(dreta);
    const x = Math.min(...r.map((b) => b.x));
    const y = Math.min(...r.map((b) => b.y));
    return { x, y, w: Math.max(...r.map((b) => b.x + b.w)) - x, h: Math.max(...r.map((b) => b.y + b.h)) - y };
  }

  // Estira una nansa ('n', 's', 'e', 'o' o una cantonada com 'se') i torna la caixa nova. El costat o
  // la cantonada del davant no es mou, encara que la caixa estigui girada.
  function estira(b, nansa, dx, dy, { proporcio = false, minim = 1 } = {}) {
    const [c, s] = [Math.cos(rad(b.gir)), Math.sin(rad(b.gir))];
    const [lx, ly] = [dx * c + dy * s, dy * c - dx * s];
    const sx = nansa.includes('e') ? 1 : nansa.includes('o') ? -1 : 0;
    const sy = nansa.includes('s') ? 1 : nansa.includes('n') ? -1 : 0;
    let w = Math.max(minim, b.w + sx * lx);
    let h = Math.max(minim, b.h + sy * ly);
    if (proporcio && sx && sy) {
      const k = Math.max(minim / Math.min(b.w, b.h), 1 + (sx * lx * b.w + sy * ly * b.h) / (b.w ** 2 + b.h ** 2));
      [w, h] = [b.w * k, b.h * k];
    }
    const [ox, oy] = [(sx * (w - b.w)) / 2, (sy * (h - b.h)) / 2];
    return {
      x: b.x + b.w / 2 + ox * c - oy * s - w / 2,
      y: b.y + b.h / 2 + ox * s + oy * c - h / 2,
      w, h, gir: b.gir,
    };
  }

  // Quant s'ha de moure un valor perquè alguna de les seves línies caigui en una guia propera.
  function imant(linies, guies, llindar) {
    let millor = null;
    for (const l of linies) {
      for (const g of guies) {
        const d = g - l;
        if (Math.abs(d) <= llindar && (!millor || Math.abs(d) < Math.abs(millor.d))) millor = { d, guia: g };
      }
    }
    return millor;
  }

  // Angle amb el ratolí: de 15 en 15 amb Maj; si no, només s'enganxa a prop dels 45.
  function angle(centre, punt, exacte) {
    const g = (Math.atan2(punt.y - centre.y, punt.x - centre.x) * 180) / Math.PI + 90;
    const pas = exacte ? 15 : 45;
    const prop = Math.round(g / pas) * pas;
    const r = exacte || Math.abs(g - prop) < 3 ? prop : Math.round(g);
    return ((((r + 180) % 360) + 360) % 360) - 180;
  }

  return { dreta, uneix, estira, imant, angle };
})();
