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

// Sessió publicada al web, xifrada. El guió i els fitxers es baixen i es desxifren amb la clau del
// codi. El que es canvia en directe (el relator, imatges enganxades...) es desa en aquest dispositiu,
// amb la revisió de la versió publicada de la qual parteix.
class MagatzemXifrat {
  constructor(clau, info, envia) {
    this.clau = clau;
    this.info = info;           // { id, titol, etiqueta, data, fitxer, revisio }
    this.envia = envia || null; // { url, testimoni }: on es poden enviar els canvis (eines/servidor.mjs)
    this.publicada = null;
    this.nom = info.titol;
    this.tipus = 'web';
    this.bd = `${CONFIG.id}-web`;
    this.prefix = `${info.id}/`;
    this.mediaPublicada = {};
  }
  async llegeixSessio() {
    const r = await fetch(this.info.fitxer);
    if (!r.ok) throw new Error(`no s'ha pogut baixar la sessió (${r.status})`);
    const publicada = JSON.parse(await XIFRAT.text(this.clau, await r.arrayBuffer()));
    this.mediaPublicada = publicada._media || {};
    delete publicada._media;
    this.publicada = JSON.parse(JSON.stringify(publicada));
    const local = await BD.get(this.bd, this.prefix + 'sessio');
    if (!local) return publicada;
    // Si un dia es va triar continuar amb la còpia d'aquí sobre una versió vella, ja no se sap de quina
    // versió publicada parteix: en ajuntar-ho no es prendrà res com a esborrat.
    this.baseVella = local.baseVella || null;
    if (local.base === this.info.revisio) return local.sessio;
    const enviat = await BD.get(this.bd, this.prefix + 'enviat').catch(() => null);
    const quan = enviat ? new Date(enviat.quan) : null;
    const estat = !this.envia ? ''
      : quan && enviat.desat >= (local.desat || 0) ? `\n\nEls teus canvis ja es van enviar (${quan.toLocaleDateString('ca')}, ${quan.toLocaleTimeString('ca', { hour: '2-digit', minute: '2-digit' })}).`
        : "\n\nCOMPTE: els teus canvis no s'han enviat. Prem Cancel·la i, després, «Envia els meus canvis».";
    const nova = confirm(`Hi ha una versió nova del guió d'aquesta sessió.\n\nD'acord: fes servir la nova (es perden els canvis fets en aquest dispositiu).\nCancel·la: continua amb la d'aquest dispositiu.${estat}`);
    if (nova) { this.baseVella = null; return publicada; }
    this.baseVella = local.baseVella || local.base || '?';
    await BD.put(this.bd, this.prefix + 'sessio', { ...local, base: this.info.revisio, baseVella: this.baseVella });
    return local.sessio;
  }
  desaSessio(s) {
    return BD.put(this.bd, this.prefix + 'sessio', { base: this.info.revisio, baseVella: this.baseVella || null, desat: Date.now(), sessio: JSON.parse(JSON.stringify(s)) });
  }
  // Envia la sessió d'aquest dispositiu i els fitxers afegits aquí a eines/servidor.mjs. Primer els
  // fitxers, un per petició; l'últim, el guió, que tanca l'enviament. progres(fet, total).
  async enviaCanvis(nom, dispositiu, progres) {
    if (!this.envia) throw new Error('aquesta publicació no té on enviar');
    const local = await BD.get(this.bd, this.prefix + 'sessio');
    if (!local) throw new Error('no hi ha cap canvi fet en aquest dispositiu');
    const capcal = { 'x-testimoni': this.envia.testimoni };
    const id = [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, '0')).join('');
    const base = `${this.envia.url}/e/${id}`;
    const pujaUn = async (url, cos, tipus) => {
      let r;
      try {
        r = await fetch(url, { method: 'PUT', headers: { ...capcal, 'content-type': tipus }, body: cos });
      } catch (e) {
        throw new Error("no s'ha pogut connectar amb l'ordinador que rep els canvis (potser està apagat)");
      }
      if (!r.ok) throw new Error(`el servidor ha respost ${r.status}`);
      return r.json();
    };
    const prefixMedia = this.prefix + 'media/';
    const claus = await BD.claus(this.bd, prefixMedia);
    const textos = {};
    for (const k of await BD.claus(this.bd, this.prefix + 'text/')) textos[k.slice((this.prefix + 'text/').length)] = await BD.get(this.bd, k);
    const total = claus.length + 1;
    let fet = 0;
    progres(fet, total);
    for (const k of claus) {
      const blob = await BD.get(this.bd, k);
      await pujaUn(`${base}/media/${encodeURIComponent(k.slice(prefixMedia.length))}`, blob, blob.type || 'application/octet-stream');
      progres(++fet, total);
    }
    const r = await pujaUn(`${base}/sessio`, JSON.stringify({
      format: 1,
      nom,
      dispositiu,
      sessioId: this.info.id,
      base: local.baseVella || local.base,
      baseSessio: !local.baseVella && local.base === this.info.revisio ? this.publicada : null,
      sessio: local.sessio,
      media: claus.map((k) => k.slice(prefixMedia.length)),
      textos,
      enviat: new Date().toISOString(),
    }), 'application/json');
    progres(++fet, total);
    await BD.put(this.bd, this.prefix + 'enviat', { quan: Date.now(), desat: local.desat || Date.now() });
    return r;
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
    const cache = await caches.open(`${CONFIG.id}-v1`);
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
