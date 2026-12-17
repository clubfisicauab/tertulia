// Tema actiu. Per fer servir l'app amb un altre estil (per exemple, el club de física), crea una
// carpeta dins de temes/ amb fonts.css, tema.css i tema.js, i canvia el nom d'aquí.
window.CONFIG = { tema: 'era-atomica' };
CONFIG.ruta = `temes/${CONFIG.tema}/`;

document.write(`<link rel="stylesheet" href="${CONFIG.ruta}fonts.css">`);
if (document.currentScript.hasAttribute('data-pantalla')) {
  document.write(`<link rel="stylesheet" href="${CONFIG.ruta}tema.css">`);
}
document.write(`<script src="${CONFIG.ruta}tema.js"><\/script>`);
