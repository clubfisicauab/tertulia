// Els estils del que es projecta. Cada un és una carpeta d'estils/ i es registra sol a ESTILS (estil.js):
//   nom, mostra          com es diu i tres colors que el representen, per triar-lo
//   fons, fonsPerDefecte els fons que es poden triar: [[valor, nom]], i quin va amb cada tipus de fitxa
//   logos, decoracions   imatges de la portada i dels marges, per tipus de fitxa
//   biblioteca, colors, dissenys   el que ofereix l'editor de fitxes lliures
//   documents            retalls a la capçalera dels documents finals
//   sorpresa             què surt, si es vol, quan s'acaba el temps
// Els colors i les lletres (--p-...) són a estil.css, sempre dins de [data-estil='...']: així la taula, que té la
// seva aparença, i dues fitxes d'estils diferents poden conviure a la mateixa pàgina.
'use strict';
window.ESTIL = (() => {
  const idDe = (id) => (Object.hasOwn(ESTILS, id || '') ? id : CONFIG.estil);
  const de = (id) => ESTILS[idDe(id)];
  const posa = (node, id) => { node.dataset.estil = idDe(id); };
  // Una peça d'un estil, dins d'una fitxa lliure, es desa com «club:img/logo.png». Sense prefix és de l'estil de
  // sempre: les fitxes d'abans no en porten.
  const ref = (id, img) => (idDe(id) === CONFIG.estil ? img : `${idDe(id)}:${img}`);
  function ruta(peca) {
    const [, id, img] = /^(?:([\w-]+):)?(.*)$/.exec(peca);
    return `estils/${idDe(id)}/${img}`;
  }
  const llista = () => CONFIG.estils.filter((id) => ESTILS[id]).map((id) => [id, ESTILS[id].nom]);
  return { idDe, de, posa, ref, ruta, llista };
})();
