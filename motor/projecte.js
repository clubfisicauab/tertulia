// Quan la sessió s'ha obert des d'un projecte del Weft: hi posa fitxers de la carpeta i avisa si després canvien.
// La carpeta no es veu mai des d'aquí. Es demana tot al servidor de sessions, i qui el dona és el Weft (eines/pont.mjs).
//
// Una fitxa (o una peça d'una fitxa lliure) feta amb un fitxer del projecte porta origen: { projecte, cami, marca }.
// La sessió se'n queda una còpia, com de qualsevol altra imatge; «marca» diu de quina versió és.
'use strict';
window.PROJECTE = (() => {
  const { h } = COMU;
  const TIPUS = { imatge: 'Imatge', video: 'Vídeo', pdf: 'PDF' };
  const net = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const nomDe = (cami) => cami.split('/').pop();
  let D = null;            // el que li dona la taula: { fitxes(), posa(cami, fes, origen, enviaLa), haCanviat(), desaFitxer, avis, projectant() }
  let P = null;            // { url, pont, sessio, projecte: { id, nom }, torna, casa, usuari, marques }
  let llista = [];
  let actualitzant = false;
  const caixa = document.querySelector('#d-projecte');
  const demana = (cami, opcions) => fetch(`${P.url}/pont${cami}`, { ...opcions, headers: { 'x-pont': P.pont } });

  const peces = () => D.fitxes().flatMap((f) => [f, ...(f.elements || [])]).filter((x) => P && x.origen && x.origen.projecte === P.projecte.id);
  const vella = (x) => { const m = P.marques[x.origen.cami]; return !!m && m !== x.origen.marca; };
  const vells = () => [...new Set(peces().filter(vella).map((x) => x.origen.cami))];
  // El que se'n diu al guió: { text, vella }, o null si no té res a veure amb el projecte.
  function deFitxa(f) {
    const meves = P ? [f, ...(f.elements || [])].filter((x) => x.origen && x.origen.projecte === P.projecte.id) : [];
    if (!meves.length) return null;
    const x = meves.find(vella);
    return x ? { text: `${nomDe(x.origen.cami)} ha canviat`, vella: true } : { text: `Enllaçada a ${nomDe(meves[0].origen.cami)}`, vella: false };
  }

  // ---------- Entrar i sortir ----------
  // Qui és i d'on ve, sense encara obrir res.
  async function qui(url, pont) {
    const r = await fetch(`${url}/pont`, { headers: { 'x-pont': pont }, signal: AbortSignal.timeout(10000) });
    return r.ok ? { url, pont, ...(await r.json()) } : null;
  }
  function entra(p) { P = p; pinta(); D.haCanviat(); }
  function surt() { P = null; llista = []; if (caixa.open) caixa.close(); pinta(); }
  // En tornar a connectar: mentrestant pot haver canviat algun fitxer.
  async function repassa() {
    const era = P;
    const p = era && await qui(era.url, era.pont).catch(() => null);
    if (p && P === era) repMarques({ projecte: p.projecte.id, marques: p.marques });
  }
  function repMarques(m) {
    if (!P || m.projecte !== P.projecte.id) return;
    Object.assign(P.marques, m.marques);
    pinta();
    D.haCanviat();
  }

  // ---------- La barra i l'avís ----------
  function pinta() {
    document.querySelector('#b-projecte').hidden = !P;
    document.querySelector('#activitat').hidden = !!P;
    const cami = document.querySelector('#cami-projecte');
    cami.hidden = !P;
    if (P && cami._de !== P) {
      cami._de = P;
      // Si s'està projectant, marxar d'aquesta pàgina deixaria la pantalla sense ningú que la porti.
      const enllac = (a, props, kids) => h('a', { ...props, href: a, onclick: (e) => { e.currentTarget.target = D.projectant() ? '_blank' : ''; }, rel: 'noopener' }, kids);
      cami.replaceChildren(
        ...(P.casa.adreca ? [
          enllac(P.casa.adreca, { class: 'pr-casa', 'aria-label': `Inici del ${P.casa.nom}` }, [P.casa.logo ? h('img', { src: `data:image/svg+xml,${encodeURIComponent(P.casa.logo)}`, alt: '', width: 28, height: 28 }) : h('span', null, P.casa.nom)]),
          h('nav', { class: 'segment pr-apps', 'aria-label': `Apps del ${P.casa.nom}` }, [enllac(P.casa.adreca, null, 'Projectes'), h('span', { 'aria-current': 'page' }, CONFIG.nom)]),
        ] : []),
        h('span', { class: 'pr-molla' }, ['/ ', P.torna ? enllac(P.torna, null, P.projecte.nom) : P.projecte.nom, ' /']),
      );
    }
    pintaAvis();
  }
  function pintaAvis() {
    const on = document.querySelector('#avis-projecte');
    const canviats = P ? vells() : [];
    const clau = JSON.stringify([canviats, actualitzant]);
    if (on._clau === clau) return;
    on._clau = clau;
    on.hidden = !canviats.length;
    if (!canviats.length) { on.replaceChildren(); return; }
    const una = canviats.length === 1;
    on.replaceChildren(
      h('p', null, una ? [h('b', null, `${nomDe(canviats[0])} ha canviat`), ' al projecte. La fitxa encara té la versió d\'abans.'] : [h('b', null, `${canviats.length} fitxers han canviat`), ` al projecte: ${canviats.map(nomDe).join(', ')}.`]),
      h('button', { type: 'button', class: 'boto primari', disabled: actualitzant, onclick: () => actualitza(canviats) }, actualitzant ? 'Actualitzant…' : una ? 'Actualitza la fitxa' : 'Actualitza-les'),
    );
  }
  // El que veu el públic no canvia fins que es torna a enviar la fitxa.
  async function actualitza(camins) {
    if (actualitzant) return;
    actualitzant = true;
    pintaAvis();
    for (const cami of camins) {
      try {
        const { file, marca } = await baixa(cami);
        const media = await D.desaFitxer(file);
        if (!media || !P) continue;
        for (const x of peces().filter((y) => y.origen.cami === cami)) { x.media = media; x.origen = { ...x.origen, marca }; }
        P.marques[cami] = marca;
      } catch (e) { D.avis(`No s'ha pogut actualitzar ${nomDe(cami)}: ${motiu(e)}.`, true); }
    }
    actualitzant = false;
    pintaAvis();
    D.haCanviat(true);
  }
  function desenllaca(f) {
    for (const x of [f, ...(f.elements || [])]) delete x.origen;
    pintaAvis();
    D.haCanviat(true);
  }

  // ---------- Els fitxers ----------
  const motiu = (e) => (e instanceof TypeError || e.name === 'TimeoutError' ? 'no hi ha connexió amb el projecte' : e.message);
  async function bona(r) {
    if (r.ok) return r;
    throw new Error((await r.json().catch(() => ({}))).error || `error ${r.status}`);
  }
  async function baixa(cami) {
    const r = await bona(await demana(`/fitxer?${new URLSearchParams({ cami })}`));
    const b = await r.blob();
    return { file: new File([b], decodeURIComponent(r.headers.get('x-nom') || nomDe(cami)), { type: b.type }), marca: r.headers.get('x-marca') || '' };
  }
  // Miniatures: només les que es veuen, i no totes alhora.
  const minis = new Map();
  let fent = 0;
  const cua = [];
  function avancaCua() {
    while (fent < 4 && cua.length) {
      const { f, img } = cua.shift();
      fent++;
      demana(`/mini?${new URLSearchParams({ cami: f.cami })}`).then(bona).then((r) => r.blob())
        .then((b) => { const u = URL.createObjectURL(b); minis.set(`${f.cami} ${f.quan}`, u); img.src = u; img.hidden = false; })
        .catch(() => { /* es queda amb el nom del tipus */ })
        .finally(() => { fent--; avancaCua(); });
    }
  }
  const mira = new IntersectionObserver((es) => {
    for (const e of es) if (e.isIntersecting) { mira.unobserve(e.target); cua.push(e.target._mini); }
    avancaCua();
  }, { root: caixa, rootMargin: '200px' });

  function nodeFitxer(f, posades) {
    const img = h('img', { alt: '', hidden: true });
    const desada = minis.get(`${f.cami} ${f.quan}`);
    if (desada) { img.src = desada; img.hidden = false; }
    const marc = h('span', { class: 'c-imatge' }, [h('span', { class: 'pr-tipus' }, TIPUS[f.tipus]), img]);
    if (!desada && f.tipus !== 'video') { marc._mini = { f, img }; mira.observe(marc); }
    const sota = posades.has(f.cami) ? 'Ja és al guió' : f.tipus === 'pdf' ? 'PDF: la primera pàgina' : TIPUS[f.tipus];
    return h('div', { class: 'c-peca' }, h('button', { type: 'button', class: 'c-tria', title: f.cami, onclick: () => tria(f) }, [marc, h('span', { class: 'c-titol' }, nomDe(f.cami)), h('span', { class: 'c-sota' }, sota)]));
  }
  function tria(f) {
    caixa.close();
    const origen = { projecte: P.projecte.id, cami: f.cami, marca: '' };
    D.posa(nomDe(f.cami), async () => { const { file, marca } = await baixa(f.cami); origen.marca = marca; P.marques[f.cami] = marca; return file; },
      // Un gràfic té eixos i números fins a la vora: en làmina, el títol i el «fig. N» no els tapen.
      f.tipus === 'video' ? { origen } : { origen, ajust: 'lamina' });
  }
  function pintaLlista(zona, q) {
    const claus = net(q).split(/\s+/).filter(Boolean);
    const trobats = llista.filter((f) => claus.every((c) => net(f.cami).includes(c)));
    const carpetes = new Map();
    for (const f of trobats) {
      const c = f.cami.includes('/') ? f.cami.slice(0, f.cami.lastIndexOf('/')) : '';
      carpetes.set(c, [...(carpetes.get(c) || []), f]);
    }
    const posades = new Set(peces().map((x) => x.origen.cami));
    zona.replaceChildren(...(trobats.length ? [...carpetes].sort(([a], [b]) => a.localeCompare(b)).map(([c, fs]) => h('section', { class: 'c-grup' }, [
      h('div', { class: 'c-grup-cap' }, h('h3', null, c || P.projecte.nom)),
      h('div', { class: 'c-reixa' }, fs.map((f) => nodeFitxer(f, posades))),
    ])) : [h('p', { class: 'c-estat pr-buit' }, llista.length ? 'Cap fitxer es diu així.' : 'En aquest projecte encara no hi ha cap imatge, vídeo ni PDF.')]));
  }
  async function obre() {
    if (!P) return;
    const zona = h('div', { class: 'c-zona' }, h('p', { class: 'c-estat pr-buit' }, 'Mirant la carpeta…'));
    const camp = h('input', { id: 'pr-filtre', type: 'search', placeholder: 'Escriu part del nom', autocomplete: 'off', oninput: () => pintaLlista(zona, camp.value) });
    caixa.replaceChildren(
      h('div', { class: 'c-cap' }, [h('label', { for: 'pr-filtre' }, 'Afegeix del projecte'), camp, h('button', { type: 'button', class: 'boto', onclick: () => caixa.close() }, 'Tanca')]),
      zona,
      h('div', { class: 'c-peu' }, h('p', { class: 'c-ajuda' }, 'La fitxa queda enllaçada al fitxer: si el tornes a fer al projecte, aquí t\'avisarà.')),
    );
    caixa.showModal();
    try {
      llista = (await (await bona(await demana('/fitxers'))).json()).fitxers;
      pintaLlista(zona, camp.value);
    } catch (e) { zona.replaceChildren(h('p', { class: 'c-estat pr-buit c-mal' }, `No s'ha pogut mirar la carpeta: ${motiu(e)}.`)); }
  }
  document.querySelector('#b-projecte').addEventListener('click', obre);

  return { munta(d) { D = d; }, qui, entra, surt, repassa, repMarques, pintaAvis, deFitxa, desenllaca, obre, actiu: () => !!P };
})();
