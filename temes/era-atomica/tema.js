// Tema de la Tertúlia Atòmica: textos, logos, retalls del collage i plantilla de sessió.
// El motor (app/motor/) no sap res de la tertúlia: tot el que és propi d'aquesta activitat és aquí.
window.TEMA = {
  nom: 'Tertúlia Atòmica',

  logos: ['img/logos/uab.png', 'img/logos/ifae.png', 'img/logos/cccb.png'],

  // La imatge de la pantalla d'inici de la taula.
  inici: 'img/collage/ma-atom.png',

  textos: {
    recollides: 'Què volem preguntar als experts?',
  },

  // La vista del moderador (motor/moderador.js): què fer quan queden dos minuts, i frases per ajudar a parlar.
  moderador: {
    tanca: 'Ves tancant i dona pas al relator.',
    ajudaTitol: 'Les tres E',
    ajudes: [
      ['Enunciar', 'Com ho diries en una frase?'],
      ['Explicar', 'Per què ho veus així?'],
      ['Exemplificar', "Te'n ve al cap algun exemple?"],
    ],
  },

  // Els documents que queden de la sessió (motor/documents.js). «entrada» explica el document a qui el rep.
  // Els retalls van a la capçalera blava, amb mides de paper.
  documents: {
    registre: {
      titol: 'Registre de la conversa',
      retalls: [{ img: 'img/collage/ma-atom.png', css: 'right:12mm;bottom:-9mm;width:44mm' }],
    },
    preguntes: {
      titol: 'Preguntes per als experts',
      entrada: "Les van acordar el públic i l'equip en acabar la tertúlia. No hi busquem consens: una pregunta també pot recollir un desacord o una inquietud compartida.",
      retalls: [{ img: 'img/collage/nuvol-esquerra.png', css: 'right:-8mm;top:-2mm;width:62mm' }],
    },
  },

  // Sorpresa opcional quan s'acaba el temps (es tria al temporitzador i surt una de cada N vegades).
  // «fitxer» hi posa la funció dibuixa(caixa); «so» és un dels de motor/sons.js; durada en segons.
  sorpresa: {
    nom: 'Detonació atòmica', text: "S'ha acabat el temps",
    fitxer: 'detonacio.js', so: 'explosio', durada: 7,
  },

  // Fons que es poden triar a cada fitxa. Les classes (fons-groc...) són a tema.css; el blau és el
  // de sempre i no en té. fonsPerDefecte: el que fa servir cada tipus si no se'n tria cap.
  fons: [['blau', 'Blau'], ['groc', 'Groc'], ['negre', 'Negre'], ['blanc', 'Blanc']],
  fonsPerDefecte: { 'pregunta-temps': 'groc' },

  // El que ofereix l'editor de fitxes lliures: imatges i colors.
  colors: ['#60C0D0', '#F8F058', '#B80C12', '#0D0D0D', '#FFFFFF'],
  biblioteca: [
    { nom: 'Retalls', peces: ['ma-atom', 'nuvol-dret', 'nuvol-esquerra', 'raigs-dalt', 'turing-regle', 'poliedre', 'estrella'].map((x) => `img/collage/${x}.png`) },
    { nom: 'Logos', peces: ['uab', 'ifae', 'cccb'].map((x) => `img/logos/${x}.png`) },
  ],

  // Fitxes lliures ja començades, per canviar-ne el que calgui. Format dels elements: motor/llenc.js.
  dissenys: [
    { nom: 'Foto i text', fons: 'blau', elements: [
      { mena: 'imatge', x: 50, y: 0, w: 50, h: 56.25 },
      { mena: 'text', camp: 'bloc', lletra: 'text', mida: 1.6, pes: 800, color: 'titol', x: 4, y: 3 },
      { mena: 'text', lletra: 'titol', mida: 4.4, x: 4, y: 13, w: 42, text: 'Una frase que acompanya la foto' },
      { mena: 'text', lletra: 'text', mida: 2.2, x: 4, y: 36, w: 40, text: 'Una o dues línies més, si cal.' },
    ] },
    { nom: 'Dues mirades', fons: 'negre', elements: [
      { mena: 'imatge', x: 0, y: 0, w: 49.8, h: 56.25 },
      { mena: 'imatge', x: 50.2, y: 0, w: 49.8, h: 56.25 },
      { mena: 'text', lletra: 'titol', mida: 3.6, x: 4, y: 46, color: '#0D0D0D', farcit: '#60C0D0', text: 'Salvació' },
      { mena: 'text', lletra: 'titol', mida: 3.6, x: 54.2, y: 46, color: '#0D0D0D', farcit: '#F8F058', text: 'Amenaça' },
    ] },
    { nom: 'Dada gran', fons: 'groc', elements: [
      { mena: 'text', camp: 'bloc', lletra: 'text', mida: 1.6, pes: 800, color: 'titol', x: 4, y: 3 },
      { mena: 'text', lletra: 'titol', mida: 19, x: 4, y: 8, w: 92, text: '1 de 3' },
      { mena: 'text', lletra: 'text', mida: 3.6, pes: 700, x: 4.6, y: 33.5, w: 62, text: 'Què compta aquesta xifra, en una frase' },
      { mena: 'text', lletra: 'peu', mida: 2, x: 4.6, y: 49.5, w: 60, text: "D'on surt la dada" },
    ] },
    { nom: 'Línia del temps', fons: 'blau', elements: [
      { mena: 'text', lletra: 'titol', mida: 4, x: 4, y: 6, w: 80, text: "Vuitanta anys d'àtoms" },
      { mena: 'forma', forma: 'fletxa', x: 4, y: 30, w: 92, h: 3, gruix: 0.5 },
      ...[['1945', 'Hiroshima i Nagasaki'], ['1954', 'Primera central, a Óbninsk'], ['1979', 'Three Mile Island'], ['1986', 'Txernòbil'], ['2011', 'Fukushima']].flatMap(([any, que], i) => [
        { mena: 'forma', forma: 'cercle', x: 5 + i * 18, y: 30.25, w: 2.5, h: 2.5, farcit: 'titol' },
        { mena: 'text', lletra: 'titol', mida: 3, x: 4.6 + i * 18, y: 24.5, text: any },
        { mena: 'text', lletra: 'text', mida: 2, x: 4.6 + i * 18, y: 35, w: 15, text: que },
      ]),
    ] },
    { nom: 'Pausa', fons: 'groc', elements: [
      { mena: 'text', lletra: 'titol', mida: 5.6, x: 4, y: 9, w: 92, text: 'Tornem de seguida' },
      { mena: 'text', camp: 'temps', lletra: 'text', mida: 17, pes: 800, x: 2.6, y: 22 },
      { mena: 'forma', forma: 'regle', x: 4, y: 47, w: 92, h: 3, gruix: 0.3 },
    ] },
  ],

  // Retalls del collage per a cada tipus de pantalla. Si n'hi ha diverses variants, cada bloc en fa
  // servir una de diferent, perquè el públic noti que ha canviat de bloc. Mides en vw.
  decoracions: {
    portada: [[
      { img: 'img/collage/raigs-dalt.png', css: 'right:-27vw;top:-4vw;width:62vw' },
      { img: 'img/collage/ma-atom.png', css: 'right:9vw;bottom:-6vw;width:25vw' },
    ]],
    pregunta: [
      [
        { img: 'img/collage/turing-regle.png', css: 'left:-3vw;bottom:-3.5vw;width:40vw' },
        { img: 'img/collage/estrella.png', css: 'right:10vw;top:13vw;width:7vw' },
      ],
      [
        { img: 'img/collage/nuvol-dret.png', css: 'right:-6vw;top:-5vw;width:38vw' },
        { img: 'img/collage/poliedre.png', css: 'right:5vw;bottom:-3vw;width:15vw' },
      ],
      [
        { img: 'img/collage/ma-atom.png', css: 'right:3vw;bottom:-6vw;width:26vw' },
      ],
      [
        { img: 'img/collage/raigs-dalt.png', css: 'right:-30vw;top:-5vw;width:58vw' },
        { img: 'img/collage/estrella.png', css: 'right:8vw;bottom:9vw;width:6vw' },
      ],
    ],
    llista: [[
      { img: 'img/collage/poliedre.png', css: 'right:4vw;top:3vw;width:11vw' },
    ]],
    text: [[
      { img: 'img/collage/nuvol-dret.png', css: 'right:-8vw;top:-6vw;width:34vw' },
    ]],
    recollides: [[
      { img: 'img/collage/estrella.png', css: 'right:7vw;top:8vw;width:6vw' },
    ]],
    temporitzador: [[
      { img: 'img/collage/turing-regle.png', css: 'left:-3vw;bottom:-3.5vw;width:40vw' },
    ]],
  },

  principis: [
    'Ningú no és expert en tot. Aquí venim a aprendre.',
    'Totes les preguntes són benvingudes. No cal tenir les respostes.',
    'La curiositat és el nostre punt de partida.',
    'Totes les veus i tots els coneixements hi tenen lloc.',
    'Podem pensar diferent, però ens escoltem amb respecte.',
    'No venim a convèncer, sinó a compartir i qüestionar.',
    "No cal arribar a conclusions: pensar plegats ja és una manera d'avançar.",
  ],

  // Sessió nova: introducció, quatre blocs de 15 minuts i conclusions.
  plantilla() {
    const id = () => Math.random().toString(36).slice(2, 9);
    const bloc = (n) => ({
      id: id(), nom: `Bloc ${n}`, durada: 15, persona: '', recollida: '',
      fitxes: [{ id: id(), tipus: 'pregunta', text: '', detall: '' }],
    });
    return {
      format: 1,
      activitat: 'Tertúlia Atòmica',
      titol: 'Títol de la sessió',
      etiqueta: 'Sessió',
      data: '',
      preguntesFinals: [],
      seccions: [
        {
          id: id(), nom: 'Introducció', durada: 5,
          fitxes: [
            { id: id(), tipus: 'portada' },
            { id: id(), tipus: 'llista', titol: 'Set principis per pensar plegats', items: [...this.principis] },
          ],
        },
        bloc(1), bloc(2), bloc(3), bloc(4),
        {
          id: id(), nom: 'Conclusions', durada: 25,
          fitxes: [{ id: id(), tipus: 'recollides' }],
        },
      ],
    };
  },
};
