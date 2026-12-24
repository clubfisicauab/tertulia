// L'estil del club de física. img/logo.png és el logo sencer; img/corbes.png, només les
// corbes i el punt, per posar-les sobre un fons fosc. Els colors són a estil.css.
ESTILS.club = {
  nom: 'Club de física',
  mostra: ['#0B1538', '#FFFFFF', '#D8AB38'],
  fons: [['mari', 'Blau marí'], ['blanc', 'Blanc'], ['daurat', 'Daurat'], ['negre', 'Negre']],
  fonsPerDefecte: { 'pregunta-temps': 'daurat' },
  colors: ['#0B1538', '#D8AB38', '#FFFFFF', '#0D0D0D'],
  biblioteca: [{ nom: 'Logo', peces: ['img/logo.png', 'img/corbes.png'] }],
  documents: {
    registre: [{ img: 'img/corbes.png', css: 'right:14mm;top:10mm;width:44mm' }],
    preguntes: [{ img: 'img/corbes.png', css: 'right:14mm;top:10mm;width:44mm' }],
  },
  decoracions: {
    portada: [[{ img: 'img/corbes.png', css: 'right:5vw;top:11.5vw;width:32vw' }]],
    pregunta: [[{ img: 'img/corbes.png', css: 'right:-7vw;bottom:-9vw;width:30vw' }]],
    llista: [[{ img: 'img/corbes.png', css: 'right:4vw;bottom:3.4vw;width:9vw' }]],
    text: [[{ img: 'img/corbes.png', css: 'right:-7vw;bottom:-9vw;width:30vw' }]],
    recollides: [[{ img: 'img/corbes.png', css: 'right:4vw;bottom:3.4vw;width:9vw' }]],
    temporitzador: [[{ img: 'img/corbes.png', css: 'right:4vw;bottom:3.4vw;width:9vw' }]],
  },
  dissenys: [
    { nom: 'Foto i text', fons: 'mari', elements: [
      { mena: 'imatge', x: 50, y: 0, w: 50, h: 56.25 },
      { mena: 'text', camp: 'bloc', lletra: 'text', mida: 1.6, pes: 800, color: '#D8AB38', x: 4, y: 3 },
      { mena: 'text', lletra: 'titol', mida: 4.8, x: 4, y: 13, w: 42, text: 'Una frase que acompanya la foto' },
      { mena: 'text', lletra: 'text', mida: 2.2, x: 4, y: 36, w: 40, text: 'Una o dues línies més, si cal.' },
    ] },
  ],
};
