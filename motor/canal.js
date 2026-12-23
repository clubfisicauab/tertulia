// Una connexió amb el servidor que es queda oberta i es torna a obrir sola: rep una línia de JSON per
// missatge. La fan servir la taula (compartit.js) i la pantalla d'un altre ordinador (remot.js).
'use strict';
globalThis.Canal = class {
  // adreca; capcal(): les capçaleres; en(missatge); enTall(); enRebuig(estat): cert si no cal tornar-ho a provar.
  constructor({ adreca, capcal, en, enTall, enRebuig }) {
    Object.assign(this, { adreca, capcal, en, enTall, enRebuig, actiu: true, desfas: 0 });
    this.volta();
  }
  async volta() {
    let espera = 500;
    while (this.actiu) {
      const tall = this.tall = new AbortController();
      let vigila;
      // El servidor diu alguna cosa cada 20 segons. Si calla, la connexió és morta encara que ho sembli.
      const viva = () => { clearTimeout(vigila); vigila = setTimeout(() => tall.abort(), 45000); };
      let primera = true;
      try {
        viva();
        const r = await fetch(this.adreca, { headers: this.capcal(), signal: tall.signal, cache: 'no-store' });
        if (!r.ok) {
          if (this.enRebuig && this.enRebuig(r.status)) this.actiu = false;
          throw new Error(`HTTP ${r.status}`);
        }
        const lector = r.body.getReader();
        const text = new TextDecoder();
        let resta = '';
        for (;;) {
          const { value, done } = await lector.read();
          if (done) break;
          viva();
          const linies = (resta + text.decode(value, { stream: true })).split('\n');
          resta = linies.pop();
          for (const l of linies) {
            if (!l) continue;
            const m = JSON.parse(l);
            if (m.ara) { this.posaHora(m.ara, primera); primera = false; }
            if (m.t !== 'batec') this.en(m);
          }
          espera = 500;
        }
      } catch (e) { /* sense connexió: es torna a provar */ }
      clearTimeout(vigila);
      if (!this.actiu) return;
      this.enTall();
      await new Promise((ok) => { this.desperta = ok; setTimeout(ok, espera * (0.7 + Math.random() * 0.6)); });
      espera = Math.min(espera * 2, 15000);
    }
  }
  // Quant va avançat el rellotge del servidor respecte del d'aquí (ms). Cada missatge arriba una mica tard:
  // el que ha trigat menys és el que dona l'hora més bona.
  posaHora(ara, nova) {
    const d = ara - Date.now();
    this.desfas = nova ? d : Math.max(this.desfas, d);
  }
  // Ha tornat la xarxa: no cal esperar el proper intent.
  torna() { if (this.desperta) this.desperta(); }
  talla() { this.tall.abort(); }
  tanca() { this.actiu = false; this.tall.abort(); this.torna(); }
};
