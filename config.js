// Tema actiu. Per fer servir l'app amb un altre estil (per exemple, el club de física), crea una
// carpeta dins de temes/ amb fonts.css, tema.css i tema.js, i canvia el nom d'aquí.
// «id» és el prefix del que es desa al navegador (i ha de lligar amb CACHE, a sw.js): si el canvies, el
// que ja hi havia desat no es troba.
window.CONFIG = { tema: 'era-atomica', id: 'tertulia' };
CONFIG.ruta = `temes/${CONFIG.tema}/`;

for (const css of ['fonts.css', 'tema.css']) document.write(`<link rel="stylesheet" href="${CONFIG.ruta}${css}">`);
document.write(`<script src="${CONFIG.ruta}tema.js"><\/script>`);
