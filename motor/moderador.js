// La vista del moderador, pensada per dur el mòbil a la mà mentre es parla: el temps en gran, què veu el públic amb
// la seva nota, què ve després i unes frases per ajudar a parlar (ACTIVITAT.moderador). Avisa quan queden dos minuts i
// quan s'acaba el temps: vibra, si el mòbil en sap, i sempre canvia de color. Ho demana tot a D (mira «munta»).
'use strict';
window.MODERADOR = (() => {
  const { h, xifres } = COMU;
  const POC = 120;                                     // segons: el primer avís
  const VIBRA = { poc: [350, 150, 350], fi: [700, 200, 700, 200, 700] };
  let D = null;
  let arrel = null;
  let obert = false;
  let pintat = '';                                     // el que ensenya ara: si no canvia, no es refà
  let mirant = 0;                                      // quantes fitxes més enllà de la que ve s'està mirant
  let deQui = null;                                    // la que hi havia a la pantalla quan es va triar «mirant»
  let abans = null;                                    // segons que quedaven l'últim cop, si corria
  let pany = null;                                     // Wake Lock: que el mòbil no s'adormi

  const boto = (text, onclick, classe = 'boto', mes = {}) => h('button', { type: 'button', class: classe, onclick, ...mes }, text);
  const format = (s) => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const TEXTOS = () => ACTIVITAT.moderador || {};

  // ---------- Avisos ----------
  // Els navegadors només deixen vibrar una pàgina que algú ha tocat; Safari, mai.
  const potVibrar = () => !!navigator.vibrate;
  const tocada = () => !navigator.userActivation || navigator.userActivation.hasBeenActive;
  function vibra(quin) { if (potVibrar() && tocada()) navigator.vibrate(VIBRA[quin]); }
  // Només en creuar el límit: qui obre la vista quan ja queda poc no rep cap avís vell.
  function vigila({ queda, corre, acabat }) {
    if (abans != null && abans > POC && corre && queda <= POC) vibra('poc');
    if (abans != null && acabat) vibra('fi');
    abans = corre ? queda : null;
  }
  async function despert() {
    if (!obert || document.hidden || pany || !navigator.wakeLock) return;
    try {
      pany = await navigator.wakeLock.request('screen');
      pany.addEventListener('release', () => { pany = null; });
      if (!obert) pany.release();
    } catch (e) { /* amb poca bateria, el mòbil no ho deixa */ }
  }

  // ---------- Pintar ----------
  function pintaTemps() {
    if (!obert) return;
    const t = D.temps();
    vigila(t);
    const caixa = arrel.querySelector('.mo-temps');
    const poc = t.actiu && !t.acabat && t.queda <= POC;
    caixa.classList.toggle('poc', poc);
    caixa.classList.toggle('fi', t.acabat);
    const digits = caixa.querySelector('.mo-digits');
    xifres(digits, format(t.queda));
    digits.classList.toggle('llarg', format(t.queda).length > 5);
    const que = t.acabat ? "S'ha acabat el temps." : poc ? TEXTOS().tanca || 'Queda poc temps.' : !t.actiu ? 'Encara no ha començat.' : t.corre ? '' : 'Aturat.';
    const p = caixa.querySelector('.mo-que');
    if (p.textContent !== que) p.textContent = que;
    const m = caixa.querySelector('.mo-marxa');
    const accio = t.corre ? 'Pausa' : t.actiu && !t.acabat && t.queda < t.durada ? 'Continua' : 'Comença';
    if (m && m.textContent !== accio) m.textContent = accio;
    const e = arrel.querySelector('.re-estat');
    if (e.textContent !== D.estat()) e.textContent = D.estat();
  }
  const fitxa = (f) => [
    h('p', { class: 'mo-fitxa' }, [h('span', null, f.etiqueta), f.bloc && h('span', null, f.bloc)]),
    f.text && h('p', { class: f.pregunta ? 're-pregunta' : 'mo-text' }, f.text),
    f.nota && h('p', { class: 'nota' }, f.nota),
  ];
  function pinta(ja = false) {
    if (!obert) return;
    const ara = D.ara();
    if (ara.id !== deQui) { deQui = ara.id; mirant = 0; }
    const cua = D.cua();
    mirant = Math.max(0, Math.min(mirant, cua.length - 1));
    const seguent = cua[mirant];
    const bloc = D.bloc();
    const porta = D.porta();
    const recollit = bloc ? D.recollides() : [];
    const ensenya = JSON.stringify([D.titol(), ara, seguent, mirant, cua.length, bloc, porta, recollit, tocada()]);
    if (!ja && ensenya === pintat) return;
    pintat = ensenya;
    const { ajudes = [], ajudaTitol } = TEXTOS();
    const dalt = arrel.scrollTop;
    arrel.replaceChildren(
      h('header', { class: 're-cap' }, [h('span', { class: 're-titol' }, D.titol()), h('span', { class: 're-estat' }), boto('Taula', D.surt, 'boto petit')]),
      h('section', { class: 'mo-temps', 'aria-label': 'Temps' }, [
        bloc && h('p', { class: 'mo-bloc' }, bloc.persona ? `${bloc.nom}, l'introdueix ${bloc.persona}` : bloc.nom),
        h('div', { class: 'mo-digits', role: 'timer' }), h('p', { class: 'mo-que', role: 'status' }),
        !porta && h('div', { class: 'mo-botons' }, [boto('−1 min', () => D.ajusta(-60)), boto('', D.marxa, 'boto mo-marxa'), boto('+1 min', () => D.ajusta(60))]),
      ]),
      h('div', { class: 're-cos' }, [
        porta && h('div', { class: 'mo-porta' }, [h('p', null, porta.text), porta.espera ? h('p', null, 'Demanada…') : boto(porta.igualment ? 'Agafa-la igualment' : 'Demana-la', porta.igualment ? D.agafa : D.demana)]),
        h('section', { class: 'mo-ara' }, [h('h2', null, 'A la pantalla'), ...fitxa(ara)]),
        seguent && h('section', { class: 'mo-despres' }, [
          h('div', { class: 'mo-cap' }, [h('h2', null, mirant ? `D'aquí a ${mirant + 1}` : 'Després'),
            boto('‹', () => { mirant--; pinta(true); }, 'boto mo-pas', { 'aria-label': "La fitxa d'abans", disabled: mirant === 0 }),
            boto('›', () => { mirant++; pinta(true); }, 'boto mo-pas', { 'aria-label': 'La fitxa de després', disabled: mirant >= cua.length - 1 })]),
          ...fitxa(seguent),
          !porta && boto('Envia-la a la pantalla', () => D.envia(seguent.id), 'envia'),
        ]),
        ajudes.length > 0 && h('section', null, [ajudaTitol && h('h2', null, ajudaTitol), h('dl', { class: 'mo-ajudes' }, ajudes.flatMap(([nom, frase]) => [h('dt', null, nom), h('dd', null, frase)]))]),
        recollit.length > 0 && h('section', null, [h('h2', null, 'El que ha apuntat el relator'), h('ul', { class: 'mo-recollit' }, recollit.map((t) => h('li', null, t)))]),
        h('div', { class: 'mo-prova' }, potVibrar()
          ? [h('p', { class: 're-ajuda' }, tocada() ? 'Vibrarà quan quedin dos minuts i quan s\'acabi el temps.' : 'Toca la pantalla una vegada perquè pugui vibrar.'), boto('Prova-ho', () => vibra('poc'), 'boto petit')]
          : h('p', { class: 're-ajuda' }, "Aquest mòbil no pot vibrar des del navegador. Quan quedin dos minuts, el temps es posarà groc, i vermell quan s'acabi.")),
      ]),
    );
    arrel.scrollTop = dalt;
    pintaTemps();
  }

  return {
    munta(on, deps) {
      arrel = on;
      D = deps;
      arrel.addEventListener('pointerup', () => setTimeout(pinta));      // el primer toc ja permet vibrar
      document.addEventListener('visibilitychange', despert);
    },
    obre() { obert = true; arrel.hidden = false; mirant = 0; deQui = null; abans = null; pinta(true); despert(); },
    tanca() { obert = false; arrel.hidden = true; arrel.replaceChildren(); if (pany) pany.release(); },
    pinta, pintaTemps, obert: () => obert,
  };
})();
