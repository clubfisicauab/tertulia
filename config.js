// Què carrega l'app. L'activitat (textos i sessió nova) és a activitat.js; els estils del que es projecta, a estils/,
// i cada sessió diu quin fa servir. Per afegir-ne un: una carpeta amb estil.js i estil.css, i el seu nom aquí.
//   nom    com es diu l'app
//   estil  el de les sessions que no en diuen cap (les d'abans que es pogués triar)
//   id     prefix del que es desa al navegador (i ha de lligar amb CACHE, a sw.js): si el canvies, el que ja hi
//          havia desat no es troba
window.CONFIG = { id: 'tertulia', nom: 'Tapestry', estils: ['era-atomica', 'neutre', 'club'], estil: 'era-atomica' };
window.ESTILS = {};

for (const css of ['fonts/fonts.css', 'motor/aparenca.css', 'estils/era-atomica/fonts.css', ...CONFIG.estils.map((e) => `estils/${e}/estil.css`)]) document.write(`<link rel="stylesheet" href="${css}">`);
for (const js of ['activitat.js', 'motor/aparenca.js', ...CONFIG.estils.map((e) => `estils/${e}/estil.js`)]) document.write(`<script src="${js}"><\/script>`);
