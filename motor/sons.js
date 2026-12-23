// Sons del temporitzador, fets amb Web Audio: no hi ha cap fitxer, funcionen sense internet.
// Els toca la taula de control (sempre hi ha hagut un clic, i el navegador la deixa sonar).
// El tic-tac i l'alarma es programen amb antelació al rellotge de l'àudio: així sonen a l'hora
// encara que qui porta la taula estigui en una altra pestanya buscant una imatge.
'use strict';
window.SONS = (() => {
  let ac = null;
  let general = null;     // volum general
  let volum = 0.7;
  let feina = null;       // el que hi ha programat: { bus, fi, finsA }
  let torn = 0;

  function obre() {
    if (!ac) {
      ac = new AudioContext();
      const limit = ac.createDynamicsCompressor();
      general = ac.createGain();
      general.gain.value = volum;
      general.connect(limit).connect(ac.destination);
    }
    return ac;
  }

  // Un to amb atac i caiguda. La base de totes les campanes.
  function to(c, desti, t, { f, f2, g, atac = 0.004, cau, tipus = 'sine' }) {
    const o = c.createOscillator();
    const v = c.createGain();
    o.type = tipus;
    o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + cau);
    v.gain.setValueAtTime(0.0001, t);
    v.gain.exponentialRampToValueAtTime(g, t + atac);
    v.gain.exponentialRampToValueAtTime(0.0001, t + atac + cau);
    o.connect(v).connect(desti);
    o.start(t);
    o.stop(t + atac + cau + 0.05);
  }
  const campana = (c, d, t, f, g, cau) =>
    [[1, 1, 1], [2, 0.5, 0.7], [2.4, 0.28, 0.5], [3.01, 0.2, 0.4], [4.5, 0.1, 0.22]]
      .forEach(([m, a, k]) => to(c, d, t, { f: f * m, g: g * a, cau: cau * k }));

  const FETS = {
    bol(c, d, t) {
      [[1, 0.5, 7], [1.006, 0.4, 7], [2.71, 0.2, 4.5], [2.73, 0.14, 4.5], [5.1, 0.06, 2.2]]
        .forEach(([m, g, cau]) => to(c, d, t, { f: 196 * m, g, atac: 0.03, cau }));
    },
    campana(c, d, t) { campana(c, d, t, 523, 0.45, 4.5); },
    carillo(c, d, t) {
      [[659, 0], [523, 0.55], [587, 1.1], [392, 1.65]].forEach(([f, s]) => campana(c, d, t + s, f, 0.32, 3));
    },
    gong(c, d, t) {
      [[1, 0.6, 6], [1.48, 0.3, 5], [1.98, 0.28, 4], [2.63, 0.2, 3.2], [3.4, 0.12, 2.2], [4.77, 0.07, 1.4]]
        .forEach(([m, g, cau]) => to(c, d, t, { f: 87 * m, g, atac: 0.02 * m, cau }));
    },
    explosio(c, d, t) {
      const dura = 7;
      const b = c.createBuffer(1, c.sampleRate * dura, c.sampleRate);
      const x = b.getChannelData(0);
      let marro = 0;                         // soroll marró: greu, com un tro
      for (let i = 0; i < x.length; i++) {
        marro = (marro + 0.02 * (Math.random() * 2 - 1)) / 1.02;
        x[i] = marro * 3.2 + (Math.random() * 2 - 1) * 0.12;
      }
      const n = c.createBufferSource();
      const filtre = c.createBiquadFilter();
      const v = c.createGain();
      n.buffer = b;
      filtre.type = 'lowpass';
      filtre.frequency.setValueAtTime(5000, t);
      filtre.frequency.exponentialRampToValueAtTime(420, t + 1.2);
      filtre.frequency.exponentialRampToValueAtTime(90, t + dura);
      v.gain.setValueAtTime(0.0001, t);
      v.gain.exponentialRampToValueAtTime(1, t + 0.03);
      v.gain.exponentialRampToValueAtTime(0.45, t + 0.9);
      v.gain.linearRampToValueAtTime(0.55, t + 1.8);
      v.gain.exponentialRampToValueAtTime(0.0001, t + dura);
      n.connect(filtre).connect(v).connect(d);
      n.start(t);
      to(c, d, t, { f: 70, f2: 28, g: 0.8, atac: 0.02, cau: 3.5 });
    },
  };
  const tic = (c, d, t, tac) => {
    to(c, d, t, { f: tac ? 1150 : 1550, g: 0.07, atac: 0.001, cau: 0.045, tipus: 'triangle' });
    to(c, d, t, { f: tac ? 2700 : 3400, g: 0.03, atac: 0.001, cau: 0.018 });
  };

  function atura() {
    torn++;
    if (feina) feina.bus.disconnect();
    feina = null;
  }

  // Deixa preparats el tic-tac dels últims segons i l'alarma per a l'hora «finsA» (ms).
  async function programa({ finsA, tictac, alarma }) {
    atura();
    const meu = torn;
    const c = obre();
    if (c.state !== 'running') await c.resume();
    if (meu !== torn) return;
    const bus = c.createGain();
    bus.connect(general);
    const queda = (finsA - Date.now()) / 1000;
    const fi = c.currentTime + queda;
    if (tictac) {
      for (let s = 10; s >= 1; s--) if (queda > s - 0.05) tic(c, bus, Math.max(c.currentTime, fi - s), s % 2);
    }
    if (FETS[alarma]) FETS[alarma](c, bus, Math.max(c.currentTime, fi));
    feina = { bus, fi, finsA };
  }

  return {
    ALARMES: [['cap', 'Cap so'], ['bol', 'Bol tibetà'], ['campana', 'Campana'], ['carillo', 'Quatre campanes'], ['gong', 'Gong']],
    FETS, tic,                // exposats per poder-los comprovar a proves/temporitzador.py
    programa, atura,
    // Fa sonar una alarma ara mateix (el botó «Escolta»).
    toca(nom) { return programa({ finsA: Date.now(), tictac: false, alarma: nom }); },
    // Cert si l'alarma d'aquella hora ja ha sonat o està a punt (si l'ordinador s'ha adormit, no).
    haSonat(finsA) { return !!(feina && feina.finsA === finsA && ac.currentTime > feina.fi - 0.5); },
    volum(v) { volum = v; if (general) general.gain.value = v; },
  };
})();
