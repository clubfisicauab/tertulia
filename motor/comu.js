// El que fan servir alhora la taula, la pantalla i l'editor.
'use strict';
window.COMU = (() => {
  function h(tag, props, kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (k === 'class') e.className = v;
      else if (k === 'value' || k === 'checked') e[k] = v;
      else e.setAttribute(k, v === true ? '' : v);
    }
    for (const c of [].concat(kids == null ? [] : kids)) if (c != null && c !== false) e.append(c);
    return e;
  }

  // Un fitxer viatja entre finestres com a { url } o com a { clau, blob }; cada finestra en fa la seva
  // adreça blob:, perquè amb file:// no es pot fer servir la d'una altra.
  const urls = new Map();
  function url(media) {
    if (!media) return '';
    if (media.url) return media.url;
    let u = urls.get(media.clau);
    if (!u) { u = URL.createObjectURL(media.blob); urls.set(media.clau, u); }
    return u;
  }

  // Cada xifra dins d'una cel·la de la mateixa amplada: la font no té xifres tabulars (l'1 és la
  // meitat d'ample que el 0) i, si no, la caixa ballaria cada segon.
  function xifres(node, txt) {
    if (node._txt === txt) return;
    node._txt = txt;
    node.replaceChildren(...[...txt].map((c) => h('span', { class: c === ':' ? 'dp' : 'xf' }, c)));
  }

  return { h, url, xifres };
})();
