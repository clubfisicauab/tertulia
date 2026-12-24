// La sorpresa del temporitzador: un núvol de bolet en blanc i negre, amb trama de semitons com els
// retalls dels cartells, que creix a salts com un collage animat. El motor crida dibuixa(caixa).
'use strict';
(() => {
  const COLS = 192;                  // cel·les de la trama a l'ample de la pantalla
  const PAS = 80;                    // ms entre dibuixos: a salts, com paper retallat
  const suau = (x) => { x = Math.max(0, Math.min(1, x)); return 1 - (1 - x) ** 3; };
  const rnd = (a, b) => a + Math.random() * (b - a);
  const GRA = Array.from({ length: 997 }, () => rnd(-0.13, 0.13));   // gra fix, com el d'una foto antiga

  const SORPRESA = ESTILS['era-atomica'].sorpresa;
  SORPRESA.dibuixa = (caixa) => {
    const W = caixa.clientWidth;
    const H = caixa.clientHeight;
    const quiet = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const llenc = document.createElement('canvas');
    llenc.width = W;
    llenc.height = H;
    const titol = document.createElement('h1');
    titol.className = 'detonacio-titol';
    titol.textContent = SORPRESA.text;
    const llamp = document.createElement('div');
    llamp.className = 'detonacio-llamp';
    caixa.append(llenc, titol);
    if (!quiet) caixa.append(llamp);

    const c = llenc.getContext('2d');
    const cel = W / COLS;
    const petit = document.createElement('canvas');
    petit.width = COLS;
    petit.height = Math.ceil(H / cel);
    const p = petit.getContext('2d', { willReadFrequently: true });
    const w = petit.width;
    const h = petit.height;
    const cx = w * 0.7;
    const terra = h * 1.0;

    const bola = (x, y, r, clar) => {
      const g = p.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
      const to = (l) => `rgb(${l},${l},${l})`;
      g.addColorStop(0, to(Math.min(255, clar + 60)));
      g.addColorStop(0.6, to(clar));
      g.addColorStop(1, to(Math.max(0, clar - 70)));
      p.fillStyle = g;
      p.beginPath();
      p.arc(x, y, r, 0, 7);
      p.fill();
    };
    const barret = Array.from({ length: 420 }, () => ({ a: rnd(0, 6.283), b: rnd(0, 6.283), m: rnd(0.1, 0.24), g: rnd(-25, 25) }))
      .sort((u, v) => Math.sin(u.a) - Math.sin(v.a));
    const tija = Array.from({ length: 260 }, () => ({ k: Math.random(), n: rnd(-1, 1), m: rnd(0.35, 0.8), g: rnd(-25, 25) }));
    const base = Array.from({ length: 170 }, () => ({ n: rnd(-1, 1), y: rnd(0, 1), m: rnd(0.4, 0.95), g: rnd(-25, 25) }));
    const raigs = Array.from({ length: 13 }, (_, i) => ({ a: -Math.PI + (i + rnd(0.2, 0.8)) * (Math.PI / 13), o: rnd(0.025, 0.046) }));

    function pinta(s) {
      const puja = suau(s / 5.5);
      const cap = { y: terra - h * (0.12 + 0.6 * puja), r: h * (0.07 + 0.25 * puja) };
      p.clearRect(0, 0, w, h);
      for (const b of base) {
        const obre = w * 0.27 * suau(s / 4);
        bola(cx + b.n * obre, terra - b.y * h * 0.07 * (1 - Math.abs(b.n) * 0.6), h * 0.055 * b.m, 165 - 60 * b.n + b.g);
      }
      for (const t of tija) {
        const y = terra + (cap.y - terra) * t.k;
        const ample = h * (0.045 + 0.05 * (1 - t.k) ** 2 + 0.03 * t.k ** 4) * (0.6 + 0.4 * puja);
        bola(cx + t.n * ample, y, ample * 0.75 * t.m, 135 - 75 * t.n + t.g);
      }
      for (const n of [-0.6, 0, 0.6]) bola(cx + n * cap.r, cap.y, cap.r * 0.55, 120 - 40 * n);   // el cor, perquè no hi quedin forats
      for (const b of barret) {
        const gir = b.b - s * 0.9;       // el barret es cargola cap enfora
        const R = cap.r * (0.75 + 0.42 * Math.cos(gir));
        const dalt = Math.sin(gir);      // -1 a dalt (hi toca la llum), 1 a sota (ombra)
        bola(cx + R * Math.cos(b.a) * 1.22, cap.y + cap.r * 0.45 * dalt + R * 0.18 * Math.sin(b.a), cap.r * b.m,
          145 - 80 * dalt - 30 * Math.cos(b.a) + b.g);
      }
      const px = p.getImageData(0, 0, w, h).data;

      c.fillStyle = getComputedStyle(caixa).backgroundColor;
      c.fillRect(0, 0, W, H);
      const llum = quiet ? 1 : suau(s / 0.9);
      c.fillStyle = '#fff';
      for (const r of raigs) {
        const L = W * 1.1 * llum;
        const [x0, y0] = [cx * cel, cap.y * cel];
        c.beginPath();
        c.moveTo(x0, y0);
        c.lineTo(x0 + Math.cos(r.a - r.o) * L, y0 + Math.sin(r.a - r.o) * L);
        c.lineTo(x0 + Math.cos(r.a + r.o) * L, y0 + Math.sin(r.a + r.o) * L);
        c.fill();
      }
      const blanc = new Path2D();
      const negre = new Path2D();
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4;
          if (px[i + 3] < 128) continue;
          const X = (x + 0.5) * cel;
          const Y = (y + 0.5) * cel;
          blanc.rect(X - cel * 0.55, Y - cel * 0.55, cel * 1.1, cel * 1.1);
          const fosc = Math.max(0, Math.min(1, 1 - px[i] / 255 + GRA[(x * 7 + y * 131) % GRA.length]));
          const r = cel * 0.78 * Math.sqrt(fosc);
          if (r > cel * 0.12) { negre.moveTo(X + r, Y); negre.arc(X, Y, r, 0, 7); }
        }
      }
      c.fill(blanc);
      c.fillStyle = '#0D0D0D';
      c.fill(negre);
    }

    if (quiet) { pinta(5.5); return () => {}; }
    const inici = performance.now();
    pinta(0.05);
    const id = setInterval(() => pinta((performance.now() - inici) / 1000), PAS);
    return () => clearInterval(id);
  };
})();
