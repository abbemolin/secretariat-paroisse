// Chants de la paroisse relevés sur les feuilles de messe de 2025 et 2026 : titre et numéro de page du carnet.
// Les paroles des chants « texte entier » ne sont pas ici (dépôt public) : elles viennent du Drive (action feuille.chants).
export const ASPERGES = ["Asperges me I p. 39", "Asperges me II p. 39", "Asperges me III p. 40", "Vidi aquam p. 40"]
export const KYRIE = ["Kyrie & Gloria I p. 41", "Kyrie II p. 43", "Kyrie & Gloria IV p. 45", "Kyrie & Gloria VIII p. 47", "Kyrie & Gloria IX p. 49", "Kyrie & Gloria XI p. 53", "Kyrie XI p. 53", "Kyrie & Gloria XII p. 55", "Kyrie XII p. 55", "Kyrie XVII p. 57", "Kyrie XVIII p. 58"]
export const SANCTUS = ["Sanctus & Agnus I p. 42", "Sanctus & Agnus IV p. 46", "Sanctus & Agnus VIII p. 48", "Sanctus & Agnus IX p. 50", "Sanctus & Agnus XI p. 54", "Sanctus & Agnus XII p. 56", "Sanctus & Agnus XVII p. 57", "Sanctus & Agnus XVIII p. 59"]
export const CREDO = ["Credo I p. 60", "Credo III p. 61", "Credo IV p. 63"]
export const MARIALES = ["Alma Redemptoris Mater p. 1001", "Ave Regina cælorum p. 1001", "Regina cæli p. 1002", "Salve Regina p. 1002"]
export const CANTIQUES = ["Rorate cæli desuper p. 101", "Nun komm der Heiden Heiland / Toi qui viens pour tout sauver p. 105", "O Heiland, reiss die Himmel auf p. 106", "Es kommt ein Schiff p. 107", "Veni, veni Emmanuel p. 108", "Venez, divin Messie p. 110", "Laissez paître vos bêtes p. 111", "Les anges dans nos campagnes p. 114", "Chantons à Dieu p. 115", "In dulci jubilo p. 117", "Puer nobis nascitur p. 118", "Puer natus in Bethlehem p. 119", "Adeste fideles p. 121", "Il est né le divin Enfant p. 122", "O du fröhliche p. 123", "Attende Domine p. 202", "Parce Domine p. 203", "Herr, ich habe missgehandelt / Du cœur de notre misère p. 204", "Wer nur den lieben Gott / J’avais péché p. 206", "Du fond de ma misère p. 207", "Prends pitié de moi, Seigneur p. 208", "Ô Croix dressée sur le monde p. 209", "O Haupt voll Blut p. 210", "Salve festa dies p. 302", "O filii et filiæ p. 303", "Christ ist erstanden p. 307", "Wir wollen alle fröhlich sein p. 310", "À toi la gloire p. 311", "Louons le Dieu puissant p. 311", "Chantez au Seigneur p. 312", "Heut’ ist gefahren Gottes Sohn p. 314", "Viens, Esprit de sainteté p. 402", "Komm, ach komm, o Tröster p. 405", "Alleluia, alleluia p. 506", "Lauda Jerusalem p. 507", "Grosser Gott p. 508", "Lobe den Herren / Grand Dieu, soyez béni p. 509", "Peuples, criez de joie p. 509", "Terre entière, chante ta joie p. 511", "Chantons à Dieu ce chant nouveau p. 515", "Nous chanterons pour toi p. 516", "Nous adorons, ô Trinité p. 516", "Ubi caritas p. 602", "Lauda Sion p. 603", "Pain véritable p. 605", "Tu es mon berger p. 609", "Le Seigneur Jésus lui-même / Ô Jésus, quand tu t’abaisses p. 610", "Invisible, ô toi, lumière p. 615", "Tantum ergo p. 624", "Peuple de Dieu, cité de l’Emmanuel p. 801", "Ô Seigneur, comment reconnaître p. 804", "En marchant vers toi, Seigneur p. 806", "Je crois en toi, mon Dieu p. 810", "En toi, Seigneur, mon espérance p. 814", "Insondable, la tendresse de mon Seigneur p. 815", "Christus vincit p. 818", "Dieu, nous te louons p. 901", "Ô Roi de gloire p. 901", "Heureux les pauvres p. 901", "Ihr Freunde Gottes allzugleich p. 902", "Autour du trône de l’Agneau p. 903", "O sanctissima p. 1007", "Sub tuum præsidium p. 1008", "Salve Mater misericordiæ p. 1009", "Soyez béni, Seigneur p. 1015", "Vierge sainte, Dieu t’a choisie p. 1016", "Les saints et les anges p. 1017", "Chez nous, soyez Reine p. 1018", "Vierge de lumière p. 1023", "Maria zu lieben / Ô Vierge chérie p. 1024", "Sei gegrüsst, o Jungfrau rein p. 1024", "De votre aide, Vierge Marie p. 1028", "Ave Maria de Fatima p. 1030", "Regina cæli jubila p. 1034", "Archange de lumière p. 1101"]

const plat = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/æ/gi, 'ae').replace(/œ/gi, 'oe').toLowerCase().replace(/[^a-z0-9 ]/g, '')
export const trier = (l) => [...l].sort((a, b) => plat(a).localeCompare(plat(b)))

/** Emplacements de chant de la feuille. texte : peut recevoir un chant avec ses paroles. neuf : ajout pour la messe de 9 h. */
export const EMPLACEMENTS = {
  entree: { nom: 'Chant d’entrée', liste: 'cantiques', texte: true },
  asperges: { nom: 'Aspersion', liste: 'asperges' },
  kyrie: { nom: 'Kyrie et Gloria', liste: 'kyrie' },
  kyrie9: { nom: '9h : Kyrie et Gloria', liste: 'kyrie', neuf: true },
  credo: { nom: 'Credo', liste: 'credo' },
  offertoire: { nom: 'Pendant l’offertoire', libre: true },
  offertoire9: { nom: '9h : offertoire', libre: true, neuf: true },
  sanctus: { nom: 'Sanctus et Agnus', liste: 'sanctus' },
  sanctus9: { nom: '9h : Sanctus et Agnus', liste: 'sanctus', neuf: true },
  communion: { nom: 'Chant de communion', liste: 'cantiques', texte: true },
  communion9: { nom: '9h : chant de communion', liste: 'cantiques', texte: true, neuf: true },
  mariale: { nom: 'Antienne à la Vierge', liste: 'mariales' },
  mariale9: { nom: '9h : antienne à la Vierge', liste: 'mariales', neuf: true },
  sortie: { nom: 'Chant de sortie', liste: 'cantiques', texte: true }
}
export const LISTES = { asperges: ASPERGES, kyrie: KYRIE, sanctus: SANCTUS, credo: CREDO, mariales: MARIALES, cantiques: trier(CANTIQUES) }
