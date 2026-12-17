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
  constructor() { this.nom = 'aquest navegador'; this.tipus = 'navegador'; this.bd = 'tertulia-sessio'; }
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

// Sessió publicada al web, xifrada. El guió i els fitxers es baixen i es desxifren amb la clau del
// codi. El que es canvia en directe (el relator, imatges enganxades...) es desa en aquest dispositiu,
// amb la revisió de la versió publicada de la qual parteix.
class MagatzemXifrat {
  constructor(clau, info) {
    this.clau = clau;
    this.info = info;           // { id, titol, etiqueta, data, fitxer, revisio }
    this.nom = info.titol;
    this.tipus = 'web';
    this.bd = 'tertulia-web';
    this.prefix = `${info.id}/`;
    this.mediaPublicada = {};
  }
  async llegeixSessio() {
    const r = await fetch(this.info.fitxer);
    if (!r.ok) throw new Error(`no s'ha pogut baixar la sessió (${r.status})`);
    const publicada = JSON.parse(await XIFRAT.text(this.clau, await r.arrayBuffer()));
    this.mediaPublicada = publicada._media || {};
    delete publicada._media;
    const local = await BD.get(this.bd, this.prefix + 'sessio');
    if (!local) return publicada;
    if (local.base === this.info.revisio) return local.sessio;
    const nova = confirm("Hi ha una versió nova del guió d'aquesta sessió.\n\nD'acord: fes servir la nova (es perden els canvis fets en aquest dispositiu).\nCancel·la: continua amb la d'aquest dispositiu.");
    if (nova) return publicada;
    await BD.put(this.bd, this.prefix + 'sessio', { base: this.info.revisio, sessio: local.sessio });
    return local.sessio;
  }
  desaSessio(s) {
    return BD.put(this.bd, this.prefix + 'sessio', { base: this.info.revisio, sessio: JSON.parse(JSON.stringify(s)) });
  }
  escriu(nom, contingut) { return BD.put(this.bd, this.prefix + 'text/' + nom, contingut); }
  async llegeixMedia(nom) {
    const local = await BD.get(this.bd, this.prefix + 'media/' + nom);
    if (local) return local;
    const m = this.mediaPublicada[nom];
    if (!m) throw new Error('No hi és');
    const r = await fetch(m.f);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const buf = await XIFRAT.desxifra(this.clau, await r.arrayBuffer());
    return new File([buf], nom, { type: m.type, lastModified: 0 });
  }
  desaMedia(nom, blob) { return BD.put(this.bd, this.prefix + 'media/' + nom, blob); }
  async existeixMedia(nom) {
    return !!this.mediaPublicada[nom] || !!(await BD.get(this.bd, this.prefix + 'media/' + nom));
  }
  // Desa l'app i tots els fitxers de la sessió a la còpia de sw.js (mateix nom de memòria), des de la
  // pàgina mateixa: no cal esperar que sw.js ja controli la pàgina. Torna quants no s'han pogut desar.
  async precarrega(progres) {
    if (!('caches' in window)) return -1;
    const cache = await caches.open('tertulia-v1');
    let app = [];
    try { app = await (await fetch('app-fitxers.json', { cache: 'no-cache' })).json(); } catch (e) { /* sense llista */ }
    const fitxers = [...app, this.info.fitxer, 'd/index.bin', ...Object.values(this.mediaPublicada).map((m) => m.f)];
    let n = 0;
    let errors = 0;
    for (const f of fitxers) {
      try { await cache.add(new Request(f, { cache: 'reload' })); } catch (e) { errors++; }
      progres(++n, fitxers.length, errors);
    }
    return errors;
  }
}
