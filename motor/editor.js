// Editor de fitxes lliures: ocupa la taula, per sota de la barra. A l'esquerra, el que s'hi pot posar;
// al mig, el llenç; a la dreta, les propietats del que hi ha seleccionat. No sap on es desa res ni
// com s'envia a la pantalla: ho demana a la taula (D, mira «munta»).
'use strict';
window.EDITOR = (() => {
  const { h } = COMU;
  const { AMPLE, ALT, LLETRES, COLORS, CAMPS } = LLENC;
  const MARGE = 4;          // el marge dels cartells: també és una guia
  const PETIT = 2;          // per sota d'això, des del fons de la sala no es llegeix
  const nouId = () => Math.random().toString(36).slice(2, 9);
  const { copia } = CANVIS;

  let biblioDe = null;      // l'estil de la sessió amb què es va triar la biblioteca
  let D = null;             // el que ofereix la taula
  let f = null;             // fitxa oberta; null, si l'editor és tancat
  let sel = [];             // id dels elements seleccionats
  let escrivint = null;     // id del text que s'edita dins del llenç
  let acte = null;          // el que fa el ratolí: moure, estirar, girar, marc, enquadrar
  let enquadrant = null;    // id de la imatge que es mou dins de la seva caixa
  let mitjans = new Map();  // fitxer de la sessió -> com viatja (mira COMU.url)
  // Per desfer: cada pas és la llista de canvis per anar enrere i per tornar endavant, i no una còpia de la
  // fitxa. Així desfer només toca el que s'ha fet aquí, encara que algú altre hi estigui treballant.
  let passos = [];
  let pas = 0;              // quants n'hi ha de fets
  let darrera = null;       // la fitxa tal com era a l'últim pas
  let clauPas = null;       // els canvis seguits d'una mateixa cosa fan un sol pas
  let biblio = null;
  let arrel, llenc, capa, taulell, panell, llistaBib, estat, tempsMini;

  const element = (id) => f.elements.find((e) => e.id === id);
  const triats = () => f.elements.filter((e) => sel.includes(e.id));   // en l'ordre de les capes
  const node = (id) => llenc._nodes.get(id);
  const unitat = () => AMPLE / llenc.clientWidth;      // un píxel de la pantalla, en mides del llenç
  const arrodoneix = (v) => Math.round(v * 100) / 100;

  // La caixa real d'un element: l'alçada dels textos (i l'amplada, si no en tenen) la diu el navegador.
  function caixa(e) {
    const b = { x: e.x, y: e.y, w: e.w, h: e.h, gir: e.gir || 0 };
    if (e.mena === 'text') {
      const n = node(e.id);
      b.w = n.offsetWidth * unitat();
      b.h = n.offsetHeight * unitat();
    }
    return b;
  }

  // ---------- Dibuix ----------
  function pinta() {
    ESTIL.posa(arrel, D.estil());
    LLENC.posaFons(arrel.querySelector('.ll-full'), f.fons);
    LLENC.dibuixa(llenc, f.elements, {
      ctx: D.ctx(f), media: (nom) => COMU.url(mitjans.get(nom)), peca: ESTIL.ruta, buits: true, quiet: escrivint,
    });
    for (const e of f.elements) node(e.id).classList.toggle('fix', !!e.fix);
    LLENC.pintaTemps(llenc, D.temps());
    pintaSeleccio();
  }
  const NANSES = { imatge: ['no', 'n', 'ne', 'e', 'se', 's', 'so', 'o'], text: ['no', 'ne', 'e', 'se', 'so', 'o'], linia: ['e', 'o'] };
  function nansesDe(e) {
    if (e.camp === 'temps') return ['no', 'ne', 'se', 'so'];
    return NANSES[LLENC.esLinia(e) ? 'linia' : e.mena] || NANSES.imatge;
  }
  function pintaSeleccio(guies = []) {
    const u = (v) => `${v}%`;
    const marcs = triats().map((e) => {
      const b = caixa(e);
      const m = h('div', { class: 'll-sel' + (e.fix ? ' fix' : '') });
      Object.assign(m.style, { left: u(b.x), top: u((b.y / ALT) * 100), width: u(b.w), height: u((b.h / ALT) * 100), transform: `rotate(${b.gir}deg)` });
      if (sel.length === 1 && !e.fix && !escrivint) {
        for (const n of nansesDe(e)) m.append(h('span', { class: `ll-nansa n-${n}`, 'data-nansa': n }));
        m.append(h('span', { class: 'll-nansa n-gir', 'data-nansa': 'gir', title: 'Gira (amb Maj, de 15 en 15 graus)' }));
      }
      return m;
    });
    const linies = guies.map(({ eix, v }) => {
      const g = h('div', { class: `ll-guia ${eix}` });
      g.style[eix === 'x' ? 'left' : 'top'] = u(eix === 'x' ? v : (v / ALT) * 100);
      return g;
    });
    if (acte && acte.marc) {
      const m = h('div', { class: 'll-marquesina' });
      const b = acte.marc;
      Object.assign(m.style, { left: u(b.x), top: u((b.y / ALT) * 100), width: u(b.w), height: u((b.h / ALT) * 100) });
      linies.push(m);
    }
    capa.replaceChildren(...marcs, ...linies);
  }

  // ---------- Passos per desfer ----------
  // «fons» hi és sempre: si no, desfer el primer canvi de fons no el trauria.
  const foto = () => copia({ id: f.id, fons: f.fons || '', elements: f.elements });
  const aplica = (fitxa, ops) => CANVIS.aplica({ seccions: [{ id: '-', fitxes: [fitxa] }] }, ops);
  // Després de cada canvi. «clau» diu de què és: escriure deu lletres seguides és un sol pas.
  function fet(clau = null) {
    const ara = foto();
    const endavant = CANVIS.diferenciaFitxa(darrera, ara);
    if (!endavant.length) return;
    const enrere = CANVIS.diferenciaFitxa(ara, darrera);
    darrera = ara;
    if (clau && clau === clauPas && pas === passos.length && pas > 0) {
      const p = passos[pas - 1];
      const mateix = p.endavant.length === endavant.length && endavant.every((o, i) => o.t === 'camp' && p.endavant[i].k === o.k && CANVIS.igual(p.endavant[i].on, o.on));
      p.endavant = mateix ? endavant : [...p.endavant, ...endavant];
      if (!mateix) p.enrere = [...enrere, ...p.enrere];
    } else {
      passos = [...passos.slice(0, pas), { endavant, enrere }].slice(-200);
      pas = passos.length;
    }
    clauPas = clau;
    pintaCap();
    D.canvi(f);
  }
  function fesPas(d) {
    if (escrivint) deixaEscriure();
    const p = passos[d < 0 ? pas - 1 : pas];
    if (!p) return;
    pas += d;
    clauPas = null;
    aplica(f, d < 0 ? p.enrere : p.endavant);
    darrera = foto();
    sel = sel.filter((id) => element(id));
    pinta();
    pintaPanell();
    pintaCap();
    D.canvi(f);
  }
  const desfes = () => fesPas(-1);
  const refes = () => fesPas(1);
  // Algú altre ha canviat la sessió (els canvis ja hi són). També es fan a «darrera»: si no, el proper pas
  // d'aquí els agafaria com a nostres, i desfer-lo els trauria.
  async function arriba(ops) {
    if (!f) return;
    if (!D.existeix(f)) { surt(); D.avis("Algú ha tret la fitxa que estaves editant, o l'ha tornat a l'automàtica.", true); return; }
    aplica(darrera, ops);
    if (escrivint && !element(escrivint)) escrivint = null;
    if (acte && [acte.e, ...(acte.meus || [])].some((e) => e && !f.elements.includes(e))) acte = null;
    sel = sel.filter((id) => element(id));
    await carregaMitjans();
    if (!f) return;
    pinta();
    // El panell només si ha canviat aquesta fitxa: refer-lo sota el ratolí faria perdre el clic.
    if (ops.some((o) => o.on.f === f.id) && !panell.contains(document.activeElement)) pintaPanell();
    pintaCap();
  }
  async function carregaMitjans() {
    for (const nom of LLENC.mitjansDe(f)) if (!mitjans.get(nom)) mitjans.set(nom, await D.mitja(nom));
  }

  function tria(ids) {
    if (escrivint) deixaEscriure();
    sel = ids;
    clauPas = null;
    pintaSeleccio();
    pintaPanell();
  }

  // ---------- Posar i treure elements ----------
  const centre = () => ({ x: AMPLE / 2, y: ALT / 2 });
  function posa(dades, punt = null) {
    const e = { id: nouId(), ...dades };
    f.elements.push(e);
    pinta();
    const b = caixa(e);
    const p = punt || centre();
    e.x = arrodoneix(p.x - b.w / 2);
    e.y = arrodoneix(p.y - b.h / 2);
    pinta();
    fet();
    tria([e.id]);
    return e;
  }
  const midaNatural = (src, video) => new Promise((ok) => {
    const m = document.createElement(video ? 'video' : 'img');
    m.onload = m.onloadedmetadata = () => ok([m.naturalWidth || m.videoWidth || 16, m.naturalHeight || m.videoHeight || 9]);
    m.onerror = () => ok([16, 9]);
    m.src = src;
  });
  const foratA = (punt) => f.elements.slice().reverse().find((e) => {
    if (e.mena !== 'imatge' || e.media || e.peca) return false;
    return punt ? punt.x >= e.x && punt.x <= e.x + e.w && punt.y >= e.y && punt.y <= e.y + e.h : sel.includes(e.id);
  });
  // Una imatge o un vídeo: omple el lloc buit on cau (o el que hi ha seleccionat); si no, va solt.
  async function posaImatge(dades, src, punt) {
    const meva = f;
    const [mw, mh] = await midaNatural(src, dades.mena === 'video');
    if (f !== meva) return null;
    const forat = foratA(punt);
    if (forat) {
      Object.assign(forat, dades);
      pinta();
      fet();
      tria([forat.id]);
      return forat;
    }
    const w = Math.min(38, (42 * mw) / mh);
    return posa({ ...dades, w: arrodoneix(w), h: arrodoneix((w * mh) / mw) }, punt);
  }
  // Un fitxer que ja és a la sessió. L'autor, si se sap, va en un text petit just a sota de la imatge.
  async function afegeixMedia(mena, nom, font, punt = null, origen = undefined) {
    const meva = f;
    const media = await D.mitja(nom);
    if (!media || f !== meva) return;
    mitjans.set(nom, media);
    const e = await posaImatge({ mena, media: nom, ...(origen && { origen }) }, COMU.url(media), punt);
    if (!e || !font) return;
    const t = posa({ mena: 'text', lletra: 'peu', mida: 1.4, w: Math.max(12, e.w), text: font });
    t.x = e.x;
    t.y = arrodoneix(Math.min(e.y + e.h + 0.4, ALT - caixa(t).h - 0.4));
    pinta();
    fet();
    tria([e.id]);
  }
  async function afegeixFitxers(files, punt = null, mes = {}) {
    const meva = f;                                    // desar pot trigar, i mentrestant se'n pot obrir una altra
    if (punt && (punt.x < 0 || punt.x > AMPLE || punt.y < 0 || punt.y > ALT)) punt = null;
    for (const file of files) {
      const mena = file.type.startsWith('image/') ? 'imatge' : file.type.startsWith('video/') ? 'video' : null;
      if (!mena) { D.avis(`${file.name || 'Aquest fitxer'} no és una imatge ni un vídeo.`, true); continue; }
      const nom = await D.desaFitxer(file);
      if (!nom || f !== meva) return;
      await afegeixMedia(mena, nom, mes.font, punt, mes.origen);
    }
  }
  function posaPeca(p, punt) {
    if (p.peca) posaImatge({ mena: 'imatge', peca: p.peca }, p.src, punt);
    else if (p.media) posaImatge({ mena: p.mena, media: p.media }, p.src, punt);
    else afegeixFitxers([p.file], punt);
  }
  const posaText = (text, punt) => posa({ mena: 'text', lletra: 'text', mida: 3, w: 40, text }, punt);

  function elimina() {
    const fora = new Set(sel);
    f.elements = f.elements.filter((e) => !fora.has(e.id));
    pinta();
    fet();
    tria([]);
  }
  function afegeixCopies(llista, d = 2) {
    // Una còpia no és la pregunta de la fitxa: sense «rol», no la substitueix si es torna a l'automàtica.
    const nous = copia(llista).map(({ rol, ...e }) => ({ ...e, id: nouId(), x: e.x + d, y: e.y + d }));
    f.elements.push(...nous);
    pinta();
    fet();
    tria(nous.map((e) => e.id));
  }
  // Ordre: el primer de la llista és el de sota.
  function ordena(on) {
    const meus = triats();
    const altres = f.elements.filter((e) => !meus.includes(e));
    const i = f.elements.indexOf(meus[0]);
    const lloc = { fons: 0, avall: Math.max(0, i - 1), amunt: Math.min(altres.length, i + 1), davant: altres.length }[on];
    altres.splice(lloc, 0, ...meus);
    f.elements = altres;
    pinta();
    fet();
    pintaPanell();
  }

  // ---------- Alinear ----------
  function alinea(on) {
    const meus = triats();
    const b = meus.map((e) => GEOMETRIA.dreta(caixa(e)));
    const r = meus.length > 1 ? GEOMETRIA.uneix(meus.map(caixa)) : { x: 0, y: 0, w: AMPLE, h: ALT };
    meus.forEach((e, i) => {
      const a = b[i];
      if (on === 'esq') e.x += r.x - a.x;
      if (on === 'mig') e.x += r.x + r.w / 2 - a.x - a.w / 2;
      if (on === 'dre') e.x += r.x + r.w - a.x - a.w;
      if (on === 'dalt') e.y += r.y - a.y;
      if (on === 'centre') e.y += r.y + r.h / 2 - a.y - a.h / 2;
      if (on === 'baix') e.y += r.y + r.h - a.y - a.h;
    });
    acabaMoure(meus);
  }
  function reparteix(eix) {
    const mida = eix === 'x' ? 'w' : 'h';
    const meus = triats().map((e) => ({ e, b: GEOMETRIA.dreta(caixa(e)) })).sort((p, q) => p.b[eix] - q.b[eix]);
    const [a, z] = [meus[0].b, meus[meus.length - 1].b];
    const buit = (z[eix] + z[mida] - a[eix] - meus.reduce((t, m) => t + m.b[mida], 0)) / (meus.length - 1);
    let lloc = a[eix];
    for (const { e, b } of meus) { e[eix] += lloc - b[eix]; lloc += b[mida] + buit; }
    acabaMoure(meus.map((m) => m.e));
  }
  function acabaMoure(elements, clau) {
    for (const e of elements) { e.x = arrodoneix(e.x); e.y = arrodoneix(e.y); }
    pinta();
    fet(clau);
  }

  // ---------- Escriure dins del llenç ----------
  function escriu(id) {
    const e = element(id);
    if (!e || e.mena !== 'text' || e.camp) return;
    if (escrivint) deixaEscriure();
    sel = [id];
    escrivint = id;
    const n = node(id);
    n.textContent = e.text || '';
    n.dataset.llista = '';
    try { n.contentEditable = 'plaintext-only'; } catch (err) { n.contentEditable = 'true'; }
    n.classList.add('escrivint');
    n.focus();
    getSelection().selectAllChildren(n);
    pintaSeleccio();
    pintaPanell();
  }
  function deixaEscriure() {
    const e = element(escrivint);
    const n = node(escrivint);
    escrivint = null;
    n.classList.remove('escrivint');
    n.contentEditable = 'false';
    n._clau = null;                                    // cal tornar-lo a construir
    if (!e.text) { f.elements = f.elements.filter((x) => x !== e); sel = []; }
    pinta();
    fet(`text:${e.id}`);
    clauPas = null;
    pintaPanell();
  }

  // ---------- Ratolí i dits ----------
  function punt(ev) {
    const r = llenc.getBoundingClientRect();
    return { x: ((ev.clientX - r.left) / r.width) * AMPLE, y: ((ev.clientY - r.top) / r.height) * ALT };
  }
  const elementsA = (ev) => document.elementsFromPoint(ev.clientX, ev.clientY)
    .map((n) => n.closest('.e')).filter((n, i, l) => n && l.indexOf(n) === i && llenc.contains(n)).map((n) => n.dataset.id);

  function baixa(ev) {
    if (ev.button || !ev.isPrimary) return;            // un segon dit no comença un altre gest
    if (escrivint) {
      if (node(escrivint).contains(ev.target)) return;
      deixaEscriure();
    }
    if (document.activeElement !== document.body) document.activeElement.blur();
    ev.preventDefault();
    const p = punt(ev);
    taulell.setPointerCapture(ev.pointerId);
    const nansa = ev.target.dataset.nansa;
    if (nansa) {
      const e = triats()[0];
      acte = { tipus: nansa === 'gir' ? 'gira' : 'estira', nansa, p, e, abans: copia(e), b: caixa(e) };
      return;
    }
    const sota = elementsA(ev);
    const jaTriat = sota.find((id) => sel.includes(id));
    if (enquadrant && jaTriat !== enquadrant) enquadra(null);
    if (enquadrant) { acte = { tipus: 'enquadra', p, e: element(jaTriat), abans: copia(element(jaTriat)) }; return; }
    if (ev.shiftKey && sota[0]) { tria(sel.includes(sota[0]) ? sel.filter((id) => id !== sota[0]) : [...sel, sota[0]]); return; }
    if (!sota[0]) {
      if (!ev.shiftKey) tria([]);
      acte = { tipus: 'marc', p, abans: [...sel] };
      return;
    }
    if (!jaTriat) tria([sota[0]]);
    const meus = triats().filter((e) => !e.fix);
    // Un clic sense moure's sobre un grup, o sobre una cosa tapada, tria el que es veu a sobre.
    acte = { tipus: 'mou', p, meus, abans: copia(meus), b: GEOMETRIA.uneix(meus.map(caixa)), clic: jaTriat && (sel.length > 1 || sota[0] !== jaTriat) ? sota[0] : null };
  }
  function guiesDe(fora) {
    const g = { x: [0, MARGE, AMPLE / 2, AMPLE - MARGE, AMPLE], y: [0, MARGE, ALT / 2, ALT - MARGE, ALT] };
    for (const e of f.elements) {
      if (fora.includes(e)) continue;
      const b = GEOMETRIA.dreta(caixa(e));
      g.x.push(b.x, b.x + b.w / 2, b.x + b.w);
      g.y.push(b.y, b.y + b.h / 2, b.y + b.h);
    }
    return g;
  }
  function mou(ev) {
    if (!acte) return;
    const p = punt(ev);
    let [dx, dy] = [p.x - acte.p.x, p.y - acte.p.y];
    if (!acte.mogut && Math.hypot(dx, dy) < 3 * unitat()) return;
    acte.mogut = true;
    const llindar = ev.altKey ? 0 : 6 * unitat();
    const guies = [];
    if (acte.tipus === 'mou') {
      if (ev.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
      const g = acte.guies || (acte.guies = guiesDe(acte.meus));
      const { b } = acte;
      const ix = llindar && GEOMETRIA.imant([b.x + dx, b.x + b.w / 2 + dx, b.x + b.w + dx], g.x, llindar);
      const iy = llindar && GEOMETRIA.imant([b.y + dy, b.y + b.h / 2 + dy, b.y + b.h + dy], g.y, llindar);
      if (ix) { dx += ix.d; guies.push({ eix: 'x', v: ix.guia }); }
      if (iy) { dy += iy.d; guies.push({ eix: 'y', v: iy.guia }); }
      acte.meus.forEach((e, i) => { e.x = acte.abans[i].x + dx; e.y = acte.abans[i].y + dy; });
    } else if (acte.tipus === 'estira') {
      estiraElement(dx, dy, ev, llindar, guies);
    } else if (acte.tipus === 'gira') {
      const { b, e } = acte;
      e.gir = GEOMETRIA.angle({ x: b.x + b.w / 2, y: b.y + b.h / 2 }, p, ev.shiftKey);
    } else if (acte.tipus === 'enquadra') {
      const { e, abans } = acte;
      const topa = (v) => Math.round(Math.max(0, Math.min(100, v)));
      e.fx = topa((abans.fx == null ? 50 : abans.fx) - (dx / e.w) * 100);
      e.fy = topa((abans.fy == null ? 50 : abans.fy) - (dy / e.h) * 100);
    } else {
      acte.marc = { x: Math.min(p.x, acte.p.x), y: Math.min(p.y, acte.p.y), w: Math.abs(dx), h: Math.abs(dy) };
      const m = acte.marc;
      const dins = f.elements.filter((e) => {
        if (e.fix) return false;
        const b = GEOMETRIA.dreta(caixa(e));
        return b.x < m.x + m.w && b.x + b.w > m.x && b.y < m.y + m.h && b.y + b.h > m.y;
      }).map((e) => e.id);
      sel = [...new Set([...acte.abans, ...dins])];
    }
    pinta();
    pintaSeleccio(guies);
  }
  function estiraElement(dx, dy, ev, llindar, guies) {
    const { e, abans, b, nansa } = acte;
    const cantonada = nansa.length === 2;
    const proporcio = cantonada && (e.mena !== 'forma' || ev.shiftKey);
    if (!b.gir && !proporcio && llindar) {
      const g = acte.guies || (acte.guies = guiesDe([e]));
      const ix = /[eo]$/.test(nansa) && GEOMETRIA.imant([(nansa.endsWith('e') ? b.x + b.w : b.x) + dx], g.x, llindar);
      const iy = /^[ns]/.test(nansa) && GEOMETRIA.imant([(nansa[0] === 's' ? b.y + b.h : b.y) + dy], g.y, llindar);
      if (ix) { dx += ix.d; guies.push({ eix: 'x', v: ix.guia }); }
      if (iy) { dy += iy.d; guies.push({ eix: 'y', v: iy.guia }); }
    }
    const nova = GEOMETRIA.estira(b, nansa, dx, dy, { proporcio, minim: LLENC.esLinia(e) ? 0.5 : 1 });
    e.x = nova.x;
    e.y = nova.y;
    if (e.mena !== 'text') { e.w = nova.w; e.h = nova.h; return; }
    if (cantonada) {                                   // les cantonades fan la lletra més gran
      const k = nova.w / b.w;
      e.mida = arrodoneix(Math.max(0.5, abans.mida * k));
      if (abans.w != null) e.w = abans.w * k;
    } else {                                           // els costats només canvien on salta la línia
      e.w = nova.w;
      e.y = abans.y;
    }
  }
  function amunt() {
    if (!acte) return;
    const a = acte;
    acte = null;
    if (!a.mogut) {
      if (a.clic) tria([a.clic]);
      pintaSeleccio();
      return;
    }
    for (const e of a.meus || (a.e ? [a.e] : [])) for (const k of ['x', 'y', 'w', 'h']) if (e[k] != null) e[k] = arrodoneix(e[k]);
    pinta();
    if (a.tipus !== 'marc') fet();
    pintaPanell();
  }
  function cancela() {
    if (!acte) return;
    const a = acte;
    acte = null;
    const torna = (e, abans) => { for (const k of Object.keys(e)) delete e[k]; Object.assign(e, abans); };
    if (a.meus) a.meus.forEach((e, i) => torna(e, a.abans[i]));
    else if (a.e) torna(a.e, a.abans);
    pinta();
  }
  function dobleClic(ev) {
    const id = elementsA(ev).find((x) => sel.includes(x)) || elementsA(ev)[0];
    const e = id && element(id);
    if (!e || e.fix) return;
    if (e.mena === 'text') { if (e.camp) panell.querySelector('.ll-camp').classList.add('avisa'); else escriu(id); }
    else if (e.mena === 'imatge' && !e.media && !e.peca) triaFitxer();
    else if (e.mena !== 'forma') enquadra(id);
  }
  function enquadra(id) {
    enquadrant = id;
    taulell.classList.toggle('enquadrant', !!id);
    if (id) tria([id]);
  }

  // ---------- Teclat i porta-retalls (els rep la taula i els passa) ----------
  function tecla(ev) {
    const ctrl = ev.ctrlKey || ev.metaKey;
    const k = ev.key.toLowerCase();
    const enUnCamp = ev.target.closest('input:not([type=checkbox]):not([type=range]):not([type=color]), textarea, select');
    if (ctrl && k === 'enter') { ev.preventDefault(); if (escrivint) deixaEscriure(); D.envia(f); pintaCap(); return; }
    if (escrivint) { if (k === 'escape') { ev.preventDefault(); deixaEscriure(); } return; }
    if (enUnCamp) { if (k === 'escape') ev.target.blur(); return; }
    const mouen = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[k];
    const accions = ctrl ? {
      z: ev.shiftKey ? refes : desfes, y: refes, a: () => tria(f.elements.filter((e) => !e.fix).map((e) => e.id)),
      d: () => afegeixCopies(triats()), ']': () => ordena('amunt'), '[': () => ordena('avall'),
    } : {
      delete: elimina, backspace: elimina, escape: () => { if (acte) cancela(); else if (enquadrant) enquadra(null); else tria([]); },
      f2: () => escriu(sel[0]), f: () => D.cerca(),
      enter: ev.target.closest('button') ? null : () => { const e = element(sel[0]); if (e && e.mena === 'text') escriu(sel[0]); },
    };
    const calSeleccio = ['d', ']', '[', 'delete', 'backspace', 'f2', 'enter'].includes(k);
    if (mouen && !ctrl && sel.length) {
      const d = ev.shiftKey ? 2 : 0.25;
      const meus = triats().filter((e) => !e.fix);
      for (const e of meus) { e.x += mouen[0] * d; e.y += mouen[1] * d; }
      acabaMoure(meus, `mou:${sel.join()}`);
    } else if (accions[k] && (!calSeleccio || sel.length)) accions[k]();
    else return;
    ev.preventDefault();
  }
  const TIPUS_COPIA = 'application/x-llenc+json';
  function copiaSeleccio(ev, retalla) {
    if (escrivint || !sel.length || ev.target.closest('input, textarea')) return;
    ev.preventDefault();
    ev.clipboardData.setData(TIPUS_COPIA, JSON.stringify(triats()));
    ev.clipboardData.setData('text/plain', triats().map((e) => LLENC.textDe(e, D.ctx(f))).filter(Boolean).join('\n'));
    if (retalla) elimina();
  }
  // Torna cert si s'ho queda; si no, ho decideix la taula (enllaços, vídeos de YouTube).
  function enganxa(ev) {
    if (escrivint || (ev.target.closest && ev.target.closest('input, textarea'))) return true;
    const files = [...ev.clipboardData.files];
    const meus = ev.clipboardData.getData(TIPUS_COPIA);
    const text = ev.clipboardData.getData('text/plain').trim();
    if (!meus && !files.length && /^https?:\/\/\S+(\s+\d\S*\s*[-–]\s*\d\S*)?$/.test(text)) return false;
    ev.preventDefault();
    if (meus) enganxaElements(JSON.parse(meus));
    else if (files.length) afegeixFitxers(files);
    else if (text) posaText(text);
    return true;
  }
  async function enganxaElements(llista) {
    for (const nom of LLENC.mitjansDe({ elements: llista })) if (!mitjans.has(nom)) mitjans.set(nom, await D.mitja(nom));
    // A la mateixa fitxa, una mica desplaçats perquè es vegin; en una altra, al mateix lloc.
    afegeixCopies(llista, llista.some((e) => element(e.id)) ? 2 : 0);
  }
  function triaFitxer() {
    const i = h('input', { type: 'file', accept: 'image/*,video/*', multiple: true });
    i.addEventListener('change', () => afegeixFitxers([...i.files]));
    i.click();
  }

  // ---------- Propietats ----------
  // Aplica un canvi a tot el que hi ha seleccionat que el pugui tenir.
  function canvia(quins, fn, clau) {
    for (const e of quins) fn(e);
    pinta();
    fet(clau && `${clau}:${sel.join()}`);
  }
  const boto = (text, onclick, opcions = {}) => h('button', { type: 'button', class: 'boto petit', onclick, ...opcions }, text);
  const commuta = (text, actiu, onclick, nom) => boto(text, onclick, { 'aria-pressed': String(!!actiu), class: 'boto petit' + (actiu ? ' actiu' : ''), title: nom, 'aria-label': nom });
  function fila(nom, ...kids) { return h('div', { class: 'll-fila', role: 'group', 'aria-label': nom }, [h('span', { class: 'll-nom' }, nom), ...kids]); }
  function numero(nom, quins, clau, defecte, { min, max, step }) {
    const v = quins[0][clau];
    return fila(nom, h('input', {
      type: 'number', min, max, step, value: v == null ? defecte : v, 'aria-label': nom,
      oninput: (ev) => { const n = Number(ev.target.value); if (ev.target.value && n >= min && n <= max) canvia(quins, (e) => { e[clau] = n; }, clau); },
    }));
  }
  function desplegable(nom, quins, clau, opcions, defecte) {
    const s = h('select', { 'aria-label': nom, onchange: (ev) => { canvia(quins, (e) => { e[clau] = ev.target.value || undefined; }); pintaPanell(); } },
      opcions.map(([v, n]) => h('option', { value: v }, n)));
    s.value = quins[0][clau] == null ? defecte : quins[0][clau];
    return fila(nom, s);
  }
  // Una mostra per color: primer els de l'estil (que canvien amb el fons), després els de la biblioteca i
  // els que ja surten a la fitxa. Els que es veurien iguals no es repeteixen.
  function paleta(nom, actual, posaColor, { cap = false, fons = false } = {}) {
    const vistos = new Set();
    const nou = (css) => { const c = css.trim().toUpperCase(); return !vistos.has(c) && vistos.add(c); };
    const mostra = (valor, titol, css, classe = '') => h('button', {
      type: 'button', class: `ll-color ${classe}${(actual || '') === valor ? ' actiu' : ''}`, style: `--c:${css}`,
      title: titol, 'aria-label': `${nom}: ${titol}`, 'aria-pressed': String((actual || '') === valor),
      onclick: () => { posaColor(valor || undefined); pintaPanell(); },
    });
    const varDe = (node, v) => getComputedStyle(node).getPropertyValue(v);
    const deLEstil = fons
      ? (ESTIL.de(D.estil()).fons || []).map(([v, n]) => { const m = mostra(v, n, 'var(--p-fons)', `fons-${v}`); arrel.append(m); nou(varDe(m, '--p-fons')); m.remove(); return m; })
      : Object.entries(COLORS).filter(([, [, css]]) => nou(varDe(llenc, css.slice(4, -1)))).map(([v, [n, css]]) => mostra(v, `${n} (de l'estil)`, css));
    const deLaFitxa = f.elements.flatMap((e) => [e.color, e.farcit, e.vora]).concat(f.fons).filter((c) => c && c[0] === '#');
    const altres = [...(ESTIL.de(D.estil()).colors || []), ...(biblio ? biblio.colors : []), ...deLaFitxa].filter(nou);
    const lliure = h('input', { type: 'color', value: actual && actual[0] === '#' ? actual : '#000000' });
    lliure.addEventListener('input', () => posaColor(lliure.value.toUpperCase()));
    lliure.addEventListener('change', () => pintaPanell());
    return fila(nom, h('div', { class: 'll-colors' }, [
      cap && mostra('', 'Cap', 'transparent', 'cap'), ...deLEstil, ...altres.map((c) => mostra(c, c, c)),
      h('label', { class: 'll-altre' }, ['Altre', lliure]),
    ]));
  }

  function propietatsText(textos) {
    const e = textos[0];
    const l = LLENC.lletra(e.lletra);
    const un = textos.length === 1;
    const camp = un && e.camp;
    const lletres = [...Object.entries(LLETRES).map(([v, x]) => [v, x.nom]), ...D.lletres().map((x) => [x.nom, x.nom])];
    const pesActual = e.pes || l.pes;
    const cursiva = e.cursiva == null ? !!l.cursiva : e.cursiva;
    return [
      camp && h('div', { class: 'll-camp' }, [
        h('p', null, `Es posa sol: ${CAMPS[e.camp][0].toLowerCase()}.`),
        camp !== 'temps' && boto("Escriu-hi un altre text", () => {
          e.text = LLENC.textDe(e, D.ctx(f));
          delete e.camp;
          pinta();
          fet();
          escriu(e.id);
        }),
      ]),
      un && !camp && !escrivint && boto('Edita el text', () => escriu(e.id), { title: 'Doble clic o Enter' }),
      desplegable('Lletra', textos, 'lletra', lletres, 'text'),
      numero('Mida', textos, 'mida', 3, { min: 0.5, max: 60, step: 0.1 }),
      textos.some((x) => x.mida < PETIT) && h('p', { class: 'll-avis' }, 'Des del fons de la sala costarà de llegir. Millor 2 o més.'),
      fila('Estil', h('div', { class: 'll-grup' }, [
        commuta('N', pesActual >= 700, () => { const pes = pesActual >= 700 ? 400 : 800; canvia(textos, (x) => { x.pes = pes; }); pintaPanell(); }, 'Negreta'),
        commuta('C', cursiva, () => { canvia(textos, (x) => { x.cursiva = !cursiva; }); pintaPanell(); }, 'Cursiva'),
        ...[['left', "A l'esquerra"], ['center', 'Al mig'], ['right', 'A la dreta']].map(([v, n]) =>
          commuta(icona(`text-${v}`), (e.alinea || 'left') === v, () => { canvia(textos, (x) => { x.alinea = v; }); pintaPanell(); }, n)),
      ])),
      paleta('Color', e.color || l.color, (c) => canvia(textos, (x) => { x.color = c; }, 'color')),
      paleta('Fons del text', e.farcit, (c) => canvia(textos, (x) => { x.farcit = c; }, 'farcit'), { cap: true }),
      camp !== 'temps' && desplegable('Llista', textos, 'llista', [['', 'No'], ['numeros', 'Amb números'], ['punts', 'Amb punts']], ''),
      e.llista && numero('Columnes', textos, 'columnes', 1, { min: 1, max: 3, step: 1 }),
      camp !== 'temps' && numero('Interlínia', textos, 'interlinia', l.interlinia, { min: 0.8, max: 2.5, step: 0.05 }),
    ];
  }
  function propietatsImatge(e) {
    const teFont = e.media || e.peca;
    return [
      !teFont && boto('Tria una imatge o un vídeo', triaFitxer),
      teFont && h('div', { class: 'll-grup' }, [
        boto('Mou-la dins del marc', () => enquadra(e.id), { title: 'Doble clic. Acaba amb Esc.' }),
        boto('Sencera', async () => {
          const m = node(e.id).firstElementChild;
          const [mw, mh] = [m.naturalWidth || m.videoWidth, m.naturalHeight || m.videoHeight];
          if (mw) canvia([e], () => { e.h = arrodoneix((e.w * mh) / mw); delete e.fx; delete e.fy; });
        }, { title: 'Torna a la proporció original, sense retallar res' }),
        boto('De fons', () => {
          Object.assign(e, { x: 0, y: 0, w: AMPLE, h: ALT, gir: 0, fix: true });
          ordena('fons');
        }, { title: 'Omple tota la fitxa, a sota de tot, i queda fixada' }),
      ]),
      e.mena === 'imatge' && teFont && desplegable('Efecte', [e], 'efecte', [['', 'Cap'], ['bn', 'Blanc i negre'], ['impres', 'Imprès sobre el fons']], ''),
    ];
  }
  function propietatsVora(quins, linia) {
    const defecte = linia ? 0.3 : 0;
    return [
      paleta(linia ? 'Color' : 'Vora', quins[0].vora || 'text', (c) => canvia(quins, (e) => { e.vora = c; if (!linia && !e.gruix) e.gruix = 0.3; }, 'vora')),
      numero(linia ? 'Gruix' : 'Gruix de la vora', quins, 'gruix', defecte, { min: 0, max: 10, step: 0.1 }),
    ];
  }
  const NOM_FORMA = { rect: 'Rectangle', cercle: 'Cercle', linia: 'Línia', fletxa: 'Fletxa', regle: 'Regle del temps' };
  function nomDe(e) {
    if (e.mena === 'text') return e.camp ? CAMPS[e.camp][0] : e.text || 'Text buit';
    if (e.mena === 'forma') return NOM_FORMA[e.forma];
    return ((e.origen && e.origen.cami) || e.media || e.peca || 'Lloc per a una imatge').split('/').pop();
  }

  function pintaPanell() {
    const meus = triats();
    const cos = [];
    if (!meus.length) {
      cos.push(paleta('Fons de la fitxa', f.fons || ((ESTIL.de(D.estil()).fons || [])[0] || [])[0], (c) => { f.fons = c; pinta(); fet('fons'); }, { fons: true }));
    } else {
      const textos = meus.filter((e) => e.mena === 'text');
      const formes = meus.filter((e) => e.mena === 'forma');
      const linies = formes.filter((e) => LLENC.esLinia(e) || e.forma === 'regle');
      const plenes = formes.filter((e) => !linies.includes(e));
      const imatges = meus.filter((e) => e.mena === 'imatge' || e.mena === 'video');
      if (meus.length > 1) cos.push(h('p', { class: 'll-quants' }, `${meus.length} elements seleccionats`));
      if (textos.length) cos.push(...propietatsText(textos));
      if (imatges.length === 1 && meus.length === 1) cos.push(...propietatsImatge(imatges[0]));
      if (plenes.length) cos.push(paleta('Color', plenes[0].farcit, (c) => canvia(plenes, (e) => { e.farcit = c; }, 'farcit'), { cap: true }));
      if (linies.length) cos.push(...propietatsVora(linies, true));
      if (plenes.length || imatges.length) cos.push(...propietatsVora([...plenes, ...imatges], false));
      cos.push(numero('Opacitat', meus, 'opacitat', 100, { min: 5, max: 100, step: 5 }));
      cos.push(fila(meus.length > 1 ? 'Alinea entre ells' : 'Alinea a la fitxa', h('div', { class: 'll-grup' }, [
        ...[['esq', "A l'esquerra"], ['mig', 'Al mig, en horitzontal'], ['dre', 'A la dreta'], ['dalt', 'A dalt'], ['centre', 'Al mig, en vertical'], ['baix', 'A baix']]
          .map(([v, n]) => boto(icona(v), () => alinea(v), { title: n, 'aria-label': n })),
        meus.length > 2 && boto(icona('reparteix-x'), () => reparteix('x'), { title: 'El mateix espai entre tots, en horitzontal', 'aria-label': 'Reparteix en horitzontal' }),
        meus.length > 2 && boto(icona('reparteix-y'), () => reparteix('y'), { title: 'El mateix espai entre tots, en vertical', 'aria-label': 'Reparteix en vertical' }),
      ])));
      cos.push(fila('Ordre', h('div', { class: 'll-grup' }, [
        boto('Al davant', () => ordena('davant')), boto('Endavant', () => ordena('amunt'), { title: 'Ctrl+]' }),
        boto('Endarrere', () => ordena('avall'), { title: 'Ctrl+[' }), boto('Al fons', () => ordena('fons')),
      ])));
      cos.push(h('div', { class: 'll-grup' }, [
        boto('Duplica', () => afegeixCopies(triats()), { title: 'Ctrl+D' }),
        boto(meus[0].fix ? 'Desbloca' : 'Bloca', () => { const fix = !meus[0].fix; canvia(meus, (e) => { e.fix = fix || undefined; }); pintaPanell(); }, { title: "Un element blocat no es mou ni es tria amb el ratolí. El trobaràs a la llista d'elements." }),
        boto('Elimina', elimina, { title: 'Supr', class: 'boto petit perill' }),
      ]));
    }
    cos.push(h('h2', null, 'Elements'));
    if (!f.elements.length) cos.push(h('p', { class: 'll-buit' }, "La fitxa és buida. Posa-hi alguna cosa des de l'esquerra."));
    cos.push(h('ul', { class: 'll-llista' }, f.elements.slice().reverse().map((e) => h('li', null, h('button', {
      type: 'button', 'aria-pressed': String(sel.includes(e.id)), class: sel.includes(e.id) ? 'actiu' : '',
      onclick: (ev) => tria(ev.shiftKey ? [...new Set([...sel, e.id])] : [e.id]),
    }, [h('span', null, nomDe(e)), e.fix && h('span', { class: 'll-fix' }, 'blocat')])))));
    panell.replaceChildren(...cos.filter(Boolean));
  }

  // Icones d'alinear: una línia i dues barres.
  function icona(nom) {
    const dibuixos = {
      esq: 'M2 1v14M5 4h9M5 10h5', mig: 'M8 1v14M3 4.5h10M5 10.5h6', dre: 'M14 1v14M2 4h9M6 10h5',
      dalt: 'M1 2h14M4 5v9M10 5v5', centre: 'M1 8h14M4.5 3v10M10.5 5v6', baix: 'M1 14h14M4 2v9M10 6v5',
      'reparteix-x': 'M2 2v12M8 4v8M14 2v12', 'reparteix-y': 'M2 2h12M4 8h8M2 14h12',
      'text-left': 'M2 3h12M2 8h7M2 13h10', 'text-center': 'M2 3h12M4.5 8h7M3 13h10', 'text-right': 'M2 3h12M7 8h7M4 13h10',
    };
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 16 16');
    s.setAttribute('class', 'll-icona');
    s.innerHTML = `<path d="${dibuixos[nom]}"/>`;
    return s;
  }

  // ---------- Barra de dalt i biblioteca ----------
  function pintaCap() {
    arrel.querySelector('.ll-desfes').disabled = pas === 0;
    arrel.querySelector('.ll-refes').disabled = pas >= passos.length;
    pintaEstat();
  }
  function pintaEstat() {
    const text = { no: '', igual: 'El públic la veu així', vella: 'El públic encara veu la versió d\'abans' }[D.enPantalla(f)];
    if (estat.textContent !== text) estat.textContent = text;
  }
  // La taula ho crida quatre vegades per segon.
  function pintaTemps() {
    const t = D.temps();
    LLENC.pintaTemps(llenc, t);
    LLENC.pintaTemps(tempsMini, t);
    pintaEstat();                                      // Repòs i Negre són a la barra de la taula
  }

  function pintaBiblioteca(bib) {
    const peca = (p) => h('button', {
      type: 'button', class: 'll-peca', title: p.nom, 'aria-label': `Posa ${p.nom}`, draggable: 'true',
      onclick: () => posaPeca(p),
      ondragstart: (ev) => { arrossegada = p; ev.dataTransfer.setData('application/x-peca', p.nom); ev.dataTransfer.effectAllowed = 'copy'; },
      ondragend: () => { arrossegada = null; },
    }, p.mena === 'video' ? h('video', { src: p.src, preload: 'metadata' }) : h('img', { src: p.src, alt: '', loading: 'lazy', draggable: 'false' }));
    llistaBib.replaceChildren(
      ...bib.grups.flatMap((g) => [h('h3', null, g.nom), h('div', { class: 'll-peces' }, g.peces.map(peca))]),
      ...(bib.lletres.length ? [h('h3', null, 'Lletres'), h('div', { class: 'll-grup' }, bib.lletres.map((l) => boto(l.nom, () => posaLletra(l))))] : []),
      ...(bib.colors.length ? [h('p', { class: 'll-buit' }, 'Els seus colors són a les paletes de la dreta.')] : []),
      ...(!bib.grups.length && !bib.lletres.length ? [h('p', { class: 'll-buit' }, 'Aquí no hi ha cap imatge.')] : []),
    );
  }
  let arrossegada = null;
  async function posaLletra(l) {
    const nom = await D.afegeixLletra(l.nom, l.file);
    if (!nom) return;
    const textos = f ? triats().filter((e) => e.mena === 'text') : [];
    if (textos.length) canvia(textos, (e) => { e.lletra = nom; });
    else D.avis(`${nom} ja surt al desplegable «Lletra» dels textos.`);
    pintaPanell();
  }
  async function pintaOrigens(actual) {
    const s = arrel.querySelector('.ll-origen');
    const carpetes = await BIBLIOTECA.recordades();
    s.replaceChildren(
      h('option', { value: 'sessio' }, "Fitxers d'aquesta sessió"),
      ...ESTIL.llista().filter(([id]) => ESTIL.de(id).biblioteca).map(([id, nom]) => h('option', { value: `estil:${id}` }, nom)),
      ...carpetes.map((c, i) => h('option', { value: String(i) }, c.name)),
    );
    if (actual != null) s.value = actual;
    s.onchange = () => canviaOrigen(/^\d+$/.test(s.value) ? carpetes[Number(s.value)] : s.value);
  }
  async function canviaOrigen(o) {
    try {
      if (/^estil:/.test(o)) biblio = BIBLIOTECA.deEstil(o.slice(6));
      else if (o === 'sessio') biblio = await D.bibliotecaSessio();
      else if (o === 'tria') {
        biblio = await BIBLIOTECA.tria();
        const carpetes = await BIBLIOTECA.recordades();
        await pintaOrigens(String(carpetes.length - 1));
      } else biblio = await BIBLIOTECA.obreRecordada(o);
      pintaBiblioteca(biblio);
      pintaPanell();
    } catch (err) {
      if (err.name !== 'AbortError') D.avis(`No s'ha pogut obrir la carpeta: ${err.message}`, true);
    }
  }

  // ---------- Muntatge ----------
  const POSAR = [
    ['Títol', () => escriu(posa({ mena: 'text', lletra: 'titol', mida: 5, w: 56, text: 'Títol' }).id)],
    ['Text', () => escriu(posa({ mena: 'text', lletra: 'text', mida: 3, w: 40, text: 'Text' }).id)],
    ['Peu', () => escriu(posa({ mena: 'text', lletra: 'peu', mida: 2, w: 30, text: 'Peu' }).id)],
    ['Imatge', triaFitxer, 'Una imatge o un vídeo de l\'ordinador'],
    ['Busca', () => D.cerca(), "Una imatge o un vídeo d'internet o de les altres sessions (tecla F)"],
    ['Rectangle', () => posa({ mena: 'forma', forma: 'rect', w: 24, h: 14, farcit: 'titol' })],
    ['Cercle', () => posa({ mena: 'forma', forma: 'cercle', w: 14, h: 14, farcit: 'titol' })],
    ['Línia', () => posa({ mena: 'forma', forma: 'linia', w: 40, h: 2, gruix: 0.3 })],
    ['Fletxa', () => posa({ mena: 'forma', forma: 'fletxa', w: 24, h: 3, gruix: 0.4 })],
    ['Temps', () => posa({ mena: 'text', camp: 'temps', lletra: 'text', mida: 12, pes: 800 }), 'El temporitzador'],
    ['Regle', () => posa({ mena: 'forma', forma: 'regle', w: 92, h: 3, gruix: 0.3 }), 'Una barra que es buida amb el temporitzador'],
  ];
  function munta(on, deps) {
    D = deps;
    arrel = on;
    const sols = h('select', { 'aria-label': 'Text que es posa sol', onchange: (ev) => {
      const camp = ev.target.value;
      ev.target.value = '';
      posa({ mena: 'text', camp, lletra: camp === 'fig' ? 'peu' : 'text', mida: 2.4, ...(camp === 'preguntes' ? { w: 70, llista: 'numeros' } : {}) });
    } }, [h('option', { value: '' }, 'Text que es posa sol…'), ...Object.entries(CAMPS).filter(([k]) => k !== 'temps').map(([k, [n]]) => h('option', { value: k }, n))]);
    llenc = h('div', { class: 'llenc' });
    capa = h('div', { class: 'll-capa' });
    taulell = h('div', { class: 'll-taulell', onpointerdown: baixa, onpointermove: mou, onpointerup: amunt, onpointercancel: cancela, ondblclick: dobleClic },
      h('div', { class: 'll-full' }, [llenc, capa]));
    taulell.addEventListener('dragover', (ev) => { ev.preventDefault(); });
    taulell.addEventListener('drop', (ev) => {
      if (!arrossegada) return;                        // fitxers de fora: ho porta la taula
      ev.preventDefault();
      ev.stopPropagation();
      posaPeca(arrossegada, punt(ev));
    });
    llenc.addEventListener('input', () => {
      const e = element(escrivint);
      e.text = node(escrivint).innerText.replace(/\n$/, '');
      pintaSeleccio();
      fet(`text:${e.id}`);
    });
    panell = h('aside', { class: 'll-dreta', 'aria-label': 'Propietats' });
    llistaBib = h('div', { class: 'll-biblioteca' });
    estat = h('span', { class: 'll-estat', role: 'status' });
    tempsMini = h('span', { class: 'll-temps', 'aria-label': 'Temporitzador' }, h('span', { class: 'viu-digits' }));
    arrel.replaceChildren(
      h('header', { class: 'll-cap' }, [
        h('button', { type: 'button', class: 'boto', onclick: tanca }, 'Torna al guió'),
        boto('Desfés', desfes, { class: 'boto ll-desfes', title: 'Ctrl+Z' }),
        boto('Refés', refes, { class: 'boto ll-refes', title: 'Ctrl+Y' }),
        tempsMini, estat,
        h('button', { type: 'button', class: 'boto vermell', title: 'Ctrl+Enter', onclick: () => { if (escrivint) deixaEscriure(); D.envia(f); pintaCap(); } }, 'Envia a la pantalla'),
      ]),
      h('aside', { class: 'll-esquerra', 'aria-label': 'Què hi pots posar' }, [
        h('div', { class: 'll-posar' }, POSAR.map(([n, fn, title]) => boto(n, fn, { title }))),
        sols,
        h('h2', null, 'Biblioteca'),
        h('select', { class: 'll-origen', 'aria-label': "D'on surten les imatges" }),
        boto("Obre una carpeta d'estil…", () => canviaOrigen('tria')),
        llistaBib,
      ]),
      taulell, panell,
    );
    document.fonts.addEventListener('loadingdone', () => { if (f) pintaSeleccio(); });
    new ResizeObserver(() => { if (f) pintaSeleccio(); }).observe(taulell);
    document.addEventListener('copy', (ev) => { if (f) copiaSeleccio(ev, false); });
    document.addEventListener('cut', (ev) => { if (f) copiaSeleccio(ev, true); });
  }

  async function obre(fitxa) {
    mitjans = new Map();
    for (const nom of LLENC.mitjansDe(fitxa)) mitjans.set(nom, await D.mitja(nom));
    f = fitxa;
    f.elements = f.elements || [];
    [sel, escrivint, acte, pas, clauPas, passos] = [[], null, null, 0, null, []];
    darrera = foto();
    enquadra(null);
    arrel.hidden = false;
    if (biblioDe !== D.estil()) {                      // la primera vegada, o si la sessió és d'un altre estil
      biblioDe = D.estil();
      const id = ESTIL.idDe(biblioDe);
      const origen = ESTIL.de(id).biblioteca ? `estil:${id}` : 'sessio';
      pintaOrigens(origen).then(() => canviaOrigen(origen));
    }
    pinta();
    pintaPanell();
    pintaCap();
    pintaTemps();
    D.haObert();
  }
  function tanca() {
    if (!f) return;
    if (escrivint) deixaEscriure();
    surt();
  }
  function surt() {
    const fitxa = f;
    [f, escrivint, acte] = [null, null, null];
    arrel.hidden = true;
    LLENC.dibuixa(llenc, [], {});                      // atura els vídeos
    D.tanca(fitxa);
  }

  return { munta, obre, tanca, tecla, enganxa, afegeixFitxers, afegeixMedia, punt, pintaTemps, arriba, obert: () => !!f, fitxa: () => f };
})();
