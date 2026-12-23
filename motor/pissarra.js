// Fotos de la pissarra: trobar el paper, posar-lo dret i treure'n les ombres, perquè es llegeixi projectat. Tot es
// fa al mòbil, amb els píxels de la foto. Els punts van de 0 a 1, en l'ordre: dalt-esquerra, dalt-dreta,
// baix-dreta, baix-esquerra.
'use strict';
window.PISSARRA = (() => {
  const TOT = [[0.04, 0.04], [0.96, 0.04], [0.96, 0.96], [0.04, 0.96]];

  // El llindar que separa millor dos grups de valors de 0 a 255 (Otsu).
  function llindar(valors) {
    const h = new Float64Array(256);
    for (const v of valors) h[v]++;
    let suma = 0;
    for (let i = 0; i < 256; i++) suma += i * h[i];
    let [n0, s0, millor, t] = [0, 0, -1, 128];
    for (let i = 0; i < 256; i++) {
      n0 += h[i];
      s0 += i * h[i];
      const n1 = valors.length - n0;
      if (!n0 || !n1) continue;
      const d = s0 / n0 - (suma - s0) / n1;
      if (n0 * n1 * d * d > millor) { millor = n0 * n1 * d * d; t = i; }
    }
    return t;
  }

  // Busca el paper en una còpia petita de la foto (uns 140 píxels: el text i les textures s'hi desfan). És la taca
  // sense color més gran; n'agafa el quadrilàter més gran que hi cap. Si no ho veu clar, torna tota la
  // foto. Les cantonades sempre es poden moure a mà.
  function detecta({ data, width: w, height: h }) {
    const clar = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) {
      const [r, g, b] = [data[i * 4], data[i * 4 + 1], data[i * 4 + 2]];
      // Sense color, i no pas clar: així el sol i l'ombra sobre el mateix paper no el parteixen en dos. El que és
      // molt fosc tampoc no té color, però no és paper.
      const mx = Math.max(r, g, b);
      // Per sobre de 120 ja és un color viu, i tant és quin: si no, un cable groc mouria el llindar.
      clar[i] = mx < 70 ? 135 : 255 - Math.min(120, (255 * (mx - Math.min(r, g, b))) / mx);
    }
    const t = llindar(clar);
    // Es menja la vora: el que només toca el paper per un fil (una cortina clara, un reflex) se'n separa
    const bo = (r) => clar.map((v, i) => {
      const [x, y] = [i % w, Math.floor(i / w)];
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (x + dx < 0 || x + dx >= w || y + dy < 0 || y + dy >= h || clar[i + dy * w + dx] <= t) return 0;
      return 1;
    });
    const R = 4;
    const m = bo(R);
    const vist = new Uint8Array(w * h);
    let punts = [];
    for (let i0 = 0; i0 < w * h; i0++) {
      if (!m[i0] || vist[i0]) continue;
      const cua = [i0];
      vist[i0] = 1;
      for (let q = 0; q < cua.length; q++) {
        const i = cua[q];
        const x = i % w;
        for (const n of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (n >= 0 && n < w * h && m[n] && !vist[n]) { vist[n] = 1; cua.push(n); }
      }
      if (cua.length > punts.length) punts = cua;
    }
    if (punts.length < 0.08 * w * h) return TOT;
    const vora = envolupant(punts.map((i) => [i % w, Math.floor(i / w)]));
    let [millor, q] = [0, null];
    const n = vora.length;
    for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) for (let c = b + 1; c < n; c++) for (let d = c + 1; d < n; d++) {
      const s = area([vora[a], vora[b], vora[c], vora[d]]);
      if (s > millor) { millor = s; q = [vora[a], vora[b], vora[c], vora[d]]; }
    }
    if (!q || millor < 0.1 * w * h) return TOT;
    // En ordre des de dalt a l'esquerra, i una mica més enfora: val més que sobri vora que no pas que es talli text
    const [cx, cy] = [0, 1].map((k) => q.reduce((s, p) => s + p[k], 0) / 4);
    q.sort((a, b) => Math.atan2(a[1] - cy, a[0] - cx) - Math.atan2(b[1] - cy, b[0] - cx));
    return q.map(([x, y]) => {
      const l = Math.hypot(x - cx, y - cy);
      const k = 1 + (R * 1.3 + 0.01 * Math.max(w, h)) / l;
      return [Math.max(0, Math.min(1, (cx + (x - cx) * k + 0.5) / w)), Math.max(0, Math.min(1, (cy + (y - cy) * k + 0.5) / h))];
    });
  }
  // Envolupant convexa, amb com a molt 28 punts (els que menys s'hi noten, fora).
  function envolupant(p) {
    p.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const gir = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const mitja = (l) => { const r = []; for (const x of l) { while (r.length > 1 && gir(r[r.length - 2], r[r.length - 1], x) <= 0) r.pop(); r.push(x); } r.pop(); return r; };
    const v = [...mitja(p), ...mitja([...p].reverse())];
    while (v.length > 28) {
      let [m, on] = [Infinity, 0];
      v.forEach((x, i) => { const s = Math.abs(gir(v[(i + v.length - 1) % v.length], x, v[(i + 1) % v.length])); if (s < m) { m = s; on = i; } });
      v.splice(on, 1);
    }
    return v;
  }
  const area = (q) => Math.abs(q.reduce((s, [x, y], i) => { const [u, v] = q[(i + 1) % 4]; return s + x * v - u * y; }, 0)) / 2;

  // La transformació que porta el rectangle de sortida al quadrilàter de la foto (vuit equacions).
  function homografia(q, w, h) {
    const de = [[0, 0], [w, 0], [w, h], [0, h]];
    const m = [];
    de.forEach(([x, y], i) => {
      const [u, v] = q[i];
      m.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]);
    });
    for (let c = 0; c < 8; c++) {
      let p = c;
      for (let f = c + 1; f < 8; f++) if (Math.abs(m[f][c]) > Math.abs(m[p][c])) p = f;
      [m[c], m[p]] = [m[p], m[c]];
      for (let f = 0; f < 8; f++) {
        if (f === c) continue;
        const k = m[f][c] / m[c][c];
        for (let j = c; j < 9; j++) m[f][j] -= k * m[c][j];
      }
    }
    return m.map((f, i) => f[8] / f[i]);
  }
  // Treu el quadrilàter i el posa dret. maxim: el costat llarg de la imatge que en surt.
  function redreca({ data, width: W, height: H }, punts, maxim = 1800) {
    const q = punts.map(([x, y]) => [x * (W - 1), y * (H - 1)]);
    const costat = (a, b) => Math.hypot(q[a][0] - q[b][0], q[a][1] - q[b][1]);
    let w = Math.max(costat(0, 1), costat(3, 2));
    let h = Math.max(costat(0, 3), costat(1, 2));
    const k = Math.min(1, maxim / Math.max(w, h));
    [w, h] = [Math.max(16, Math.round(w * k)), Math.max(16, Math.round(h * k))];
    const [a, b, c, d, e, f, g, i] = homografia(q, w, h);
    const surt = new Uint8ClampedArray(w * h * 4);
    for (let y = 0, o = 0; y < h; y++) {
      for (let x = 0; x < w; x++, o += 4) {
        const z = g * x + i * y + 1;
        const u = Math.max(0, Math.min(W - 1.001, (a * x + b * y + c) / z));
        const v = Math.max(0, Math.min(H - 1.001, (d * x + e * y + f) / z));
        const [x0, y0] = [u | 0, v | 0];
        const [fx, fy] = [u - x0, v - y0];
        const p = (y0 * W + x0) * 4;
        for (let n = 0; n < 3; n++) {
          const dalt = data[p + n] * (1 - fx) + data[p + 4 + n] * fx;
          const baix = data[p + W * 4 + n] * (1 - fx) + data[p + W * 4 + 4 + n] * fx;
          surt[o + n] = dalt * (1 - fy) + baix * fy;
        }
        surt[o + 3] = 255;
      }
    }
    return { data: surt, width: w, height: h };
  }

  // Treu ombres i reflexos: mira com és de clar el paper a cada trosset i ho aplana tot fins al blanc. La tinta
  // queda més fosca i conserva el color.
  function neteja({ data, width: w, height: h }) {
    const mida = Math.max(8, Math.round(Math.max(w, h) / 64));
    const [cw, ch] = [Math.ceil(w / mida), Math.ceil(h / mida)];
    // Per a cada canal de color: així, a més de l'ombra, se'n va el to groc del sol o el blau de la sala.
    const fons = [0, 1, 2].map((canal) => {
      const f = new Float32Array(cw * ch);
      for (let cy = 0; cy < ch; cy++) {
        for (let cx = 0; cx < cw; cx++) {
          const l = [];
          for (let y = cy * mida; y < Math.min(h, (cy + 1) * mida); y += 2) for (let x = cx * mida; x < Math.min(w, (cx + 1) * mida); x += 2) l.push(data[(y * w + x) * 4 + canal]);
          l.sort((a, b) => a - b);
          f[cy * cw + cx] = l[Math.floor(l.length * 0.8)] || 128;
        }
      }
      // El paper no pot ser molt més fosc que els trossos del voltant: allà hi ha tinta, no ombra.
      return f.map((v, i) => {
        const [cx, cy] = [i % cw, Math.floor(i / cw)];
        const l = [];
        for (let y = Math.max(0, cy - 1); y <= Math.min(ch - 1, cy + 1); y++) for (let x = Math.max(0, cx - 1); x <= Math.min(cw - 1, cx + 1); x++) l.push(f[y * cw + x]);
        l.sort((a, b) => a - b);
        return Math.max(v, l[l.length >> 1]);
      });
    });
    const surt = new Uint8ClampedArray(data.length);
    for (let y = 0; y < h; y++) {
      const gy = Math.max(0, Math.min(ch - 1.001, y / mida - 0.5));
      const [y0, fy] = [gy | 0, gy % 1];
      const baix = y0 + 1 < ch ? cw : 0;
      for (let x = 0; x < w; x++) {
        const gx = Math.max(0, Math.min(cw - 1.001, x / mida - 0.5));
        const [x0, fx] = [gx | 0, gx % 1];
        const i = y0 * cw + x0;
        const dreta = x0 + 1 < cw ? 1 : 0;
        const p = (y * w + x) * 4;
        for (let n = 0; n < 3; n++) {
          const f = fons[n];
          const v = (f[i] * (1 - fx) + f[i + dreta] * fx) * (1 - fy) + (f[i + baix] * (1 - fx) + f[i + baix + dreta] * fx) * fy;
          surt[p + n] = ((data[p + n] * 255) / Math.max(40, v) - 70) * 1.5;       // 240 o més passa a blanc
        }
        surt[p + 3] = 255;
      }
    }
    return { data: surt, width: w, height: h };
  }

  return { TOT, MIDA_DETECTA: 140, detecta, redreca, neteja };
})();
