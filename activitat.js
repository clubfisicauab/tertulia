// L'activitat: tots els textos propis de la Tertúlia Atòmica i com comença una sessió nova. El motor (motor/) no en
// sap res, i com es veu el que es projecta és a estils/. Per fer servir l'app per a una altra cosa, canvia això.
window.ACTIVITAT = {
  nom: 'Tertúlia Atòmica',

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

  // Els documents que queden de la sessió (motor/documents.js). «entrada» explica el document a qui el rep. El retall
  // de cada capçalera és de l'estil.
  documents: {
    registre: { titol: 'Registre de la conversa' },
    preguntes: {
      titol: 'Preguntes per als experts',
      entrada: "Les van acordar el públic i l'equip en acabar la tertúlia. No hi busquem consens: una pregunta també pot recollir un desacord o una inquietud compartida.",
    },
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
