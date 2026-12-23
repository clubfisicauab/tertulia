// Els canvis d'una sessió compartida: comparar dues versions, treure'n els canvis i aplicar-los. El fan
// servir el navegador (compartit.js) i el servidor (eines/sales.mjs), que han d'arribar al mateix lloc.
//
// La sessió és un arbre: blocs (seccions) > fitxes > elements, i tot té un id. Una referència diu de què
// es parla: {} la sessió, { s } un bloc, { f } una fitxa (sigui al bloc que sigui), { f, e } un element.
// Canvis:
//   { t: 'camp', on, k, v }          el camp k val v (sense v: s'esborra)
//   { t: 'posa', on, node, despres } node nou dins de «on», darrere de l'id «despres» (null: el primer)
//   { t: 'mou', on, a, despres }     «on» passa a dins de «a», darrere de «despres»
//   { t: 'treu', on }
// Un canvi sobre una cosa que ja no hi és no fa res: treure guanya.
'use strict';
globalThis.CANVIS = (() => {
  const LLISTES = new Set(['seccions', 'fitxes', 'elements']);
  const PROHIBITS = new Set(['id', '__proto__', 'constructor', 'prototype', ...LLISTES]);
  const copia = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
  // Amb les claus ordenades i sense els camps buits d'undefined, dues còpies iguals donen el mateix text.
  const canon = (v) => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x)
    ? Object.fromEntries(Object.keys(x).sort().map((c) => [c, x[c]])) : x));
  const igual = (a, b) => a === b || canon(a) === canon(b);
  const nouId = () => Math.random().toString(36).slice(2, 9);

  const blocs = (doc) => doc.seccions || (doc.seccions = []);
  const fitxesDe = (s) => s.fitxes || (s.fitxes = []);
  function troba(doc, on) {
    if (on.f) {
      for (const s of blocs(doc)) {
        const i = fitxesDe(s).findIndex((f) => f.id === on.f);
        if (i < 0) continue;
        if (!on.e) return { node: s.fitxes[i], llista: s.fitxes, i };
        const l = s.fitxes[i].elements || [];
        const j = l.findIndex((e) => e.id === on.e);
        return j < 0 ? null : { node: l[j], llista: l, i: j };
      }
      return null;
    }
    if (!on.s) return { node: doc };
    const i = blocs(doc).findIndex((s) => s.id === on.s);
    return i < 0 ? null : { node: doc.seccions[i], llista: doc.seccions, i };
  }
  function llistaDe(doc, on) {
    const r = troba(doc, on);
    if (!r) return null;
    if (on.f) return r.node.elements || (r.node.elements = []);
    return on.s ? fitxesDe(r.node) : blocs(doc);
  }

  // ---------- Aplicar ----------
  // Canvia el document al mateix lloc: qui té agafada una fitxa la continua tenint.
  function insereix(llista, node, despres) {
    const i = despres == null ? 0 : llista.findIndex((x) => x.id === despres) + 1;
    llista.splice(despres != null && !i ? llista.length : i, 0, node);
  }
  function aplica(doc, ops) {
    for (const op of ops) {
      if (op.t === 'posa') {
        const llista = llistaDe(doc, op.on);
        if (!llista) continue;
        const ref = op.on.f ? { f: op.on.f, e: op.node.id } : op.on.s ? { f: op.node.id } : { s: op.node.id };
        const jaHiEs = troba(doc, ref);
        let node = copia(op.node);
        if (jaHiEs) {
          jaHiEs.llista.splice(jaHiEs.i, 1);
          for (const k of Object.keys(jaHiEs.node)) delete jaHiEs.node[k];
          node = Object.assign(jaHiEs.node, node);
        }
        insereix(llista, node, op.despres);
        continue;
      }
      const r = troba(doc, op.on);
      if (!r) continue;
      if (op.t === 'camp') {
        if (op.v === undefined) delete r.node[op.k];
        else r.node[op.k] = copia(op.v);
      } else if (op.t === 'treu') {
        r.llista.splice(r.i, 1);
      } else if (op.t === 'mou') {
        const desti = llistaDe(doc, op.a);
        if (!desti) continue;
        r.llista.splice(r.i, 1);
        insereix(desti, r.node, op.despres);
      }
    }
    return doc;
  }

  // ---------- Comparar ----------
  function camps(ops, on, a, b) {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (k === 'id' || LLISTES.has(k) || igual(a[k], b[k])) continue;
      ops.push(b[k] === undefined ? { t: 'camp', on, k } : { t: 'camp', on, k, v: copia(b[k]) });
    }
  }
  // Els que no cal moure: la seqüència més llarga que ja està en ordre. Així, arrossegar una fitxa és un
  // sol canvi i no molesta qui n'està movent d'altres.
  function quiets(abans, ara) {
    const lloc = new Map(abans.map((id, i) => [id, i]));
    const ids = ara.filter((id) => lloc.has(id));
    const llarg = [];
    const previ = [];
    let fi = -1;
    ids.forEach((id, i) => {
      llarg[i] = 1;
      previ[i] = -1;
      for (let j = 0; j < i; j++) if (lloc.get(ids[j]) < lloc.get(id) && llarg[j] >= llarg[i]) { llarg[i] = llarg[j] + 1; previ[i] = j; }
      if (fi < 0 || llarg[i] > llarg[fi]) fi = i;
    });
    const r = new Set();
    for (let i = fi; i >= 0; i = previ[i]) r.add(ids[i]);
    return r;
  }
  // Posa o mou el que calgui perquè la llista «pare» acabi en l'ordre de b. hiEra(id) diu si el node ja
  // era en algun lloc del document; ref(id), com s'hi fa referència.
  function ordre(ops, pare, a, b, hiEra, ref, node) {
    const fixos = quiets(a.map((x) => x.id), b.map((x) => x.id));
    let despres = null;
    for (const x of b) {
      if (!hiEra(x.id)) ops.push({ t: 'posa', on: pare, node: node(x), despres });
      else if (!fixos.has(x.id)) ops.push({ t: 'mou', on: ref(x.id), a: pare, despres });
      despres = x.id;
    }
  }
  const perId = (llista) => new Map((llista || []).map((x) => [x.id, x]));

  // Els canvis que porten de a fins a b.
  function diferencia(a, b) {
    const ops = [];
    const [sa, sb] = [perId(a.seccions), perId(b.seccions)];
    const [fa, fb] = [a, b].map((d) => perId((d.seccions || []).flatMap((s) => s.fitxes || [])));
    camps(ops, {}, a, b);
    ordre(ops, {}, a.seccions || [], b.seccions || [], (id) => sa.has(id), (id) => ({ s: id }), (s) => ({ ...copia(s), fitxes: [] }));
    for (const s of b.seccions || []) {
      const vella = sa.get(s.id);
      if (vella) camps(ops, { s: s.id }, vella, s);
      ordre(ops, { s: s.id }, (vella && vella.fitxes) || [], s.fitxes || [], (id) => fa.has(id), (id) => ({ f: id }), copia);
    }
    for (const [id, f] of fb) {
      const vella = fa.get(id);
      if (vella) ops.push(...diferenciaFitxa(vella, f));
    }
    const blocDe = new Map((a.seccions || []).flatMap((s) => (s.fitxes || []).map((f) => [f.id, s.id])));
    for (const id of fa.keys()) if (!fb.has(id) && sb.has(blocDe.get(id))) ops.push({ t: 'treu', on: { f: id } });
    for (const id of sa.keys()) if (!sb.has(id)) ops.push({ t: 'treu', on: { s: id } });
    return ops;
  }
  // El mateix, amb dues versions d'una sola fitxa.
  function diferenciaFitxa(a, b) {
    const ops = [];
    const f = a.id;
    camps(ops, { f }, a, b);
    const [ea, eb] = [perId(a.elements), perId(b.elements)];
    ordre(ops, { f }, a.elements || [], b.elements || [], (id) => ea.has(id), (id) => ({ f, e: id }), copia);
    for (const [id, e] of eb) if (ea.has(id)) camps(ops, { f, e: id }, ea.get(id), e);
    for (const id of ea.keys()) if (!eb.has(id)) ops.push({ t: 'treu', on: { f, e: id } });
    return ops;
  }

  // Tot ha de tenir un id que no es repeteixi.
  function normalitza(doc) {
    doc.seccions = doc.seccions || [];
    doc.preguntesFinals = doc.preguntesFinals || [];
    const net = (llista, vistos) => {
      for (const x of llista) {
        if (!x.id || vistos.has(x.id)) x.id = nouId();
        vistos.add(x.id);
      }
    };
    net(doc.seccions, new Set());
    const fitxes = new Set();
    for (const s of doc.seccions) {
      net(fitxesDe(s), fitxes);
      for (const f of s.fitxes) if (f.elements) net(f.elements, new Set());
    }
    return doc;
  }

  // El que arriba de la xarxa: torna el primer problema que hi troba, o null.
  function problema(ops) {
    const text = (v) => typeof v === 'string' && v.length > 0 && v.length <= 80;
    const ref = (o) => o && typeof o === 'object' && Object.entries(o).every(([k, v]) => ['s', 'f', 'e'].includes(k) && text(v)) && !(o.e && !o.f);
    if (!Array.isArray(ops)) return 'no és una llista';
    for (const op of ops) {
      if (!op || !ref(op.on)) return 'referència';
      if (op.t === 'camp') { if (!text(op.k) || PROHIBITS.has(op.k)) return `camp ${op.k}`; }
      else if (op.t === 'posa') { if (!op.node || !text(op.node.id) || op.on.e || !(op.despres === null || text(op.despres))) return 'node'; }
      else if (op.t === 'mou') { if (!ref(op.a) || op.a.e || (!op.on.s && !op.on.f) || !(op.despres === null || text(op.despres))) return 'moure'; }
      else if (op.t === 'treu') { if (!op.on.s && !op.on.f) return 'treure'; }
      else return `tipus ${op.t}`;
      // Cada cosa, al seu nivell: un bloc no pot anar dins d'una fitxa.
      if (op.t === 'mou' && (op.on.e ? op.a.f !== op.on.f : op.on.f ? !op.a.s : op.a.s || op.a.f)) return 'moure a un altre nivell';
    }
    return null;
  }

  return { copia, canon, igual, aplica, diferencia, diferenciaFitxa, normalitza, problema };
})();
