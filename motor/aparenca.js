// Clar, fosc o com digui el sistema. És de cada dispositiu, i no toca mai el que es projecta (això és l'estil de la
// sessió, estils.js). Es carrega al principi perquè la pàgina no faci un canvi de color en obrir-se.
'use strict';
window.APARENCA = (() => {
  const CLAU = `${CONFIG.id}-aparenca`;
  const MODES = [['', 'Com el sistema'], ['clar', 'Clar'], ['fosc', 'Fosc']];
  const arrel = document.documentElement;
  const actual = () => arrel.dataset.aparenca || '';
  function tria(mode) {
    if (mode) arrel.dataset.aparenca = mode; else delete arrel.dataset.aparenca;
    try { if (mode) localStorage.setItem(CLAU, mode); else localStorage.removeItem(CLAU); } catch (e) { /* sense permís: només per ara */ }
  }
  try { const desat = localStorage.getItem(CLAU); if (MODES.some(([m]) => m && m === desat)) arrel.dataset.aparenca = desat; } catch (e) { /* res desat */ }
  return { MODES, actual, tria };
})();
