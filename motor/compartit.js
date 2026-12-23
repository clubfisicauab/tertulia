// Manté una sessió igual a tots els ordinadors que la tenen oberta. Rep els canvis dels altres per una
// connexió que es queda oberta i envia els d'aquí. No sap res de la pàgina: avisa amb les funcions de D.
//
// Hi ha dues còpies: «local», la que s'edita, i «acord», l'última que ha dit el servidor. El que falta per
// enviar és sempre la diferència entre totes dues, i per això no cal que cada botó digui què ha canviat, ni
// es perd res si la connexió cau a mig camí. Quan arriba un canvi d'un altre, s'aplica a l'acord i, a sobre,
// s'hi torna a posar el que és nostre i encara no està confirmat.
'use strict';
globalThis.Compartit = class {
  // D: { url, testimoni, sessio, nom, clau, local, acord, enCanvi(ops), enEstat(estat), enMedia(noms),
  //      enGent({ gent, porten, obert, pantalles, sona }), enHola(m, haviaPendent),
  //      enMoment({ part, valor, nom }), enNegat(m), enOrdre(m), fitxer(nom) -> Blob o null }.
  // Estats: 'connectant', 'dins', 'enviant', 'fora'. La «clau» és d'aquesta pestanya i sobreviu a una recàrrega;
  // «client» és nou cada vegada.
  constructor(D) {
    this.D = D;
    this.local = D.local;
    this.acord = CANVIS.copia(D.acord);
    this.client = [...crypto.getRandomValues(new Uint8Array(9))].map((b) => b.toString(16).padStart(2, '0')).join('');
    this.base = `${D.url}/s/${encodeURIComponent(D.sessio)}`;
    this.capcal = { 'x-testimoni': D.testimoni };
    this.rev = -1;
    this.vol = null;            // el lot enviat que encara no està confirmat
    this.lots = 0;
    this.media = new Set();     // el que té el servidor
    this.pujant = false;
    this.fallits = new Set();   // el que el servidor no ha volgut: no s'hi torna fins a la propera connexió
    this.actiu = true;
    this.presencia = { nom: D.nom, clau: D.clau, fitxa: null, edita: false, projecta: false };
    this.parts = { pantalla: { num: 0, vol: null, pendent: null }, temps: { num: 0, vol: null, pendent: null } };
    this.estat('connectant');
    this.canal = new Canal({
      adreca: `${this.base}/canvis?client=${this.client}`,
      capcal: () => ({ ...this.capcal, 'x-nom': encodeURIComponent(this.presencia.nom), 'x-clau': this.presencia.clau }),
      en: (m) => this.rep(m),
      enTall: () => this.estat('fora'),
    });
  }
  // Una petició que no es pot perdre pel camí però que, si falla, ja es tornarà a fer.
  async demana(cami, cos) {
    const r = await fetch(`${this.base}/${cami}`, { method: 'POST', headers: { ...this.capcal, 'content-type': 'application/json' }, body: JSON.stringify({ client: this.client, ...cos }) });
    return { ok: r.ok, status: r.status, ...(await r.json().catch(() => ({}))) };
  }
  estat(e) { if (e !== this.ultimEstat) { this.ultimEstat = e; this.D.enEstat(e); } }
  dins() { return this.ultimEstat === 'dins' || this.ultimEstat === 'enviant'; }
  tot() { return this.dins() && !this.vol && !CANVIS.diferencia(this.acord, this.local).length; }

  // Ha tornat la xarxa: no cal esperar el proper intent.
  torna() { this.canal.torna(); }
  tanca() { this.actiu = false; clearTimeout(this.pendent); this.canal.tanca(); }

  rep(m) {
    if (m.t === 'hola') {
      // Si l'últim lot va arribar però no la confirmació, ja compta com a acordat.
      if (this.vol && m.lot >= this.vol.lot) CANVIS.aplica(this.acord, this.vol.ops);
      this.vol = null;
      this.rev = m.rev;
      this.media = new Set(m.media);
      this.fallits.clear();
      this.posaAcord(m.sessio);
      this.estat('dins');
      this.D.enHola(m, this.haviaPendent());
      this.avisaOnSoc();
      this.D.enMedia(m.media);
      this.envia();
      this.puja();
    } else if (m.t === 'canvis') {
      if (m.rev <= this.rev) return;
      if (m.rev !== this.rev + 1) { this.canal.talla(); return; }     // se n'ha perdut algun: es torna a demanar tot
      this.rev = m.rev;
      if (this.vol && m.client === this.client && m.lot === this.vol.lot) {
        CANVIS.aplica(this.acord, m.ops);
        this.vol = null;
        this.D.enAcord();
        this.envia();
      } else {
        this.posaAcord(CANVIS.aplica(CANVIS.copia(this.acord), m.ops));
      }
    } else if (m.t === 'gent') {
      this.D.enGent({ ...m, gent: m.gent.map((p) => ({ ...p, jo: p.client === this.client })) });
    } else if (m.t === 'moment') {
      this.repPart(m);
    } else if (m.t === 'media') {
      this.media.add(m.nom);
      this.D.enMedia([m.nom]);
    } else {
      this.D.enOrdre(m);        // el que va de pas: demanar la pantalla, ordres del vídeo...
    }
  }
  posaAcord(nou) {
    const meus = CANVIS.diferencia(this.acord, this.local);
    this.acord = nou;
    const ops = CANVIS.diferencia(this.local, CANVIS.aplica(CANVIS.copia(nou), meus));
    CANVIS.aplica(this.local, ops);
    this.D.enAcord();
    if (ops.length) this.D.enCanvi(ops);
  }

  // ---------- Enviar ----------
  // Alguna cosa ha canviat aquí. S'espera una mica per no enviar cada lletra per separat.
  haCanviat() {
    if (this.pendent) return;
    this.pendent = setTimeout(() => { this.pendent = null; this.envia(); this.puja(); }, 150);
  }
  async envia() {
    if (this.vol || !this.dins()) return;
    const ops = CANVIS.diferencia(this.acord, this.local);
    if (!ops.length) { this.estat('dins'); return; }
    const vol = this.vol = { lot: ++this.lots, ops };
    this.estat('enviant');
    // Si falla per la xarxa, s'insisteix amb el mateix lot (el servidor no l'aplica dues vegades, ni n'accepta un de més vell que l'últim). Si mentrestant
    // es torna a entrar, «hola» ja diu si havia arribat.
    for (let espera = 500; this.vol === vol && this.actiu; espera = Math.min(espera * 2, 8000)) {
      try {
        const r = await this.demana('canvis', vol);
        if (r.ok) return;
        if (r.status === 400) { this.vol = null; this.D.enError(r.error || 'canvi rebutjat'); return; }
      } catch (e) { /* xarxa */ }
      await new Promise((ok) => setTimeout(ok, espera));
    }
  }
  avisaOnSoc(canvis = {}) {
    Object.assign(this.presencia, canvis);
    if (!this.dins()) return;
    this.demana('presencia', this.presencia).catch(() => {});
  }

  // ---------- La pantalla ----------
  // Dues parts que van per separat: 'pantalla' i 'temps'. De cada una només importa l'últim valor: si n'hi ha un
  // de nou mentre se n'envia un altre, els d'entremig no cal que surtin. Un valor deixa d'estar pendent quan torna
  // del servidor, en l'ordre en què l'ha vist tothom; fins llavors, el que arribi dels altres és d'abans.
  posaPart(part, valor, { forca = false } = {}) {
    const p = this.parts[part];
    p.pendent = { valor, forca };
    this.enviaPart(part);
  }
  async enviaPart(part) {
    const p = this.parts[part];
    if (p.vol || !p.pendent || !this.dins()) return;
    const vol = p.vol = { ...p.pendent, num: ++p.num };
    p.pendent = null;
    while (p.vol === vol && this.dins()) {
      const r = await this.demana('moment', { part, ...vol }).catch(() => null);
      if (r && r.status === 409) { p.vol = p.pendent = null; this.D.enNegat(r); return; }
      if (r) return;                                    // ja tornarà per la connexió
      await new Promise((ok) => setTimeout(ok, 700));
    }
  }
  repPart(m) {
    const p = this.parts[m.part];
    if (m.de === this.client) {
      if (p.vol && m.num >= p.vol.num) p.vol = null;
      this.enviaPart(m.part);
    } else if (!p.vol && !p.pendent) this.D.enMoment(m);
  }
  // El que es va fer just quan queia la connexió i no se sap si va arribar.
  haviaPendent() {
    const n = Object.values(this.parts).some((p) => p.vol || p.pendent);
    for (const p of Object.values(this.parts)) p.vol = p.pendent = null;
    return n;
  }

  // ---------- Fitxers ----------
  urlMedia(nom) { return `${this.base}/media/${encodeURIComponent(nom)}`; }
  async baixa(nom) {
    const r = await fetch(this.urlMedia(nom), { headers: this.capcal });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.blob();
  }
  // Puja, d'un en un, els fitxers que surten a la sessió, que són aquí i que el servidor encara no té.
  async puja() {
    if (this.pujant || !this.dins()) return;
    this.pujant = true;
    try {
      const provats = new Set(this.fallits);
      for (;;) {
        const nom = this.D.noms().find((x) => !this.media.has(x) && !provats.has(x));
        if (!nom) break;
        provats.add(nom);
        const blob = await this.D.fitxer(nom);
        if (!blob) continue;
        this.D.enPujada(nom);
        const r = await fetch(this.urlMedia(nom), { method: 'PUT', headers: { ...this.capcal, 'content-type': 'application/octet-stream' }, body: blob });
        if (r.ok) this.media.add(nom);
        else { this.fallits.add(nom); this.D.enError(`no s'ha pogut pujar ${nom} (${r.status})`); }
      }
    } catch (e) { /* xarxa: es torna a provar en tornar a entrar */ }
    this.pujant = false;
    this.D.enPujada(null);
  }
};
