// On es guarda una sessió. Tres opcions amb la mateixa interfície:
// - MagatzemCarpeta: una carpeta de l'ordinador (Chrome i Edge). sessio.json + media/. És la normal.
// - MagatzemNavegador: dins del navegador (IndexedDB), per a qui no té carpeta o fa servir Firefox.
// - MagatzemURL: només lectura, des d'una adreça (?sessio=...). Per a proves i per a demostracions.
'use strict';

const BD = {
  obre(nom) {
    return new Promise((ok, ko) => {
      const r = indexedDB.open(nom, 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => ok(r.result);
      r.onerror = () => ko(r.error);
    });
  },
  async get(nom, clau) {
    const db = await BD.obre(nom);
    return new Promise((ok, ko) => {
      const r = db.transaction('kv').objectStore('kv').get(clau);
      r.onsuccess = () => ok(r.result);
      r.onerror = () => ko(r.error);
    });
  },
  async put(nom, clau, valor) {
    const db = await BD.obre(nom);
    return new Promise((ok, ko) => {
      const tx = db.transaction('kv', 'readwrite');
      tx.objectStore('kv').put(valor, clau);
      tx.oncomplete = () => ok();
      tx.onerror = () => ko(tx.error);
    });
  },
  // Totes les claus que comencen per prefix.
  async claus(nom, prefix) {
    const db = await BD.obre(nom);
    return new Promise((ok, ko) => {
      const r = db.transaction('kv').objectStore('kv').getAllKeys(IDBKeyRange.bound(prefix, prefix + '\uffff'));
      r.onsuccess = () => ok(r.result);
      r.onerror = () => ko(r.error);
    });
  },
};

class MagatzemCarpeta {
  constructor(dir) { this.dir = dir; this.nom = dir.name; this.tipus = 'carpeta'; }

  async llegeixSessio() {
    try {
      const fh = await this.dir.getFileHandle('sessio.json');
      return JSON.parse(await (await fh.getFile()).text());
    } catch (e) {
      if (e.name === 'NotFoundError') return null;
      throw e;
    }
  }
  async desaSessio(s) { await this.escriu('sessio.json', JSON.stringify(s, null, 2)); }
  async escriu(nom, contingut, dir = this.dir) {
    const fh = await dir.getFileHandle(nom, { create: true });
    const w = await fh.createWritable();
    await w.write(contingut);
    await w.close();
  }
  async llegeixMedia(nom) {
    const d = await this.dir.getDirectoryHandle('media');
    return (await d.getFileHandle(nom)).getFile();
  }
  async desaMedia(nom, blob) {
    const d = await this.dir.getDirectoryHandle('media', { create: true });
    await this.escriu(nom, blob, d);
  }
  async existeixMedia(nom) {
    try { await this.llegeixMedia(nom); return true; } catch (e) { return false; }
  }
}

class MagatzemNavegador {
  constructor() { this.nom = 'aquest navegador'; this.tipus = 'navegador'; this.bd = `${CONFIG.id}-sessio`; }
  llegeixSessio() { return BD.get(this.bd, 'sessio'); }
  desaSessio(s) { return BD.put(this.bd, 'sessio', JSON.parse(JSON.stringify(s))); }
  escriu(nom, contingut) { return BD.put(this.bd, 'text/' + nom, contingut); }
  async llegeixMedia(nom) {
    const b = await BD.get(this.bd, 'media/' + nom);
    if (!b) throw new Error('No hi és');
    return b;
  }
  desaMedia(nom, blob) { return BD.put(this.bd, 'media/' + nom, blob); }
  async existeixMedia(nom) { return !!(await BD.get(this.bd, 'media/' + nom)); }
}

class MagatzemURL {
  constructor(base) {
    this.base = base.endsWith('/') ? base : base + '/';
    this.nom = decodeURIComponent(this.base.split('/').filter(Boolean).pop());
    this.tipus = 'url';
    this.memoria = new Map();
  }
  async llegeixSessio() {
    const r = await fetch(this.base + 'sessio.json');
    return r.ok ? r.json() : null;
  }
  async desaSessio() {}
  async escriu() {}
  urlMedia(nom) { return this.memoria.has(nom) ? null : this.base + 'media/' + encodeURIComponent(nom); }
  async llegeixMedia(nom) {
    if (this.memoria.has(nom)) return this.memoria.get(nom);
    throw new Error('Només lectura');
  }
  async desaMedia(nom, blob) { this.memoria.set(nom, blob); }
  async existeixMedia(nom) { return this.memoria.has(nom); }
}

// Sessió publicada al web, xifrada. El guió i els fitxers es baixen i es desxifren amb la clau del codi. Si la
// publicació té servidor (envia), la versió bona és la compartida (compartit.js) i aquí es desa la còpia
// d'aquest dispositiu, per poder treballar sense connexió: la sessió i l'última versió que en sabia el
// servidor (acord). Sense servidor, es desa aquí i prou, amb la revisió publicada de la qual parteix.
class MagatzemXifrat {
  constructor(clau, info, envia) {
    this.clau = clau;
    this.info = info;           // { id, titol, etiqueta, data, fitxer, revisio }
    this.envia = envia || null; // { url, testimoni }: el servidor (eines/servidor.mjs)
    this.acord = null;
    this.nom = info.id;
    this.tipus = 'web';
    this.bd = `${CONFIG.id}-web`;
    this.prefix = `${info.id}/`;
    this.mediaPublicada = {};
  }
  // La versió publicada, xifrada. Una sessió creada a la web encara no en té.
  async llegeixPublicada() {
    if (!this.info.fitxer) return null;
    const r = await fetch(this.info.fitxer);
    if (!r.ok) throw new Error(`no s'ha pogut baixar la sessió (${r.status})`);
    const publicada = JSON.parse(await XIFRAT.text(this.clau, await r.arrayBuffer()));
    this.mediaPublicada = publicada._media || {};
    delete publicada._media;
    return CANVIS.normalitza(publicada);
  }
  delServidor(cami) { return fetch(`${this.envia.url}/s/${this.info.id}/${cami}`, { headers: { 'x-testimoni': this.envia.testimoni } }); }
  async llegeixSessio() {
    const local = await BD.get(this.bd, this.prefix + 'sessio');
    const publicada = await this.llegeixPublicada().catch((e) => { if (local && local.acord) return null; throw e; });
    if (this.envia) {
      if (!publicada && !(local && local.acord)) {
        const r = await this.delServidor('sessio').catch(() => null);
        if (!r || !r.ok) throw new Error("cal connexió per obrir-la la primera vegada en aquest dispositiu");
        const { sessio } = await r.json();
        this.acord = CANVIS.copia(sessio);
        return sessio;
      }
      // Una còpia d'abans que hi hagués servidor es pot aprofitar si se sap de quina versió partia.
      this.acord = (local && (local.acord || (local.base === this.info.revisio && publicada))) || CANVIS.copia(publicada);
      if (local && (local.acord || local.base === this.info.revisio)) return local.sessio;
      if (local) { this.antiga = true; await BD.put(this.bd, this.prefix + 'sessio-antiga', local); }
      return publicada;
    }
    if (!local || local.base === this.info.revisio) return local ? local.sessio : publicada;
    const nova = confirm("Hi ha una versió nova del guió d'aquesta sessió.\n\nD'acord: fes servir la nova (es perden els canvis fets en aquest dispositiu).\nCancel·la: continua amb la d'aquest dispositiu.");
    return nova ? publicada : local.sessio;
  }
  desaSessio(s) {
    return BD.put(this.bd, this.prefix + 'sessio', CANVIS.copia({ base: this.info.revisio, acord: this.acord, desat: Date.now(), sessio: s }));
  }
  escriu(nom, contingut) { return BD.put(this.bd, this.prefix + 'text/' + nom, contingut); }
  async llegeixMedia(nom) {
    const local = await BD.get(this.bd, this.prefix + 'media/' + nom);
    if (local) return local;
    const m = this.mediaPublicada[nom];
    if (!m) return this.baixaCompartida(nom);
    const r = await fetch(m.f);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const buf = await XIFRAT.desxifra(this.clau, await r.arrayBuffer());
    return new File([buf], nom, { type: m.type, lastModified: 0 });
  }
  desaMedia(nom, blob) { return BD.put(this.bd, this.prefix + 'media/' + nom, blob); }
  // Un fitxer que ha posat algú altre: es baixa del servidor i es queda aquí, per quan no hi hagi connexió.
  async baixaCompartida(nom) {
    if (!this.envia) throw new Error('No hi és');
    const r = await this.delServidor(`media/${encodeURIComponent(nom)}`);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const f = new File([await r.blob()], nom, { type: r.headers.get('content-type') || '', lastModified: 0 });
    await this.desaMedia(nom, f);
    return f;
  }
  fitxerLocal(nom) { return BD.get(this.bd, this.prefix + 'media/' + nom).then((b) => b || null); }
  async existeixMedia(nom) {
    return !!this.mediaPublicada[nom] || !!(await BD.get(this.bd, this.prefix + 'media/' + nom));
  }
  // Desa l'app i tots els fitxers de la sessió a la còpia de sw.js (mateix nom de memòria), des de la
  // pàgina mateixa: no cal esperar que sw.js ja controli la pàgina. Els que no són a la versió publicada es baixen
  // del servidor. noms: els que fa servir la sessió. progres(fets, total, errors).
  async precarrega(noms, progres) {
    if (!('caches' in window)) return;
    const cache = await caches.open(`${CONFIG.id}-v1`);
    let app = [];
    try { app = await (await fetch('app-fitxers.json', { cache: 'no-cache' })).json(); } catch (e) { /* sense llista */ }
    const fitxers = [...app, this.info.fitxer, 'd/index.bin', ...Object.values(this.mediaPublicada).map((m) => m.f)].filter(Boolean);
    const falten = [];
    for (const nom of noms) if (!(await this.existeixMedia(nom))) falten.push(nom);
    const total = fitxers.length + falten.length;
    let n = 0;
    let errors = 0;
    for (const f of fitxers) {
      try { await cache.add(new Request(f, { cache: 'reload' })); } catch (e) { errors++; }
      progres(++n, total, errors);
    }
    for (const nom of falten) {
      try { await this.baixaCompartida(nom); } catch (e) { errors++; }
      progres(++n, total, errors);
    }
  }
}
