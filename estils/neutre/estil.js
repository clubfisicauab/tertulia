// Un estil sense marca de ningú, per a sessions que no són de cap exposició.
ESTILS.neutre = {
  nom: 'Neutre',
  mostra: ['#EEF0F3', '#161A25', '#FF8A3D'],
  fons: [['clar', 'Gris clar'], ['blanc', 'Blanc'], ['taronja', 'Taronja'], ['negre', 'Fosc']],
  fonsPerDefecte: { 'pregunta-temps': 'taronja' },
  colors: ['#161A25', '#EEF0F3', '#FF8A3D', '#7CB4FF', '#FFFFFF'],
  dissenys: [
    { nom: 'Foto i text', fons: 'clar', elements: [
      { mena: 'imatge', x: 50, y: 0, w: 50, h: 56.25 },
      { mena: 'text', camp: 'bloc', lletra: 'text', mida: 1.6, pes: 800, color: '#B8480C', x: 4, y: 3 },
      { mena: 'text', lletra: 'titol', mida: 4.8, x: 4, y: 13, w: 42, text: 'Una frase que acompanya la foto' },
      { mena: 'text', lletra: 'text', mida: 2.2, x: 4, y: 36, w: 40, text: 'Una o dues línies més, si cal.' },
    ] },
    { nom: 'Dada gran', fons: 'negre', elements: [
      { mena: 'text', camp: 'bloc', lletra: 'text', mida: 1.6, pes: 800, color: '#FF8A3D', x: 4, y: 3 },
      { mena: 'text', lletra: 'titol', mida: 19, x: 4, y: 8, w: 92, text: '1 de 3' },
      { mena: 'text', lletra: 'text', mida: 3.6, pes: 700, x: 4.6, y: 33.5, w: 62, text: 'Què compta aquesta xifra, en una frase' },
      { mena: 'text', lletra: 'peu', mida: 2, x: 4.6, y: 49.5, w: 60, text: "D'on surt la dada" },
    ] },
  ],
};
