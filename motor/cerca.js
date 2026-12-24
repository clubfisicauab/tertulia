// El cercador de la taula: s'escriu, es prem Enter i surten imatges i vídeos per posar al guió.
//   Fitxers d'aquesta sessió i, amb servidor, de les altres.
//   Imatges de Wikimedia Commons, que es poden fer servir si se'n diu l'autor: va sol al peu.
//   Vídeos de YouTube, que baixa el servidor.
// Tot va amb el teclat: Enter busca i entra als resultats, les fletxes trien, Enter la prepara i Ctrl+Enter
// l'envia a la pantalla.
'use strict';
window.CERCA = (() => {
  const { h } = COMU;
  const LLENGUA = document.documentElement.lang || 'ca';
  const MINIM = 500;                                   // píxels: per sota, en un projector es veu borrosa
  const MIDES = [1920, 1280, 960];                     // les que fa Wikimedia
  const GRAN = 6e6;
  const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

  // ---------- Wikimedia ----------
  // La cerca de Commons va saturada a estones i ho diu amb un 200: es reintenta. La de la Viquipèdia no
  // depèn d'aquella, i entén el català; de l'article en surt el nom en anglès, que té moltes més imatges.
  async function wiki(lloc, params) {
    const u = new URL(`https://${lloc}/w/api.php`);
    for (const [k, v] of Object.entries({ action: 'query', format: 'json', formatversion: 2, origin: '*', ...params })) u.searchParams.set(k, v);
    let motiu = '';
    for (let i = 0; i < 4; i++) {
      if (i) await espera(600 * i);
      const r = await fetch(u, { signal: AbortSignal.timeout(12000) });
      const m = await r.json().catch(() => ({}));
      if (r.ok && !m.error) return Object.values((m.query || {}).pages || {}).sort((a, b) => (a.index || 0) - (b.index || 0));
      motiu = (m.error && m.error.code) || `HTTP ${r.status}`;
      const segons = Number(r.headers.get('retry-after'));
      if (segons > 5) break;
      if (segons) await espera(segons * 1000);
    }
    throw new Error(motiu);
  }
  const INFO = { prop: 'imageinfo', iiprop: 'url|size|mime|extmetadata', iiurlwidth: 330, iiextmetadatafilter: 'Artist|LicenseShortName' };
  const COMMONS = 'commons.wikimedia.org';
  const senseEtiquetes = (html) => new DOMParser().parseFromString(html || '', 'text/html').body.textContent.replace(/\s+/g, ' ').trim();
  function curt(text, max) {
    if (text.length <= max) return text;
    return `${text.slice(0, max).replace(/\s+\S*$/, '').replace(/[\s,;:(]+$/, '')}…`;
  }
  function autorDe(meta) {
    const autor = senseEtiquetes(meta.Artist && meta.Artist.value);
    const llicencia = senseEtiquetes(meta.LicenseShortName && meta.LicenseShortName.value);
    return [!autor || /unknown|anonymous/i.test(autor) ? 'Autor desconegut' : curt(autor, 70), /^public domain$/i.test(llicencia) ? 'domini públic' : llicencia]
      .filter(Boolean).join(', ');
  }
  // Una pàgina de fitxer passada a resultat, o null si no serveix per projectar. Les que no són a Commons
  // (portades, fotogrames) la Viquipèdia només les pot fer servir allà: no es mostren.
  function deWikimedia(p, peu = '') {
    const f = (p.imageinfo || [])[0];
    if (!f || !f.thumburl || !/^image\//.test(f.mime) || !/\/wikipedia\/commons\//.test(f.url)) return null;
    const vectorial = f.mime === 'image/svg+xml';
    if (!vectorial && Math.max(f.width, f.height) < MINIM) return null;
    const titol = p.title.replace(/^[^:]+:/, '').replace(/\.\w+$/, '').replace(/_/g, ' ');
    const autor = autorDe(f.extmetadata || {});
    return { mena: 'imatge', clau: titol, titol: peu || titol, sota: autor, mini: f.thumburl, peu, font: `${autor}. Wikimedia Commons`, info: f, vectorial };
  }
  const buscaCommons = async (q) => (await wiki(COMMONS, { generator: 'search', gsrnamespace: 6, gsrsearch: `${q} filetype:bitmap|drawing`, gsrlimit: 16, ...INFO })).map((p) => deWikimedia(p));
  const ADORNS = /\b(icon|logo|flag|symbol|padlock|ambox|commons|wiki\w*|question book|edit-clear|increase|decrease|disambig|portal|nuvola|crystal|red pog|sound)\b/i;
  async function buscaViquipedia(q, digues) {
    const articles = await wiki(`${LLENGUA}.wikipedia.org`, {
      generator: 'search', gsrsearch: q, gsrlimit: 5, prop: 'pageimages|langlinks', piprop: 'name', pilicense: 'free', lllang: 'en', lllimit: 5,
    });
    const principals = new Map(articles.filter((a) => a.pageimage).map((a) => [a.pageimage.replace(/_/g, ' '), a.title]));
    // Només l'article que més s'assembla: els altres ja són d'una altra cosa.
    const angles = articles[0] && articles[0].langlinks && articles[0].langlinks[0].title;
    if (angles) digues(angles);
    const [p, a] = await Promise.all([
      principals.size ? wiki(COMMONS, { titles: [...principals.keys()].map((n) => `File:${n}`).join('|'), ...INFO }) : [],
      angles ? wiki('en.wikipedia.org', { generator: 'images', titles: angles, gimlimit: 40, redirects: 1, ...INFO }).catch(() => []) : [],
    ]);
    const nomDe = (x) => x.title.replace(/^[^:]+:/, '');
    const ordre = [...principals.keys()];
    return [
      ...p.sort((x, y) => ordre.indexOf(nomDe(x)) - ordre.indexOf(nomDe(y))).map((x) => deWikimedia(x, principals.get(nomDe(x)) || '')),
      ...a.filter((x) => !ADORNS.test(x.title.replace(/[_-]/g, ' '))).map((x) => deWikimedia(x)),
    ];
  }
  // Prou gran per a un projector i prou petita per no fer esperar ningú.
  async function baixaWikimedia(r) {
    const f = r.info;
    const mida = (w) => f.thumburl.replace(/\b330px-(?=[^/]*$)/, `${w}px-`);
    const tal = /^image\/(jpeg|png|gif|webp)$/.test(f.mime);
    const reduides = f.thumburl.includes('330px-') ? MIDES.filter((w) => r.vectorial || w < f.width).map(mida) : [];
    const adreces = tal && (f.mime === 'image/gif' || (f.width <= MIDES[0] && f.size < GRAN)) ? [f.url, ...reduides] : [...reduides, ...(tal ? [f.url] : [f.thumburl])];
    for (const u of adreces) {
      const res = await fetch(u.split('?')[0], { signal: AbortSignal.timeout(30000) }).catch(() => null);
      const b = res && res.ok && await res.blob().catch(() => null);
      if (b && /^image\//.test(b.type)) return new File([b], `${r.clau.slice(0, 60).trim()}.${b.type.split('/')[1].replace('jpeg', 'jpg')}`, { type: b.type });
    }
    throw new Error('Wikimedia no ha contestat');
  }

  // ---------- El que ja hi ha a les sessions, i YouTube ----------
  const deSessio = (r) => ({
    ...r, mena: r.sessio ? 'nostra' : 'aqui', clau: r.media, titol: r.peu || r.media, sota: `${r.nom || "D'aquesta sessió"}, ${r.bloc}`,
    demanaMini: () => D.mini(r), alt: r.tipus === 'video' ? 'Vídeo' : 'Imatge',
  });
  const deYoutube = (v) => ({
    mena: 'youtube', clau: v.id, id: v.id, titol: v.titol, sota: v.canal, durada: v.durada, mini: `https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`,
    font: v.canal ? `${v.canal}, YouTube` : 'YouTube',
  });

  // ---------- El diàleg ----------
  let D = null;                                        // el que hi posa la taula (mira munta)
  let dialeg, camp, zona, peuDialeg;
  let feta = null;                                     // { q, torn, grups }: l'última cerca, que es queda en tancar
  let torn = 0;
  let triant = null;                                   // el vídeo de YouTube que s'està a punt de baixar
  const blobs = new Map();                             // miniatures que han de demanar-se amb el testimoni
  const triables = () => [...zona.querySelectorAll('.c-tria')];

  const GRUPS = [
    { id: 'nostres', nom: 'Ja ho teniu', buit: '' },
    { id: 'imatges', nom: 'Imatges', buit: 'Cap imatge. Prova-ho amb menys paraules, o en anglès.' },
    { id: 'youtube', nom: 'Vídeos de YouTube', buit: 'Cap vídeo.' },
  ];

  function busca(q) {
    q = q.trim();
    if (!q) return;
    if (feta && feta.q === q && !feta.grups.some((g) => g.error)) { entra(); return; }
    const meu = ++torn;
    triaVideo(null);
    feta = { q, grups: GRUPS.map((g) => ({ ...g, resultats: [], vistos: new Map(), pendents: 0, error: '' })) };
    const [nostres, imatges, youtube] = feta.grups;
    // Les de la Viquipèdia van davant: entén el català, i Commons no («NATO proves ability» per «proves»).
    const viqui = buscaViquipedia(q, (nom) => { if (meu === torn && nom.toLowerCase() !== q.toLowerCase()) pintaAngles(imatges, nom); });
    const fonts = [
      [nostres, () => TROBA.mitjans(D.sessio(), q).map(deSessio)], [nostres, async () => (await D.altresSessions(q)).map(deSessio)],
      [imatges, () => viqui],
      [imatges, async () => { const l = await buscaCommons(q); await Promise.race([viqui.catch(() => {}), espera(2500)]); return l; }],
      [youtube, async () => (await D.youtube(q)).map(deYoutube)],
    ];
    for (const [g] of fonts) g.pendents++;
    pinta();
    for (const [g, fes] of fonts) {
      Promise.resolve().then(fes).then((l) => {
        if (meu !== torn) return;
        for (const r of l.filter(Boolean)) {
          const ja = g.vistos.get(r.clau);
          if (!ja) { g.vistos.set(r.clau, r); g.resultats.push(r); } else if (!ja.peu) ja.peu = r.peu;
        }
      }, (e) => { if (meu === torn) g.error = e instanceof TypeError || e.name === 'TimeoutError' ? 'No hi ha connexió.' : e.avis || 'Ara mateix no contesta. Torna-ho a provar.'; })
        .then(() => { if (meu === torn) { g.pendents--; pintaGrup(g); } });
    }
  }
  // Els resultats que van arribant s'afegeixen al final: res no es mou de sota el ratolí.
  function pinta() {
    zona.replaceChildren(...feta.grups.map((g) => {
      g.reixa = h('div', { class: 'c-reixa' });
      g.estat = h('p', { class: 'c-estat', role: 'status' });
      g.cap = h('div', { class: 'c-grup-cap' }, h('h3', null, g.nom));
      g.node = h('section', { class: `c-grup c-${g.id}`, 'aria-label': g.nom }, [g.cap, g.reixa, g.estat]);
      g.pintats = 0;
      return g.node;
    }));
    feta.grups.forEach(pintaGrup);
    for (const g of feta.grups) if (g.angles) pintaAngles(g, g.angles);
  }
  // De moltes coses n'hi ha més en anglès, sobretot a YouTube: el nom el dona la Viquipèdia.
  function pintaAngles(g, nom) {
    g.angles = nom;
    g.cap.append(h('button', { type: 'button', class: 'boto petit c-angles', onclick: () => { camp.value = nom; camp.focus(); busca(nom); } }, `Busca-ho en anglès: ${nom}`));
  }
  function pintaGrup(g) {
    for (const r of g.resultats.slice(g.pintats)) g.reixa.append(peca(r));
    g.pintats = g.resultats.length;
    g.estat.textContent = g.pendents ? (g.pintats ? 'Buscant-ne més…' : 'Buscant…') : g.pintats ? '' : g.error || g.buit;
    g.node.hidden = !g.pintats && !g.estat.textContent || (g.id === 'nostres' && !g.pintats);
  }
  function peca(r) {
    const im = h('img', { alt: r.alt || '', loading: 'lazy', draggable: 'false' });
    if (r.mini) im.src = r.mini;
    else if (r.demanaMini) posaMini(im, r);
    return h('div', { class: 'c-peca' }, [
      h('button', { type: 'button', class: 'c-tria', title: `${r.titol}\n${r.sota}`, onclick: (e) => tria(r, e.ctrlKey || e.metaKey) }, [
        h('span', { class: 'c-imatge' }, [im, r.durada && h('span', { class: 'c-durada' }, temps(r.durada))]),
        h('span', { class: 'c-titol' }, r.titol), h('span', { class: 'c-sota' }, r.sota),
      ]),
      r.mena !== 'youtube' && D.potEnviar() && h('button', { type: 'button', class: 'boto vermell petit c-envia', tabindex: '-1', title: 'Ctrl+Enter', onclick: () => tria(r, true) }, 'Envia ja'),
    ]);
  }
  async function posaMini(im, r) {
    if (!blobs.has(r.clau)) blobs.set(r.clau, r.demanaMini().then((b) => (typeof b === 'string' ? b : b && URL.createObjectURL(b)), () => null));
    const src = await blobs.get(r.clau);
    if (src) im.src = src; else blobs.delete(r.clau);
  }
  const temps = (s) => (s >= 3600 ? `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}` : `${Math.floor(s / 60)}`) + `:${String(s % 60).padStart(2, '0')}`;

  // ---------- Triar ----------
  function tria(r, envia) {
    if (r.mena === 'youtube') { triaVideo(r); return; }
    tanca();
    if (r.mena === 'aqui') { D.prepara(r, envia); return; }
    D.posa(() => (r.mena === 'imatge' ? baixaWikimedia(r) : D.fitxerDe(r)), { peu: r.peu, font: r.font, ...(r.bucle ? { bucle: true } : {}) }, envia, r.titol);
  }
  // Un vídeo de YouTube: sencer, un tros, o només la seva imatge.
  function triaVideo(r) {
    triant = r;
    peuDialeg.replaceChildren(...(r ? [formVideo(r)] : [h('p', { class: 'c-ajuda' }, D.potEnviar()
      ? ['Clica una imatge o prem ', h('kbd', null, 'Enter'), ' per preparar-la. Amb ', h('kbd', null, 'Ctrl'), '+', h('kbd', null, 'Enter'), ' va directa a la pantalla.']
      : ["Clica una imatge o prem ", h('kbd', null, 'Enter'), ' per posar-la a la fitxa que estàs editant.'])]));
    if (r) peuDialeg.querySelector(r.durada > D.maxVideo ? 'input' : '.c-baixa').focus();
  }
  function formVideo(r) {
    const llarg = r.durada > D.maxVideo;
    const ini = h('input', { type: 'text', inputmode: 'numeric', placeholder: '0:00', 'aria-label': 'Des del minut', autocomplete: 'off' });
    const fi = h('input', { type: 'text', inputmode: 'numeric', placeholder: temps(r.durada), 'aria-label': 'Fins al minut', autocomplete: 'off' });
    const mal = h('p', { class: 'c-mal', role: 'alert' }, llarg ? `Dura ${temps(r.durada)}: tria'n un tros de ${D.maxVideo / 60} minuts com a molt.` : '');
    const envia = (e) => {
      e.preventDefault();
      const a = segons(ini.value || '0'), b = fi.value.trim() ? segons(fi.value) : r.durada;
      if (Number.isNaN(a) || Number.isNaN(b)) { mal.textContent = 'Escriu els temps com 1:30.'; return; }
      if (b <= a || a >= r.durada) { mal.textContent = 'El final ha de ser després del principi, i dins del vídeo.'; return; }
      if (b - a > D.maxVideo) { mal.textContent = `El tros pot durar ${D.maxVideo / 60} minuts com a molt.`; return; }
      const tros = ini.value.trim() || fi.value.trim();
      tanca();
      D.baixaVideo(`https://www.youtube.com/watch?v=${r.id}`, tros ? String(a) : '', tros ? String(Math.min(b, r.durada)) : '', { font: r.font });
    };
    return h('form', { class: 'c-video', onsubmit: envia }, [
      h('p', { class: 'c-video-titol' }, r.titol),
      h('div', { class: 'c-video-fila' }, [
        h('label', null, ['Des de ', ini]), h('label', null, ['fins a ', fi]),
        h('button', { type: 'submit', class: 'boto primari c-baixa' }, 'Baixa el vídeo'),
        h('button', { type: 'button', class: 'boto', onclick: () => { tanca(); D.posa(() => D.imatgeVideo(r.id), { peu: '', font: r.font }, false, r.titol); } }, 'Només la imatge'),
        h('button', { type: 'button', class: 'boto', onclick: () => { triaVideo(null); entra(); } }, 'Deixa-ho'),
      ]), mal]);
  }
  function segons(t) {
    t = t.trim();
    return /^\d+(:\d{1,2}){0,2}$/.test(t) ? t.split(':').reduce((a, x) => a * 60 + Number(x), 0) : NaN;
  }

  // ---------- Teclat ----------
  function entra() { const [primera] = triables(); if (primera) primera.focus(); }
  function mouFocus(tecla) {
    const l = triables();
    const i = l.indexOf(document.activeElement);
    if (i < 0) return false;
    if (tecla === 'ArrowRight' || tecla === 'ArrowLeft') { const n = l[i + (tecla === 'ArrowRight' ? 1 : -1)]; if (n) n.focus(); return true; }
    // A la fila de dalt o de sota, la que queda més a prop en horitzontal.
    const de = l[i].getBoundingClientRect();
    const avall = tecla === 'ArrowDown';
    const caixes = l.map((n) => [n, n.getBoundingClientRect()]).filter(([, b]) => (avall ? b.top > de.top + 4 : b.top < de.top - 4));
    if (!caixes.length) { if (!avall) { camp.focus(); camp.select(); } return true; }
    const fila = avall ? Math.min(...caixes.map(([, b]) => b.top)) : Math.max(...caixes.map(([, b]) => b.top));
    caixes.filter(([, b]) => Math.abs(b.top - fila) < 4).sort((a, b) => Math.abs(a[1].left - de.left) - Math.abs(b[1].left - de.left))[0][0].focus();
    return true;
  }
  function tecla(e) {
    if (e.isComposing) return;
    if (e.target === camp) { if (e.key === 'ArrowDown') { e.preventDefault(); entra(); } return; }
    if (e.key === 'Escape' && triant) { e.preventDefault(); triaVideo(null); entra(); return; }
    if (e.target.closest('.c-video')) return;
    if (/^Arrow/.test(e.key) && mouFocus(e.key)) { e.preventDefault(); return; }
    // Enter en un resultat ja és un clic; amb Ctrl, el navegador no en fa res.
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && e.target.matches('.c-tria')) { e.preventDefault(); e.target.dispatchEvent(new MouseEvent('click', { bubbles: true, ctrlKey: true })); }
  }

  // ---------- Obrir i tancar ----------
  function obre() {
    if (dialeg.open) return;
    if (feta) pinta();                                 // d'una sessió o d'un lloc a l'altre canvia si es pot enviar
    triaVideo(null);
    dialeg.showModal();
    camp.focus();
    camp.select();
  }
  function tanca() { if (dialeg.open) dialeg.close(); }
  function munta(on, deps) {
    D = deps;
    dialeg = on;
    camp = h('input', { type: 'search', id: 'c-text', placeholder: 'proves nuclears', autocomplete: 'off', spellcheck: 'false', enterkeyhint: 'search' });
    zona = h('div', { class: 'c-zona' });
    peuDialeg = h('footer', { class: 'c-peu' });
    dialeg.replaceChildren(
      h('form', { class: 'c-cap', onsubmit: (e) => { e.preventDefault(); busca(camp.value); } }, [
        h('label', { for: 'c-text' }, 'Busca una imatge o un vídeo'), camp,
        h('button', { type: 'submit', class: 'boto' }, 'Busca'), h('button', { type: 'button', class: 'boto', onclick: tanca }, 'Tanca'),
      ]), zona, peuDialeg);
    dialeg.addEventListener('keydown', tecla);
    dialeg.addEventListener('click', (e) => { if (e.target === dialeg) tanca(); });
  }
  // Una altra sessió: el que era «d'aquesta sessió» ja no ho és.
  function oblida() { torn++; feta = null; zona.replaceChildren(); camp.value = ''; }
  return { munta, obre, oblida };
})();
