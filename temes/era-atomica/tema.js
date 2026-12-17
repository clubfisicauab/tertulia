// Tema de la Tertúlia Atòmica: textos, logos, retalls del collage i plantilla de sessió.
// El motor (app/motor/) no sap res de la tertúlia: tot el que és propi d'aquesta activitat és aquí.
window.TEMA = {
  nom: 'Tertúlia Atòmica',

  logos: ['img/logos/uab.png', 'img/logos/ifae.png', 'img/logos/cccb.png'],

  textos: {
    recollides: 'Què volem preguntar als experts?',
  },

  // Fons que es poden triar a cada fitxa. Les classes (fons-groc...) són a tema.css; el blau és el
  // de sempre i no en té. fonsPerDefecte: el que fa servir cada tipus si no se'n tria cap.
  fons: [['blau', 'Blau'], ['groc', 'Groc'], ['negre', 'Negre'], ['blanc', 'Blanc']],
  fonsPerDefecte: { 'pregunta-temps': 'groc' },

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
