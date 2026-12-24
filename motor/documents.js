// Els dos documents que queden d'una sessió: el registre (què es va dir a cada bloc, amb les fotos de la pissarra)
// i les preguntes acordades. A la dreta es veu el full tal com sortirà; a l'esquerra s'hi completa el que falti.
// No desen res propi: surten de la sessió cada vegada, i es poden tornar a fer quan calgui.
//
// El PDF el fa el navegador (Imprimeix > Desa com a PDF): va sense connexió i el text es pot copiar. Els noms, el
// text d'entrada són d'ACTIVITAT.documents; els colors, el retall i els logos, de l'estil de la sessió.
'use strict';
window.DOCUMENTS = (() => {
  const { h } = COMU;
  let D = null;                                        // el que hi posa la taula (mira munta)
  let arrel, panell, full;
  let obert = false;
  let quin = 'registre';
  let pintada = '';                                    // la forma del panell: si no canvia, només s'hi posen valors
  let pendent = false;
  const fotosFull = new Map();                         // les imatges del full, per no tornar-les a carregar a cada lletra

  const linies = (t) => String(t || '').split('\n').map((x) => x.trim()).filter(Boolean);
  const blocs = () => D.sessio().seccions.filter(D.esBloc);
  const fotos = (s) => s.fitxes.filter((f) => f.pissarra && f.media);
  const altres = (s) => s.fitxes.filter((f) => f.tipus === 'imatge' && !f.pissarra && f.media);
  const buit = (s) => !D.preguntaDe(s).text && !fotos(s).length && !linies(s.recollida).length;
  const finals = () => linies((D.sessio().preguntesFinals || []).join('\n'));
  const boto = (text, onclick, classe = 'boto', mes = {}) => h('button', { type: 'button', class: classe, onclick, ...mes }, text);

  function imatge(nom, alt, siFalta = () => {}) {
    const i = h('img', { alt });
    D.srcDe(nom).then((src) => { if (src) i.src = src; else siFalta(i); });
    return i;
  }

  function fotoFull(nom, bloc) {
    const ja = fotosFull.get(nom);
    if (ja && ja.src) return ja;
    fotosFull.set(nom, imatge(nom, `Pissarra de ${bloc}`, (i) => i.replaceWith(h('p', { class: 'do-falta' }, 'Aquesta foto encara no ha arribat a aquest ordinador.'))));
    return fotosFull.get(nom);
  }

  // ---------- Els fulls ----------
  function capcalera(doc) {
    const S = D.sessio();
    const estil = ESTIL.de(S.estil);
    const peca = (img) => ESTIL.ruta(ESTIL.ref(S.estil, img));
    return h('header', { class: 'do-cap' }, [
      ...((estil.documents || {})[quin] || []).map((r) => h('img', { class: 'do-retall', alt: '', src: peca(r.img), style: r.css })),
      h('h1', null, S.titol),
      h('p', { class: 'do-nom' }, doc.titol),
      h('p', { class: 'do-quan' }, [S.activitat, S.etiqueta, D.data()].filter(Boolean).join(', ')),
      (estil.logos || []).length > 0 && h('div', { class: 'do-logos' }, estil.logos.map((l) => h('img', { alt: '', src: peca(l) }))),
    ]);
  }

  function fullRegistre() {
    return blocs().filter((s) => !buit(s)).map((s) => {
      const { text, detall } = D.preguntaDe(s);
      const recollit = linies(s.recollida);
      const f = fotos(s);
      return h('section', { class: 'do-bloc' }, [
        h('div', { class: 'do-bloc-cap' }, [
          h('p', { class: 'do-bloc-nom' }, s.persona ? `${s.nom}, introduït per ${s.persona}` : s.nom),
          text && h('h2', null, text), detall && h('p', { class: 'do-detall' }, detall),
        ]),
        recollit.length > 0 && h('div', { class: 'do-recollit' }, [h('h3', null, "El que n'ha sortit"), h('ul', null, recollit.map((t) => h('li', null, t)))]),
        f.length > 0 && h('div', { class: `do-fotos${f.length === 1 ? ' una' : ''}` }, f.map((x, i) => h('figure', null, [
          fotoFull(x.media, s.nom), h('figcaption', null, `Pissarra. ${s.nom}${f.length > 1 ? `, ${i + 1} de ${f.length}` : ''}`)]))),
      ]);
    });
  }
  function fullPreguntes(doc) {
    const l = D.preguntes();
    const aclariment = String(D.sessio().aclariment || '').trim();
    return [
      doc.entrada && h('p', { class: 'do-entrada' }, doc.entrada),
      l.length > 0 && h('ol', { class: 'do-preguntes' }, l.map((t) => h('li', null, t))),
      aclariment && h('div', { class: 'do-aclariment' }, aclariment.split(/\n+/).map((t) => h('p', null, t))),
    ];
  }
  function pintaFull() {
    const doc = ACTIVITAT.documents[quin];
    ESTIL.posa(full, D.sessio().estil);
    const cos = (quin === 'registre' ? fullRegistre() : fullPreguntes(doc)).filter(Boolean);
    const S = D.sessio();
    const dalt = JSON.stringify([quin, S.titol, S.activitat, S.etiqueta, S.data, S.estil]);
    if (full._dalt !== dalt || !full.firstChild) {
      full._dalt = dalt;
      full.replaceChildren(capcalera(doc), h('div', { class: 'do-cos' }));
    }
    full.querySelector('.do-cos').replaceChildren(...(cos.length ? cos : [h('p', null, 'Encara no hi ha res per posar-hi.')]));
  }

  // ---------- El panell ----------
  function camp(etiq, files, llegeix, desa) {
    const t = h('textarea', { rows: files, value: llegeix(), oninput: () => { desa(t.value); D.canvi(); avisos(); pintaFull(); } });
    t._llegeix = llegeix;
    return h('label', { class: 'camp' }, [h('span', null, etiq), t]);
  }
  function panellBloc(s) {
    const f = fotos(s), a = altres(s);
    return h('section', { class: 'do-seccio' }, [
      h('h3', null, s.nom), h('p', { class: 'do-avis', 'data-bloc': s.id }),
      camp('Preguntes, inquietuds o propostes, una per línia', 4, () => s.recollida || '', (v) => { s.recollida = v; }),
      f.length > 0 && h('ul', { class: 'do-minis' }, f.map((x) => h('li', null, [
        imatge(x.media, ''),
        h('div', null, [
          boto('Retalla-la i treu-ne les ombres', () => retalla(x), 'boto petit'),
          x.original && boto('Torna a la foto sencera', () => torna(x), 'boto petit'),
          boto('Treu-la del registre', () => { x.pissarra = false; D.canvi(); pinta(true); }, 'boto petit'),
        ])]))),
      a.length > 0 && h('div', { class: 'do-tria' }, [
        h('p', null, 'Clica les que siguin fotos de la pissarra:'),
        h('div', null, a.map((x) => h('button', { type: 'button', title: x.peu || x.media, 'aria-label': `És de la pissarra: ${x.peu || x.media}`, onclick: () => { x.pissarra = true; D.canvi(); pinta(true); } }, imatge(x.media, '')))),
      ]),
    ]);
  }
  function panellPreguntes() {
    return [h('section', { class: 'do-seccio' }, [
      h('p', { class: 'do-avis', 'data-bloc': 'finals' }),
      camp('Preguntes acordades, una per línia', 9, () => (D.sessio().preguntesFinals || []).join('\n'), (v) => { D.sessio().preguntesFinals = v.split('\n'); }),
      boto("Porta-hi totes les que han sortit als blocs", () => { D.portaPreguntes(); pinta(true); }, 'boto do-porta'),
      camp('Una explicació breu, si alguna necessita context (opcional)', 4, () => D.sessio().aclariment || '', (v) => { D.sessio().aclariment = v; }),
    ])];
  }
  function falten(s) {
    const l = [!linies(s.recollida).length && "el que n'ha sortit", !fotos(s).length && 'la foto de la pissarra'].filter(Boolean);
    return l.length ? `${l.length > 1 ? 'Falten' : 'Falta'} ${l.join(' i ')}.` : '';
  }
  // El que falta es diu on falta, i no impedeix res: potser aquell bloc no es va fer.
  function avisos() {
    for (const p of panell.querySelectorAll('.do-avis')) {
      const s = blocs().find((x) => x.id === p.dataset.bloc);
      p.textContent = !s ? (finals().length ? '' : D.preguntes().length ? "Encara no se n'ha acordat cap: de moment hi surten totes les dels blocs." : "No n'hi ha cap, ni aquí ni als blocs.")
        : buit(s) ? 'És buit: no surt al registre.' : falten(s);
    }
    const porta = panell.querySelector('.do-porta');
    if (porta) porta.hidden = finals().length > 0 || !D.preguntes().length;
  }
  function pinta(ja = false) {
    if (!obert) return;
    const forma = JSON.stringify([quin, blocs().map((s) => [s.id, s.nom, fotos(s).map((f) => [f.id, f.media, !!f.original]), altres(s).map((f) => [f.id, f.media])])]);
    const escrivint = panell.contains(document.activeElement) && document.activeElement.matches('textarea');
    if (forma !== pintada && (ja || !escrivint)) {
      pintada = forma;
      const dalt = panell.scrollTop;
      panell.replaceChildren(
        h('div', { class: 'do-panell-cap' }, [h('h2', null, 'Documents finals'), boto('Torna a la taula', tanca)]),
        h('div', { class: 'do-quin' }, Object.entries(ACTIVITAT.documents).map(([k, d]) => boto(d.titol, () => { quin = k; panell.scrollTop = 0; pinta(true); arrel.querySelector('.do-fons').scrollTop = 0; }, `boto${k === quin ? ' actiu' : ''}`, { 'aria-pressed': String(k === quin) }))),
        ...(quin === 'registre' ? blocs().map(panellBloc) : panellPreguntes()),
        h('div', { class: 'do-desa' }, [boto('Desa-ho en PDF', desa, 'boto primari gran do-pdf'), h('p', null, "S'obre la finestra d'imprimir: a «Destinació», tria «Desa com a PDF».")]),
      );
      panell.scrollTop = dalt;
      pendent = false;
    } else {
      pendent = forma !== pintada;
      D.posaCamps(panell);
    }
    avisos();
    pintaFull();
  }

  // ---------- Una foto que no ha passat pel mòbil del relator ----------
  // La sencera es guarda a «original», per tornar-hi o retallar-la d'una altra manera.
  async function retalla(f) {
    let foto;
    try { foto = await RETALL.obre(await D.fitxer(f.original || f.media)); } catch (e) { D.avis("No s'ha pogut obrir aquesta foto.", true); return; }
    const desa_ = boto('Desa-la', async () => {
      desa_.disabled = true;
      desa_.textContent = 'Preparant la foto…';
      try {
        const media = await D.desaFitxer(await RETALL.fitxer(foto));
        if (media) { f.original = f.original || f.media; f.media = media; D.canvi(); }
      } catch (e) { D.avis(`No s'ha pogut retallar la foto: ${e.message}.`, true); }
      d.close();
    }, 'boto primari gran do-pdf');
    const d = h('dialog', { class: 'dialeg do-retalla', 'aria-label': 'Retalla la foto', onclose: () => { foto.bitmap.close(); d.remove(); pinta(true); } }, [
      ...RETALL.pinta(foto), h('div', { class: 'editor-botons' }, [desa_, boto('Deixa-ho córrer', () => d.close())])]);
    arrel.append(d);
    d.showModal();
  }
  function torna(f) {
    f.media = f.original;
    delete f.original;
    D.canvi();
    pinta(true);
  }

  // ---------- PDF ----------
  async function desa() {
    await document.fonts.ready;
    await Promise.all([...full.querySelectorAll('img')].map((i) => i.decode().catch(() => {})));
    const S = D.sessio();
    const abans = document.title;                      // el navegador en treu el nom del fitxer
    document.title = D.nomNet(`${ACTIVITAT.documents[quin].titol} ${S.etiqueta || ''} ${S.titol}`);
    addEventListener('afterprint', () => { document.title = abans; }, { once: true });
    print();
  }

  function obre() {
    obert = true;
    pintada = '';
    arrel.hidden = false;
    document.body.classList.add('documentant');
    pinta(true);
    panell.querySelector('.do-quin .actiu').focus();
  }
  function tanca() {
    obert = false;
    arrel.hidden = true;
    document.body.classList.remove('documentant');
    panell.replaceChildren();
    full.replaceChildren();
    fotosFull.clear();
    D.tancat();
  }
  function munta(on, deps) {
    D = deps;
    arrel = on;
    panell = h('aside', { class: 'do-panell', 'aria-label': 'Completa els documents' });
    full = h('article', { class: 'do-full' });
    arrel.replaceChildren(panell, h('div', { class: 'do-fons' }, full));
    panell.addEventListener('focusout', () => setTimeout(() => { if (pendent) pinta(); }));
    document.addEventListener('keydown', (e) => {
      if (!obert || e.key !== 'Escape' || document.querySelector('dialog[open]')) return;
      if (e.target.matches('textarea')) e.target.blur(); else tanca();
    });
  }
  return { munta, obre, tanca, pinta, obert: () => obert };
})();
