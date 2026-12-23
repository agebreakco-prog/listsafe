/*
 * ListSafe engine - EU product-compliance pre-check for marketplace listings.
 * Proof of concept for the NeuraViz AI Challenge 2026-27 (author: Mick Paja).
 *
 * Pipeline (same shape as the proposal):
 *   1. extractFeatures(listing)  -> product features + evidence (multilingual lexicon;
 *      the JSON shape is the slot the LLM extractor fills in the full system)
 *   2. RULES                      -> deterministic obligations, each with citations
 *   3. citation gate              -> any finding whose citation is not in SOURCES is dropped
 *   4. fix draft                  -> text block + standard warnings in the target languages
 *
 * Runs in the browser (window.ListSafe) and in Node (module.exports). No network, no keys.
 * NOT LEGAL ADVICE: guidance to help a seller find gaps; the seller decides and verifies.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ListSafe = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var CORPUS_DATE = '2026-12-20';

  // ------------------------------------------------------------------ sources
  // Every finding must cite one of these. URL = official text (EUR-Lex ELI or national portal).
  var SOURCES = {
    GPSR: { short: 'GPSR', title: 'Regulation (EU) 2023/988 on general product safety (applies from 13 Dec 2024)', url: 'https://eur-lex.europa.eu/eli/reg/2023/988/oj' },
    MSR: { short: 'Reg. 2019/1020', title: 'Regulation (EU) 2019/1020 on market surveillance and compliance of products', url: 'https://eur-lex.europa.eu/eli/reg/2019/1020/oj' },
    NLF: { short: 'Reg. 765/2008', title: 'Regulation (EC) No 765/2008 (accreditation and market surveillance; CE marking principles)', url: 'https://eur-lex.europa.eu/eli/reg/2008/765/oj' },
    TSD: { short: 'Toy Safety Directive', title: 'Directive 2009/48/EC on the safety of toys', url: 'https://eur-lex.europa.eu/eli/dir/2009/48/oj' },
    TSR: { short: 'Toy Safety Regulation', title: 'Regulation (EU) 2025/2509 on the safety of toys (in force 1 Jan 2026, applies from 1 Aug 2030)', url: 'https://eur-lex.europa.eu/eli/reg/2025/2509/oj' },
    LVD: { short: 'LVD', title: 'Directive 2014/35/EU (Low Voltage Directive)', url: 'https://eur-lex.europa.eu/eli/dir/2014/35/oj' },
    EMC: { short: 'EMC', title: 'Directive 2014/30/EU (Electromagnetic Compatibility)', url: 'https://eur-lex.europa.eu/eli/dir/2014/30/oj' },
    ROHS: { short: 'RoHS', title: 'Directive 2011/65/EU (restriction of hazardous substances in EEE)', url: 'https://eur-lex.europa.eu/eli/dir/2011/65/oj' },
    RED: { short: 'RED', title: 'Directive 2014/53/EU (Radio Equipment Directive)', url: 'https://eur-lex.europa.eu/eli/dir/2014/53/oj' },
    CHG: { short: 'Common charger', title: 'Directive (EU) 2022/2380 amending Directive 2014/53/EU (common charger, USB-C)', url: 'https://eur-lex.europa.eu/eli/dir/2022/2380/oj' },
    WEEE: { short: 'WEEE', title: 'Directive 2012/19/EU on waste electrical and electronic equipment', url: 'https://eur-lex.europa.eu/eli/dir/2012/19/oj' },
    BATT: { short: 'Batteries Reg.', title: 'Regulation (EU) 2023/1542 concerning batteries and waste batteries', url: 'https://eur-lex.europa.eu/eli/reg/2023/1542/oj' },
    ELAB: { short: 'Energy labelling', title: 'Regulation (EU) 2017/1369 (energy labelling framework)', url: 'https://eur-lex.europa.eu/eli/reg/2017/1369/oj' },
    ELAB_LS: { short: 'Reg. 2019/2015', title: 'Delegated Regulation (EU) 2019/2015 (energy labelling of light sources)', url: 'https://eur-lex.europa.eu/eli/reg_del/2019/2015/oj' },
    LASER: { short: 'Decision 2014/59/EU', title: 'Commission Decision 2014/59/EU (safety requirements for laser products for consumers)', url: 'https://eur-lex.europa.eu/eli/dec/2014/59/oj' },
    TEX: { short: 'Textile Reg.', title: 'Regulation (EU) No 1007/2011 on textile fibre names and labelling', url: 'https://eur-lex.europa.eu/eli/reg/2011/1007/oj' },
    FOOTWEAR: { short: 'Dir. 94/11/EC', title: 'Directive 94/11/EC on labelling of materials of footwear', url: 'https://eur-lex.europa.eu/eli/dir/1994/11/oj' },
    COSM: { short: 'Cosmetics Reg.', title: 'Regulation (EC) No 1223/2009 on cosmetic products', url: 'https://eur-lex.europa.eu/eli/reg/2009/1223/oj' },
    COSM_CLAIMS: { short: 'Reg. 655/2013', title: 'Regulation (EU) No 655/2013 (common criteria for cosmetic claims)', url: 'https://eur-lex.europa.eu/eli/reg/2013/655/oj' },
    FCM: { short: 'FCM Framework', title: 'Regulation (EC) No 1935/2004 on materials in contact with food', url: 'https://eur-lex.europa.eu/eli/reg/2004/1935/oj' },
    PLASTIC_FCM: { short: 'Reg. 10/2011', title: 'Regulation (EU) No 10/2011 on plastic food contact materials', url: 'https://eur-lex.europa.eu/eli/reg/2011/10/oj' },
    CERAMIC_FCM: { short: 'Dir. 84/500/EEC', title: 'Council Directive 84/500/EEC on ceramic articles in contact with food', url: 'https://eur-lex.europa.eu/eli/dir/1984/500/oj' },
    BPA: { short: 'Reg. 2024/3190', title: 'Regulation (EU) 2024/3190 on bisphenols in food contact materials', url: 'https://eur-lex.europa.eu/eli/reg/2024/3190/oj' },
    REACH: { short: 'REACH', title: 'Regulation (EC) No 1907/2006 (REACH), Annex XVII restrictions', url: 'https://eur-lex.europa.eu/eli/reg/2006/1907/oj' },
    UCPD: { short: 'UCPD', title: 'Directive 2005/29/EC on unfair commercial practices', url: 'https://eur-lex.europa.eu/eli/dir/2005/29/oj' },
    ECGT: { short: 'Dir. 2024/825', title: 'Directive (EU) 2024/825 empowering consumers for the green transition (applies from 27 Sep 2026)', url: 'https://eur-lex.europa.eu/eli/dir/2024/825/oj' },
    BPR: { short: 'BPR', title: 'Regulation (EU) No 528/2012 on biocidal products (treated articles)', url: 'https://eur-lex.europa.eu/eli/reg/2012/528/oj' },
    MDR: { short: 'MDR', title: 'Regulation (EU) 2017/745 on medical devices', url: 'https://eur-lex.europa.eu/eli/reg/2017/745/oj' },
    PID: { short: 'Price Indication Dir.', title: 'Directive 98/6/EC on price indication, Art. 6a (inserted by Directive (EU) 2019/2161)', url: 'https://eur-lex.europa.eu/eli/dir/1998/6/oj' },
    VAT: { short: 'VAT Directive', title: 'Council Directive 2006/112/EC (distance sales, One-Stop-Shop)', url: 'https://eur-lex.europa.eu/eli/dir/2006/112/oj' },
    PPWR: { short: 'PPWR', title: 'Regulation (EU) 2025/40 on packaging and packaging waste (applies from 12 Aug 2026)', url: 'https://eur-lex.europa.eu/eli/reg/2025/40/oj' },
    DE_VERPACKG: { short: 'VerpackG (DE)', title: 'Verpackungsgesetz - German Packaging Act (LUCID register)', url: 'https://www.gesetze-im-internet.de/verpackg/' },
    DE_ELEKTROG: { short: 'ElektroG (DE)', title: 'Elektro- und Elektronikgerätegesetz - German WEEE Act (stiftung ear)', url: 'https://www.gesetze-im-internet.de/elektrog_2015/' },
    DE_BATTDG: { short: 'BattDG (DE)', title: 'Batterierecht-Durchführungsgesetz - German battery law (stiftung ear register)', url: 'https://www.stiftung-ear.de/' },
    DE_STVZO: { short: 'StVZO (DE)', title: 'Straßenverkehrs-Zulassungs-Ordnung, \u00a767 (bicycle lighting) and \u00a722a (type approval)', url: 'https://www.gesetze-im-internet.de/stvzo_2012/__67.html' },
    FR_ENV: { short: 'Code de l\u2019environnement (FR)', title: 'French Environmental Code - EPR (Art. L541-10-1), Triman/Info-tri (Art. L541-9-3), unique identifier IDU (Art. L541-10-13)', url: 'https://www.legifrance.gouv.fr/codes/texte_lc/LEGITEXT000006074220/' },
    PPE: { short: 'PPE Reg.', title: 'Regulation (EU) 2016/425 on personal protective equipment', url: 'https://eur-lex.europa.eu/eli/reg/2016/425/oj' },
    UK_GUIDE: { short: 'UK product marking', title: 'UK Government guidance: using the UKCA marking (CE accepted in GB for most goods)', url: 'https://www.gov.uk/guidance/using-the-ukca-marking' }
  };

  var EU = ['AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE'];
  var LANG = { AT: 'de', DE: 'de', LU: 'fr', FR: 'fr', BE: 'nl', NL: 'nl', ES: 'es', IT: 'it', PL: 'pl', EE: 'et', SE: 'sv', IE: 'en', MT: 'en', CY: 'el', GR: 'el', PT: 'pt', CZ: 'cs', SK: 'sk', SI: 'sl', HR: 'hr', HU: 'hu', RO: 'ro', BG: 'bg', LV: 'lv', LT: 'lt', FI: 'fi', DK: 'da', GB: 'en', XI: 'en' };

  // Standard toy warning (Directive 2009/48/EC Annex V Part B point 1) in common seller languages.
  var TOY_WARNING = {
    en: 'Warning! Not suitable for children under 36 months. Small parts. Choking hazard.',
    de: 'Achtung! Nicht f\u00fcr Kinder unter 36 Monaten geeignet. Kleine Teile. Erstickungsgefahr.',
    fr: 'Attention ! Ne convient pas aux enfants de moins de 36 mois. Petits \u00e9l\u00e9ments. Danger d\u2019\u00e9touffement.',
    es: '\u00a1Advertencia! No conveniente para ni\u00f1os menores de 36 meses. Piezas peque\u00f1as. Peligro de asfixia.',
    it: 'Avvertenza! Non adatto a bambini di et\u00e0 inferiore a 36 mesi. Piccole parti. Pericolo di soffocamento.',
    nl: 'Waarschuwing! Niet geschikt voor kinderen jonger dan 36 maanden. Kleine onderdelen. Verstikkingsgevaar.',
    pl: 'Ostrze\u017cenie! Nieodpowiednie dla dzieci poni\u017cej 36 miesi\u0119cy. Ma\u0142e cz\u0119\u015bci. Ryzyko zad\u0142awienia.',
    et: 'Hoiatus! Ei sobi alla 36 kuu vanustele lastele. V\u00e4ikesed osad. L\u00e4mbumisoht.',
    sv: 'Varning! Inte l\u00e4mplig f\u00f6r barn under 36 m\u00e5nader. Sm\u00e5 delar. Kv\u00e4vningsrisk.'
  };
  var COIN_WARNING = {
    en: 'Warning! Keep batteries out of reach of children. Swallowing a button/coin battery can cause severe internal chemical burns within 2 hours. If you suspect a battery has been swallowed or placed inside any part of the body, seek medical help immediately.',
    de: 'Achtung! Batterien von Kindern fernhalten. Das Verschlucken einer Knopfzelle kann innerhalb von 2 Stunden schwere innere Ver\u00e4tzungen verursachen. Bei Verdacht auf Verschlucken sofort \u00e4rztliche Hilfe suchen.',
    fr: 'Attention ! Tenir les piles hors de port\u00e9e des enfants. L\u2019ingestion d\u2019une pile bouton peut provoquer de graves br\u00fblures internes en 2 heures. En cas de doute, consulter imm\u00e9diatement un m\u00e9decin.'
  };

  // ------------------------------------------------------------------ helpers
  function rx(src) { return new RegExp(src, 'i'); }
  function find(re, text) { var m = text.match(re); return m ? m[0] : null; }
  function norm(s) { return String(s || '').replace(/\s+/g, ' ').trim(); }

  // Remove phrases where a device word only names what an accessory is FOR
  // ("router shelf", "remote control holder", "cup holder") so the accessory is not read as the device.
  var ACCESSORY = /\b(wi-?fi router|router|tv box|remote controls?|hair dryer|laptop|keyboard( and mouse)?|mouse|phone|tablet|cup|mug|bottle|lamp)s?\s+(holders?|shelf|shelves|organi[sz]ers?|hangers?|mounts?|stands?|cases?|covers?|pouch|rests?|baskets?|bed tables?|tables?|desks?|warmers?)\b|\b(holders?|shelf|shelves|organi[sz]ers?|hangers?|mounts?|stands?|rests?|baskets?|sleeves?|cases?|pillows?|cushions?)\s+(set\s+)?(of\s+\d+\s+)?(-\s+[\w\s-]*?)?(for|f\u00fcr|pour|dla)\s+(the\s+|your\s+)?(wi-?fi router|router|tv box|remote controls?|hair dryers?|laptops?|keyboard( and mouse)?|mouse|phones?|tablets?|e-readers?|books?)\b|\b(in|for) the (washing machine|dishwasher|microwave|oven)\b|\b(washing machine|dishwasher|microwave|oven)[- ]safe\b|\b(keyboard|mouse)(\s?(\+|and|&)\s?(keyboard|mouse))?\s+(wrist )?rests?\b|\bremote control holder\b|\bwlan router\b|\bf\u00f6hnhalter\b|\bfernbedienungshalter\b/gi;

  // ------------------------------------------------------------------ lexicon
  var L = {
    petProduct: rx('\\b(for|f\u00fcr|pour|dla|para)\\s+(dogs?|cats?|pets?|small pets|birds?|hamsters?|hunde|katzen|psa|kota|chiens?|chats?)\\b|\\b(dog|cat|pet|bird|hamster|puppy|kitten)s?\\s+(toys?|beds?|bowls?|feeders?|harness|carriers?|clothing|sweaters?|outfits?|costumes?|jumpsuits?|scratchers?|trees?|houses?|bandanas?|window beds?|sleeping bags?|exercise wheels?|puzzle box)\\b|\\bsnuffle\\b|scratching post|lick(ing)? mat|leckmatte|treat (dispenser|puzzle)|slow feeder|cat (cave|tunnel|hammock|bed)|hundespielzeug|katzenspielzeug|mata do lizania'),
    animalClothing: rx('\\b(dog|cat|pet|puppy)s?\\s+(clothing|sweaters?|outfits?|costumes?|jumpsuits?|bandanas?|coats?|hoodies?)\\b|costume for dogs|for dogs and cats, adjustable'),
    toyWords: rx('\\b(toys?|soft toy|plush toy|stuffed (animal|toy)|teddy bear|dolls?|dollhouse|puzzles?|jigsaw|building (blocks?|block set|set|bricks?)|block set|rattle|teether|fidget|squishy toy|play ?set|pretend play|playset|walkie[- ]talkies?|busy (book|board)|quiet book|play (tent|gym|mat)|tipi play tent|teepee play tent|rocking (horse|penguin|deer|animal|toy)|balance bike|spielzeug\\w*|kuscheltier\\w*|pl\u00fcschtier\\w*|stofftier\\w*|doudou|jouet|peluche|juguete|giocattolo|zabawk\\w*|pluszak|m\u00e4nguasi|speelgoed|leksak)\\b'),
    plush: rx('\\b(plush|pl\u00fcsch\\w*|stuffed|pluszow\\w*)\\b'),
    animal: rx('\\b(cow|cattle|seal|bunny|rabbit|capybara|cat|kitten|bear|duck|axolotl|penguin|deer|elephant|dachshund|dog|unicorn|panda|sloth|fox|owl|frog|dinosaur|shark|whale|octopus|lamb|sheep|pig|mouse)\\b'),
    plushFunctional: rx('\\b(slippers?|bag|handbag|backpack|warmer|hot water bottle|headrest|card holder|blanket|hats?|earmuffs?|scarf|seat cushion|cushion|bean bag|bed|tunnel|sleeping bag|scratching|roof|collar)\\b'),
    kids: rx('\\b(kids?|child|children|children\'s|toddlers?|bab(y|ies)|infants?|newborns?|boys?|girls?|montessori|kinder|enfants?|ni\u00f1os|bambini|dzieci|lastele|0\\+|3\\+)\\b'),
    kidsPlayDevice: rx('\\b(camera|walkie|microscope|karaoke|microphone|drawing (table|board)|projection drawing|robot|craft kit|fairy garden kit|felt christmas tree)\\b'),
    under3: rx('(\\b\\d{1,2}\\s?(m|months?)\\+|\\b0\\+)|\\b(bab(y|ies)|infants?|newborns?|toddlers?|0-3|teethers?|rattles?|busy book|quiet book|play gym)\\b'),
    puzzle: rx('\\b(puzzle|jigsaw)\\b'),
    ageWarning: rx('not suitable for children under (3|three|36)|under 36 months|nicht f\u00fcr kinder unter (3|36)|ne convient pas aux enfants de moins de (3|36)|no conveniente para ni\u00f1os menores de (3|36)|non adatto a bambini di et\u00e0 inferiore a (3|36)|nieodpowiednie dla dzieci poni\u017cej (3|36)|ei sobi alla (3|36)'),
    notAToy: rx('\\b(not a toy|kein spielzeug|ce n\'est pas un jouet|decoration only|for decoration only|nur zur dekoration)\\b'),
    warningWord: rx('\\b(warning|warnings|caution|achtung|warnhinweis|attention|avertissement|advertencia|avvertenza|ostrze\u017cenie|hoiatus|waarschuwing|varning|safety (information|instructions))\\b'),
    magnet: rx('\\b(magnets?|magnetic|magnetisch|aimant\\w*|magnes\\w*)\\b'),
    softPVC: rx('\\b(pvc|vinyl)\\b'),
    mains: rx('(eu plug|plug eu|uk plug|\\b2[23]0\\s?v\\b|\\b(100|110|220)\\s?-\\s?240\\s?v\\b|\\bmains\\b|power cord|ac adapter|power adapter|netzstecker|\\bstecker\\b|230v|220v)'),
    eee: rx('\\b(led|leds|usb|rechargeable|electric|electrical|electronic|batter(y|ies)|bluetooth|wi-?fi|charger|lamps?|night ?lights?|string lights?|led lights?|motor|speakers?|headphones?|earbuds?|earphones?|fan|heater|heated|heating|kettle|hair dryer|styler|straightener|projector|projection|wireless|remote control|mouse|keyboard|power bank|camera|microscope|massager|massage gun|humidifier|diffuser|alarm clock|wall clock|clock(?!work)|walkie[- ]talkies?|karaoke|microphones?|sings|sewing machine|washing machine|(lcd|led|digital|oled) display|with display|touch ?screen|\\d(\\.\\d)?\\s?(inch|in) screen|digital photo frame|solar(?! system)|lighting|light-up|with lights?|lantern with santa|light ?bulbs?|led bulbs?|e27|gu10|zapper|laser)\\b|\\b(eu plug|220\\s?v|230\\s?v)'),
    notElectric: rx('\\b(hand-?crank knitting|knitting machine with row counter|manual|non-?electric)\\b'),
    radio: rx('\\b(bluetooth|wi-?fi|wlan|2\\.4\\s?g(hz)?|wireless (mics?|microphones?|mouse|keyboard|remote|earbuds?|headphones?|speaker|camera)|rf remote|nfc|gps|zigbee|walkie[- ]talkies?|app (control|alerts?))\\b'),
    battery: rx('\\b(batter(y|ies)|akku|batterie|piles?|bateria|rechargeable|li-?ion|lithium|lipo|aaa?|cr20\\d\\d|lr4[14]|button cell|coin cell|power bank|mah|solar(?! system)|usb/battery)\\b'),
    batteryExcluded: rx('\\b(aa|aaa|batter(y|ies)|piles?)\\b[^.;)]{0,20}\\b(not included|nicht enthalten|non incluses?|excluded)\\b|\\b(without|no|ohne) batter(y|ies)\\b'),
    rechargeable: rx('\\b(rechargeable|usb rechargeable|li-?ion|lithium|lipo|mah|built-in battery|aufladbar|akku)\\b'),
    coinCell: rx('\\b(cr1\\d{3}|cr2\\d{3}|lr4[14]|ag1[03]|sr\\d{3}|button (cell|batter(y|ies))|coin (cell|batter(y|ies))|knopfzelle)\\b'),
    coinWarning: rx('(swallow|ingest|verschluck|avaler)'),
    batteryInfo: rx('\\b(li-?ion|lithium|nimh|alkaline|zinc|cr20\\d\\d|\\d{2,5}\\s?mah|\\d(\\.\\d)?\\s?v (battery|li))\\b'),
    lightSource: rx('\\b(light ?bulbs?|led bulbs?|\\be27\\b|\\be14\\b|\\bgu10\\b|\\bmr16\\b|\\bg9\\b|\\bb22\\b|led tubes?|led strips?)\\b'),
    energyClass: rx('(energy (efficiency )?class\\s?[a-g]\\b|energieeffizienzklasse|classe \u00e9nerg\u00e9tique|eprel)'),
    laser: rx('\\blaser (pointer|pen|light|projector)\\b'),
    textileItem: rx('\\b(towels?|tea towel|blankets?|throw blanket|throws?|scarf|scarves|hats?|beanies?|bucket hat|trapper hat|earflap hat|sleep cap|hood scarf|neck warmer|turtleneck collar|socks|t-?shirts?|hoodies?|sweaters?|jumpers?|dress(es)?|pyjamas?|pajamas?|leggings|pillowcases?|pillow covers?|cushion covers?|bed ?sheets?|duvet covers?|curtains?|aprons?|oven mitts?|ponchos?|wearable (hooded )?blanket|hooded blanket|eye mask|scrunchies?|laundry bags?|wash bags?|rugs?|tree skirt|christmas stocking|tote bags?|rope (storage )?baskets?|cleaning cloths?|microfib(re|er) (towels?|cloths?)|bean bags?|umbrellas?|earmuffs?|laptop sleeves?|handt\u00fccher|handtuch|decke|schal|m\u00fctze|w\u00e4schenetz|r\u0119czniki?|siatki do prania|koc|szalik|czapka|tekk|r\u00e4tik|sall|m\u00fcts)\\b'),
    fibreComp: rx('\\b\\d{1,3}\\s?%\\s?(cotton|polyester|linen|flax|wool|silk|viscose|modal|lyocell|acrylic|polyamide|nylon|elastane|spandex|cashmere|polypropylene|baumwolle|coton|algod\u00f3n|cotone|bawe\u0142na|poliester|we\u0142na|wolle|puuvill|pol\u00fcester)|\\b(cotton|polyester|linen|wool|silk|viscose|polyamide|nylon|acrylic|elastane)\\s?\\d{1,3}\\s?%'),
    badFibreName: rx('\\b(ice silk|milk silk|faux silk|artificial silk|imitation silk|bamboo (fibre|fiber|fabric|cotton)|bamboo\\s?\\d{1,3}\\s?%|\\d{1,3}\\s?%\\s?bamboo|spandex|lycra|microfib(re|er)\\s?\\d{1,3}\\s?%|\\d{1,3}\\s?%\\s?microfib(re|er))\\b'),
    pureClaim: rx('\\b(100\\s?%|pure|all)\\s?(cotton|wool|linen|silk|polyester|baumwolle|coton)\\b'),
    realAnimal: rx('\\b(real fur|genuine fur|genuine leather|real leather|leather trim|feathers?|down filling|rabbit fur|fox fur|mink)\\b'),
    footwear: rx('\\b(slippers?|shoes?|boots|sandals|sneakers|hausschuhe|pantoufles|kapcie)\\b'),
    childClothes: rx('\\b(kids?|child(ren)?|children\'s|bab(y|ies)|toddlers?|boys?|girls?)\\b[^.]{0,30}\\b(hoodie|jacket|coat|sweatshirt|dress|top|trousers|pants|swimsuit|pyjamas?|clothing)\\b'),
    cords: rx('\\b(drawstrings?|cords?|toggles?|kordel)\\b'),
    cosmetic: rx('\\b((face|hand|body|night|day|eye|foot|skin|moisturi[sz]ing|anti-?ag(e|ing)|shaving|nappy|sun) cream|lotion|serum|shampoo|conditioner|lip ?balm|lipstick|mascara|nail polish|perfume|eau de (parfum|toilette)|body wash|shower gel|soap|face mask|sheet mask|sunscreen|moisturi[sz]er|deodorant|toothpaste|hair oil|body oil|bath bomb|body scrub|cosmetics?|make-?up|skin ?care|kosmetik|cosm\u00e9tique|cr\u00e8me (visage|mains|hydratante)|gesichtscreme|handcreme)\\b'),
    cosmeticAccessory: rx('\\b(dispensers?|holders?|dish|organi[sz]ers?|brush(es)?|mirrors?|trays?|pouch|bag|case|empty|refillable bottles?|stand|rack|roller|gua sha|bags?)\\b'),
    inci: rx('\\b(ingredients?|inci|zutaten|ingr\u00e9dients|aqua\\b|sk\u0142ad)\\b'),
    cosmeticMedical: rx('\\b(cures?|heals?|treats?|treatment for|eliminates?|removes? (scars|eczema)|prevents? (acne|infection|hair loss)|anti-?inflammatory|antiseptic|medical)\\b'),
    foodContact: rx('\\b(mugs?|cups?|tumblers?|drinking glass(es)?|glass cups?|plates?|bowls?|lunch ?box(es)?|bento|food (storage|containers?)|water bottles?|drinking bottles?|cutlery|spoons?|forks?|chopsticks|straws?|cutting boards?|chopping boards?|baking (mou?lds?|trays?)|cake mou?lds?|spatulas?|tea infusers?|infuser|tea ?pots?|kettles?|oil (sprayer|mister)|\u00f6lspr\u00fcher|ice cube trays?|serving trays?|saucers?|baby bottles?|sippy cups?|jars?|food contact)\\b'),
    notFood: rx('\\b(hot water bottles?|mug warmer|cup holders?|candle|planter|vase|propagation|bird feeder|toothbrush|pen holder|cat bowls?|dog bowls?|pet bowls?)\\b'),
    plasticFCM: rx('\\b(plastic|pp|polypropylene|acrylic|tritan|polycarbonate|melamine|abs|kunststoff|plastik)\\b'),
    ceramicFCM: rx('\\b(ceramic|porcelain|stoneware|earthenware|keramik|porzellan|c\u00e9ramique)\\b'),
    bambooPlastic: rx('\\bbamboo\\s?(fibre|fiber|powder|composite|melamine)\\b|\\bmelamine\\b[^.]{0,30}\\bbamboo\\b|\\bbamboo\\b[^.]{0,30}\\bmelamine\\b|\\bwheat straw (plastic|fibre|fiber)\\b'),
    polycarbonate: rx('\\b(polycarbonate|pc plastic|bisphenol a)\\b'),
    fcmStatement: rx('(for food contact|glass and fork|glass-and-fork|f\u00fcr lebensmittelkontakt|pour contact alimentaire|declaration of compliance|doc available)'),
    ecoGeneric: rx('\\b(eco-?friendly|environmentally friendly|environment-friendly|green product|sustainable|nature-?friendly|planet-?friendly|earth-?friendly|ecological|climate-?friendly|umweltfreundlich|nachhaltig|\u00e9cologique|ecol\u00f3gico|ecologico|ekologiczn\\w*|keskkonnas\u00f5bralik)\\b'),
    biodegradable: rx('\\b(biodegradable|compostable|biologisch abbaubar|biod\u00e9gradable|kompostowaln\\w*)\\b'),
    offset: rx('\\b(climate[- ]neutral|carbon[- ]neutral|co2[- ]neutral|net[- ]zero|carbon[- ]positive|klimaneutral|co2-?neutral|neutre en carbone)\\b'),
    biocide: rx('\\b(anti-?bacterial|anti-?microbial|antiviral|anti-?viral|kills (99(\\.9)?\\s?% of )?(germs|bacteria|viruses)|99\\.9\\s?%\\s?(of )?(germs|bacteria)|silver ions?|antibakteriell|antibact\u00e9rien)\\b'),
    medical: rx('\\b(cures?|heals?|treats? (acne|eczema|psoriasis|insomnia|pain|arthritis|anxiety|depression|wounds?|migraines?)|relieves? (pain|arthritis|anxiety|migraines?|sciatica)|pain relief|prevents? (disease|infection|covid)|boosts? (the )?immun\\w*|lymphedema|varicose|medical grade|clinically proven)\\b'),
    nonToxic: rx('\\b(non-?toxic|100\\s?% safe|completely safe|totally safe|harmless|chemical[- ]free|free from chemicals|ungiftig|schadstofffrei|non toxique)\\b'),
    ceMark: /\bCE\b|CE[- ]?(mark|marked|marking|certified|approved|certificate|zertifiziert)/,
    ceApproved: rx('\\bce[- ]?(approved|certified|certificate|zertifiziert|certifi\u00e9|zatwierdzon\\w*)\\b'),
    ukca: /\bUKCA\b/,
    fda: rx('\\bfda[- ]?(approved|certified|registered|approval)\\b'),
    discount: rx('(\\d{1,2}\\s?%\\s?off\\b|-\\d{1,2}\\s?%|\\bwas\\s?(\u20ac|eur)?\\s?\\d|\\breduced from\\b|\\bstatt\\s?\\d|\\bsale price\\b|\\bdiscount\\b|\\bnow only\\b|\\brabatt\\b|\\bpromo(tion)?\\b)'),
    manufacturerLabel: rx('\\b(manufacturer|manufactured by|made by|producer|hersteller|fabricant|fabricante|produttore|producent|tootja)\\b\\s*[:\\-]'),
    respLabel: rx('\\b(eu responsible person|responsible person|eu representative|authori[sz]ed representative|eu importer|importer|verantwortliche person|personne responsable|persona responsabile|osoba odpowiedzialna|vastutav isik|importeur|importateur)\\b\\s*[:\\-]'),
    contact: rx('([\\w.+-]+@[\\w-]+\\.[\\w.]+|\\bwww\\.[\\w-]+\\.\\w+|\\b\\d{4,5}\\s+[A-Z\u00c4\u00d6\u00dc][a-z\u00e4\u00f6\u00fc]+|\\b(street|str\\.|stra\u00dfe|strasse|rue|via|calle|ulica|t\u00e4nav|road|avenue)\\b)'),
    productId: rx('\\b(model( no\\.?| number)?|item (no\\.?|number)|sku|ean|gtin|batch|lot( no\\.?)?|type|art\\.?-?nr\\.?|reference|ref\\.|modell|r\u00e9f\u00e9rence|numer)\\s*[:#.\\-]?\\s*[A-Za-z0-9][A-Za-z0-9\\-\\/]{2,}'),
    heat: rx('\\b(heated|heating|heat levels?|hot air|hot water|stove|candle|flame|wax|tealight|iron|curling)\\b'),
    sharp: rx('\\b(scissors|needles?|blades?|knife|knives|pins|razor|felting needle)\\b'),
    portableCharge: rx('\\b(mobile phones?|smartphones?|tablets?|e-?readers?|portable speakers?|bluetooth speakers?|karaoke speakers?|speaker|headphones?|earbuds?|earphones?|headsets?|keyboards?|mouse|mice|digital cameras?|handheld (game )?consoles?|video game consoles?|portable navigation|laptops?)\\b'),
    nonUSBC: rx('\\b(micro ?usb|mini ?usb|lightning (port|connector|cable))\\b'),
    usbc: rx('\\b(usb[- ]?c|type[- ]?c)\\b'),
    chargerStatement: rx('(charger (is )?(not )?included|no charger|without (a )?charger|charging (device|adapter) (not )?included|power adapter (not )?included|ladeger\u00e4t (nicht )?(im lieferumfang )?enthalten|chargeur (non )?inclus)'),
    bikeLight: rx('\\b(bike|bicycle|cycling|fahrrad)\\s+(rear |front |tail |head)?lights?\\b|\\b(rear|tail) light\\b[^.]{0,20}\\bbike\\b|fahrradlicht|r\u00fccklicht'),
    stvzo: rx('(stvzo|k-?nummer|\\bk\\s?~?\\s?\\d{2,})'),
    portableDevice: rx('\\b(camera|walkie[- ]talkies?|microscope|massage gun|speakers?|microphones?|hand warmer|alarm clock|wall clock|clock|earbuds?|headphones?|bike (rear |front )?lights?|rear light|projection|sings|tea ?lights?)\\b'),
    productCode: /\b(?!(CR|LR|SR|AG)\d)(?=[A-Z0-9-]*\d{3,})(?=[A-Z0-9-]*[A-Z]{2,})[A-Z0-9]{2,}(-[A-Z0-9]+)+\b|\b(?!(CR|LR|SR|AG)\d)[A-Z]{2,}\d{3,}[A-Z0-9-]*\b/,
    weeeReg: rx('weee-?reg'),
    ovenMitt: rx('\\b(oven (mitts?|gloves?)|pot ?holders? gloves?|grill gloves?|bbq gloves?|ofenhandschuhe?|gant de cuisine)\\b'),
    gpsrOk: rx('(gpsr|safety information|sicherheitshinweise)')
  };

  // ------------------------------------------------------------------ extraction
  function extractFeatures(listing) {
    var title = norm(listing.title), desc = norm(listing.description);
    var raw = title + ' . ' + desc;
    var text = raw.replace(ACCESSORY, ' ');
    var f = {}, ev = {};
    function set(name, re, src) {
      var m = find(re, src || text);
      if (m) { f[name] = true; ev[name] = m; } else f[name] = false;
      return f[name];
    }
    set('petProduct', L.petProduct);
    set('animalClothing', L.animalClothing);
    set('kids', L.kids);
    set('plush', L.plush);
    set('under3', L.under3);
    set('ageWarning', L.ageWarning, raw);
    set('notAToy', L.notAToy, raw);
    set('warningWord', L.warningWord, raw);

    // toy classification (Directive 2009/48/EC Art. 2(1): designed or intended, whether or not
    // exclusively, for use in play by children under 14) + Annex I exclusions (puzzles > 500 pieces)
    var toyWord = find(L.toyWords, text);
    var pieces = (raw.match(/(\d{2,5})\s?(pcs|pieces|teile|pi\u00e8ces|el\.)/i) || [])[1];
    var bigPuzzle = !!(find(L.puzzle, text) && pieces && parseInt(pieces, 10) > 500 && !/build|block|brick/i.test(text));
    var plushAnimal = f.plush && find(L.animal, text) && !find(L.plushFunctional, text);
    var kidsPlay = f.kids && find(L.kidsPlayDevice, text);
    f.toy = false; f.toyLikely = false;
    var toyStorage = /\b(toys?|stuffed animals?|soft toys?|plush(ies)?)\s+(storage|organi[sz]ers?|box(es)?|baskets?|hammocks?|nets?|chests?)\b/i.test(text);
    if (!f.petProduct && !bigPuzzle && !toyStorage) {
      if (toyWord) { f.toy = true; ev.toy = toyWord; }
      else if (kidsPlay) { f.toy = true; ev.toy = f.kids && ev.kids + ' + ' + kidsPlay; }
      else if (plushAnimal && (f.kids || /\b(sings|music|sounds|interactive|flaps)\b/i.test(text))) { f.toy = true; ev.toy = 'plush animal for children'; }
      else if (plushAnimal) { f.toyLikely = true; ev.toyLikely = 'plush animal shape: ' + find(L.animal, text); }
    }
    if (bigPuzzle) ev.bigPuzzle = pieces + ' pieces (puzzle > 500 pieces is not a toy, Annex I)';
    f.bigPuzzle = bigPuzzle;
    f.childProduct = f.kids && !f.toy && !f.petProduct;
    if (f.childProduct) ev.childProduct = ev.kids;
    if (f.toy && f.under3) { f.toyUnder3 = true; ev.toyUnder3 = ev.under3; } else f.toyUnder3 = false;

    set('magnet', L.magnet);
    set('softPVC', L.softPVC);
    set('eee', L.eee, text.replace(L.batteryExcluded, ' ').replace(/\b(no|without|ohne) batter(y|ies)\b/gi, ' '));
    if (f.eee && find(L.notElectric, text)) { f.eee = false; delete ev.eee; }
    set('mains', L.mains);
    if (f.mains) { f.eee = true; ev.eee = ev.eee || ev.mains; }
    set('radio', L.radio);
    if (f.radio) { f.eee = true; ev.eee = ev.eee || ev.radio; }
    set('battery', L.battery);
    set('batteryExcluded', L.batteryExcluded);
    if (!f.battery && f.eee && !f.mains) {
      var bl = find(L.portableDevice, text);
      if (bl) { f.battery = true; ev.battery = 'portable device (' + bl + '): battery assumed'; }
    }
    f.batteryIncluded = f.battery && !f.batteryExcluded;
    if (f.batteryIncluded) ev.batteryIncluded = ev.battery;
    set('rechargeable', L.rechargeable);
    set('coinCell', L.coinCell);
    set('coinWarning', L.coinWarning, raw);
    set('batteryInfo', L.batteryInfo);
    set('lightSource', L.lightSource);
    set('energyClass', L.energyClass, raw);
    set('laser', L.laser);
    if (f.laser) { f.eee = true; f.batteryIncluded = f.batteryIncluded || !f.mains; }

    set('textileItem', L.textileItem);
    f.textile = f.textileItem && !f.toy && !f.animalClothing;
    if (f.textile) ev.textile = ev.textileItem;
    set('fibreComp', L.fibreComp, raw);
    set('badFibreName', L.badFibreName, raw);
    set('pureClaim', L.pureClaim, raw);
    var fibreCount = (raw.match(/\d{1,3}\s?%\s?[a-z\u00e0-\u017e]+/gi) || []).length;
    f.pureContradiction = f.pureClaim && fibreCount >= 2;
    if (f.pureContradiction) ev.pureContradiction = ev.pureClaim + ' but ' + fibreCount + ' fibre percentages listed';
    set('realAnimal', L.realAnimal, raw.replace(/\b(faux|fake|artificial|imitation|vegan)\s+(\w+\s+)?(fur|leather|feathers?)/gi, ' '));
    set('footwear', L.footwear);
    if (f.footwear && /massag/i.test(text)) { f.footwear = false; delete ev.footwear; }
    set('childClothes', L.childClothes);
    set('cords', L.cords);

    set('cosmetic', L.cosmetic);
    if (f.cosmetic && find(L.cosmeticAccessory, text)) { f.cosmetic = false; delete ev.cosmetic; }
    set('inci', L.inci, raw);
    set('cosmeticMedical', L.cosmeticMedical, raw);

    set('foodContact', L.foodContact);
    if (f.foodContact && (f.petProduct || find(L.notFood, text) && !/\b(mugs?|cups?|plates?|tumblers?)\b(?! holder| warmer)/i.test(text.replace(L.notFood, ' ')))) { f.foodContact = false; delete ev.foodContact; }
    set('plasticFCM', L.plasticFCM);
    set('ceramicFCM', L.ceramicFCM);
    set('bambooPlastic', L.bambooPlastic, raw);
    set('polycarbonate', L.polycarbonate, raw);
    set('fcmStatement', L.fcmStatement, raw);

    set('ecoGeneric', L.ecoGeneric, raw);
    set('biodegradable', L.biodegradable, raw);
    set('offset', L.offset, raw);
    set('biocide', L.biocide, raw);
    set('medical', L.medical, raw);
    set('nonToxic', L.nonToxic, raw);
    set('ceMark', L.ceMark, raw);
    set('ceApproved', L.ceApproved, raw);
    set('ukca', L.ukca, raw);
    set('fda', L.fda, raw);
    set('discount', L.discount, raw);
    set('manufacturerLabel', L.manufacturerLabel, raw);
    set('respLabel', L.respLabel, raw);
    set('contact', L.contact, raw);
    set('productId', L.productId, raw);
    if (!f.productId) set('productId', L.productCode, raw);
    set('weeeReg', L.weeeReg, raw);
    set('ovenMitt', L.ovenMitt);
    set('heat', L.heat);
    set('sharp', L.sharp);
    set('portableCharge', L.portableCharge);
    set('nonUSBC', L.nonUSBC, raw);
    set('usbc', L.usbc, raw);
    set('chargerStatement', L.chargerStatement, raw);
    set('bikeLight', L.bikeLight);
    set('stvzo', L.stvzo, raw);

    // harmonised legislation listed in Art. 4(5) Reg. 2019/1020 relevant here (toys, LVD, EMC, RoHS, RED)
    f.harmonised = f.toy || f.eee;
    f.ceProduct = f.toy || f.eee;
    return { features: f, evidence: ev };
  }

  // ------------------------------------------------------------------ rules
  // severity: fail = listing contains something prohibited/misleading; missing = required info absent
  // from the listing; check = obligation that very likely applies but cannot be verified from the text;
  // info = context (not scored).
  function C(src, pin) { return { src: src, pin: pin }; }

  var RULES = [
    { id: 'GPSR-MANUF', family: 'GPSR', title: 'Manufacturer name and contact details missing',
      when: function (f, x) { return x.eu && !(f.manufacturerLabel && f.contact) ? 'missing' : null; },
      explain: 'Online offers must show the manufacturer\u2019s name, registered trade name or trade mark, and its postal and electronic address.',
      fix: 'Add: "Manufacturer: <name>, <postal address>, <email or website>".',
      cites: [C('GPSR', 'Art. 19(a)'), C('GPSR', 'Art. 9(6)')] },
    { id: 'GPSR-RESP', family: 'GPSR', title: 'EU responsible person not shown',
      when: function (f, x) {
        if (!x.eu || f.respLabel) return null;
        if (x.manufacturerInEU === 'yes') return null;
        return x.manufacturerInEU === 'no' ? 'missing' : 'check';
      },
      explain: 'If the manufacturer is not established in the EU, the offer must show the name, postal and electronic address of the EU responsible person (an economic operator established in the Union). For toys and electrical/radio products this is also required by Art. 4 of Reg. 2019/1020.',
      fix: 'Add: "EU responsible person: <name>, <postal address in the EU>, <email>". If you import the goods yourself into the EU, you are the importer and can be this person.',
      cites: [C('GPSR', 'Art. 19(b)'), C('GPSR', 'Art. 16'), C('MSR', 'Art. 4')] },
    { id: 'GPSR-ID', family: 'GPSR', title: 'Product identifier (type / model / batch) missing',
      when: function (f, x) { return x.eu && !f.productId ? 'missing' : null; },
      explain: 'Online offers must contain information allowing the product to be identified: a picture, its type and any other product identifier.',
      fix: 'Add: "Model/Type: <code>" (and batch or EAN if available). Make sure the photo shows the actual product.',
      cites: [C('GPSR', 'Art. 19(c)')] },
    { id: 'GPSR-WARN', family: 'GPSR', title: 'Warnings / safety information missing',
      when: function (f, x) {
        if (!x.eu || f.warningWord || f.ageWarning) return null;
        return (f.toy || f.eee || f.batteryIncluded || f.magnet || f.laser || f.heat || f.sharp) ? 'missing' : null;
      },
      explain: 'Any warning or safety information that must be on the product, its packaging or the instructions must also be shown in the online offer, in a language easily understood by consumers in the target country.',
      fix: 'Copy the warnings from the product/packaging/manual into the listing, starting with "Warning:" (translated for each target country).',
      cites: [C('GPSR', 'Art. 19(d)'), C('GPSR', 'Art. 9(7)')] },

    // ---- CE marking family
    { id: 'CE-TOY', family: 'CE', title: 'Toy: CE marking, EU declaration of conformity and EN 71 testing',
      when: function (f, x) { return x.eu && f.toy && !f.ceMark ? 'check' : null; },
      explain: 'Toys may only be placed on the EU market with the CE marking (visible, legible, on the toy or packaging), after a safety assessment and conformity assessment (EN 71 series), with an EU declaration of conformity.',
      fix: 'Get the supplier\u2019s EU DoC and EN 71 test reports; check the CE mark is on the toy/packaging; state "CE" in the listing.',
      cites: [C('TSD', 'Art. 15, 16, 17'), C('TSD', 'Art. 18 (safety assessment)'), C('NLF', 'Art. 30')] },
    { id: 'CE-ELEC', family: 'CE', title: 'Electrical product: CE marking (LVD/EMC/RoHS)',
      when: function (f, x) { return x.eu && f.eee && !f.radio && !f.ceMark ? 'check' : null; },
      explain: 'Electrical and electronic equipment needs CE marking under EMC (2014/30/EU) and RoHS (2011/65/EU); mains-powered equipment (50-1000 V AC) is also covered by the Low Voltage Directive. Battery/USB-powered items below 75 V DC are outside the LVD but still under EMC/RoHS and the GPSR.',
      fix: 'Ask the supplier for the EU declaration of conformity naming EMC/RoHS (and LVD if mains powered); check the CE mark on the product.',
      cites: [C('EMC', 'Art. 1'), C('ROHS', 'Art. 2'), C('LVD', 'Art. 1'), C('NLF', 'Art. 30')] },
    { id: 'CE-RADIO', family: 'CE', title: 'Radio product (Bluetooth/Wi-Fi/RF): CE under the Radio Equipment Directive',
      when: function (f, x) { return x.eu && f.radio && !f.ceMark ? 'check' : null; },
      explain: 'Products that intentionally emit radio waves (Bluetooth, Wi-Fi, 2.4 GHz remotes and mics) are radio equipment: they need CE marking under the RED, which also covers electrical safety and EMC.',
      fix: 'Get the RED declaration of conformity (Art. 10(9) allows a simplified DoC with an internet address); check CE on the product.',
      cites: [C('RED', 'Art. 1, 3, 10'), C('NLF', 'Art. 30')] },
    { id: 'CE-MISUSE', family: 'CE', title: 'CE marking claimed on a product type that does not use it',
      when: function (f, x) { return x.eu && f.ceMark && !f.ceProduct && !f.cosmetic && (f.textile || f.foodContact || f.footwear) ? 'fail' : null; },
      explain: 'The CE marking may only be affixed to products for which EU harmonisation legislation provides for it. Plain textiles, footwear and food contact articles are not CE-marked products.',
      fix: 'Remove the CE claim; state the information the relevant law requires instead (e.g. fibre composition, food contact suitability).',
      cites: [C('NLF', 'Art. 30(2)')] },
    { id: 'CE-UKCA-EU', family: 'CE', title: 'UKCA mark is not valid in the EU',
      when: function (f, x) { return x.eu && f.ukca && !f.ceMark ? 'fail' : null; },
      explain: 'UKCA is a Great Britain marking. For the EU market the product needs the CE marking where EU law requires it.',
      fix: 'Confirm the product carries CE marking and an EU declaration of conformity before selling in the EU.',
      cites: [C('NLF', 'Art. 30'), C('UK_GUIDE', 'UKCA scope')] },
    { id: 'CLM-CE-APPROVED', family: 'Claims', title: '"CE approved/certified" wording',
      when: function (f, x) { return x.eu && f.ceApproved ? 'check' : null; },
      explain: 'CE marking is the manufacturer\u2019s own declaration of conformity, not an approval or certificate from an authority. "CE approved" can mislead buyers.',
      fix: 'Write "CE marked" instead of "CE approved/certified".',
      cites: [C('NLF', 'Art. 30(3)'), C('UCPD', 'Art. 6(1)')] },
    { id: 'CHG-USBC', family: 'Radio', title: 'Common charger: USB-C and "charger included?" pictogram',
      when: function (f, x) {
        if (!x.eu || !(f.radio && f.portableCharge && (f.rechargeable || /portable|karaoke/i.test(x.text)))) return null;
        if (f.nonUSBC && !f.usbc) return 'fail';
        return (f.usbc && f.chargerStatement) ? null : 'missing';
      },
      explain: 'Since 28 Dec 2024, rechargeable radio equipment such as phones, tablets, cameras, headphones, earbuds, headsets, portable speakers, keyboards, mice, handheld consoles and e-readers must have a USB Type-C charging port, be offered without a charger as an option, and show whether a charger is included (laptops from 28 Apr 2026).',
      fix: 'State "Charging: USB-C. Charger not included." (or "included"); do not sell micro-USB/Lightning versions of these device types.',
      cites: [C('CHG', 'Art. 1 (inserting Art. 3(4), Art. 3a, Annex Ia)'), C('RED', 'Annex Ia')] },

    // ---- Toys
    { id: 'TOY-AGE', family: 'Toys', title: 'Toy age warning not visible before purchase',
      when: function (f, x) { return x.eu && f.toy && !f.toyUnder3 && !f.ageWarning ? 'missing' : null; },
      explain: 'Warnings that decide the purchase, such as the minimum/maximum age, must be clearly visible to the consumer before purchase, including when buying online. Toys that might be dangerous for children under 36 months need the warning "Not suitable for children under 36 months" with a brief indication of the specific hazard (e.g. small parts).',
      fix: 'Add the age range and: "Warning! Not suitable for children under 36 months. Small parts. Choking hazard." (translated, see draft).',
      cites: [C('TSD', 'Art. 11(1)-(3)'), C('TSD', 'Annex V, Part B, point 1')] },
    { id: 'TOY-UNDER3', family: 'Toys', title: 'Toy for children under 3: stricter design rules, no 0-3 warning',
      when: function (f, x) { return x.eu && f.toyUnder3 ? (f.ageWarning ? 'fail' : 'check') : null; },
      explain: 'Toys intended for children under 36 months (and their detachable parts) must be large enough not to be swallowed or inhaled. Warnings must not contradict the intended use, so a baby toy must not carry the "not suitable under 36 months" warning.',
      fix: 'Check the EN 71-1 test report covers the under-36-months requirements (small parts cylinder, seams of soft toys); remove any 0-3 warning from a baby toy.',
      cites: [C('TSD', 'Annex II, Part I (physical and mechanical properties)'), C('TSD', 'Art. 11(1)')] },
    { id: 'TOY-STATUS', family: 'Toys', title: 'Looks like a soft toy: decide toy status',
      when: function (f, x) { return x.eu && f.toyLikely ? 'check' : null; },
      explain: 'A product designed or intended, whether or not exclusively, for play by children under 14 is a toy. Animal-shaped plush pillows and cushions are often treated as soft toys by market surveillance authorities; then all toy rules apply (CE, EN 71, warnings).',
      fix: 'Either treat it as a toy (CE, EN 71, age warning) or make the non-toy intended use clear and make sure it is not marketed to children.',
      cites: [C('TSD', 'Art. 2(1)')] },
    { id: 'TOY-NOTATOY', family: 'Toys', title: '"Not a toy" disclaimer does not change toy status',
      when: function (f, x) { return x.eu && f.notAToy && (f.toy || f.toyLikely || f.kids) ? 'check' : null; },
      explain: 'Whether a product is a toy depends on its design and intended use for play by children under 14, not only on a disclaimer.',
      fix: 'Assess the product against the toy definition; if it is attractive to children for play, apply the toy rules.',
      cites: [C('TSD', 'Art. 2(1)')] },
    { id: 'TOY-MAGNET', family: 'Toys', title: 'Magnets in a toy',
      when: function (f, x) { return x.eu && f.toy && f.magnet ? 'check' : null; },
      explain: 'Loose or detachable strong magnets in toys are a serious ingestion hazard; EN 71-1 sets magnetic flux limits and magnetic/electrical experimental sets need specific warnings.',
      fix: 'Check the EN 71-1 report covers magnets; add the magnet warning required for experimental sets.',
      cites: [C('TSD', 'Art. 10 and Annex II, Part I')] },
    { id: 'TOY-PHTHAL', family: 'Toys', title: 'PVC/vinyl toy: phthalate restriction',
      when: function (f, x) { return x.eu && (f.toy || f.childProduct) && f.softPVC ? 'check' : null; },
      explain: 'Plasticised material in toys and childcare articles may not contain DEHP, DBP, BBP or DIBP above 0.1% by weight (DINP, DIDP, DNOP also restricted in items that can be placed in the mouth).',
      fix: 'Ask the supplier for a REACH Annex XVII entries 51/52 test report.',
      cites: [C('REACH', 'Annex XVII, entries 51 and 52')] },
    { id: 'GPSR-CHILD', family: 'GPSR', title: 'Product for children (not a toy): child-specific safety assessment',
      when: function (f, x) { return x.eu && f.childProduct && !f.childClothes ? 'check' : null; },
      explain: 'The safety assessment must take into account the categories of consumers, in particular children. Children\u2019s furniture, lamps and accessories are not toys but must be safe for children (tip-over, small parts, cords, finger traps).',
      fix: 'Check the relevant standard (e.g. EN 17191 for children\u2019s furniture, EN 60598-2-10 for portable lamps for children) and add warnings.',
      cites: [C('GPSR', 'Art. 6(1)'), C('GPSR', 'Art. 5')] },
    { id: 'TEX-CORDS', family: 'Textiles', title: 'Children\u2019s clothing with cords/drawstrings',
      when: function (f, x) { return x.eu && f.childClothes && f.cords ? 'check' : null; },
      explain: 'Cords and drawstrings on children\u2019s clothing can cause strangulation or entrapment; EN 14682 is the reference standard used for the general safety requirement.',
      fix: 'Confirm no drawstrings in the hood/neck area for children up to 7 years and compliance with EN 14682.',
      cites: [C('GPSR', 'Art. 5'), C('GPSR', 'Art. 7')] },

    // ---- Batteries
    { id: 'BAT-INFO', family: 'Batteries', title: 'Battery: chemistry, labelling and separate collection symbol',
      when: function (f, x) { return x.eu && f.batteryIncluded ? 'check' : null; },
      explain: 'Batteries (also those built into products) must carry the crossed-out wheeled bin symbol (from 18 Aug 2025) and a label with general information such as manufacturer, chemistry and capacity (from 18 Aug 2026).',
      fix: 'Check the battery/product markings; state in the listing the battery type (e.g. "Li-ion 3.7 V 1200 mAh, built in").',
      cites: [C('BATT', 'Art. 13'), C('BATT', 'Annex VI')] },
    { id: 'BAT-EPR', family: 'Batteries', title: 'Battery producer registration in each target country',
      when: function (f, x) { return x.eu && f.batteryIncluded ? 'check' : null; },
      explain: 'Whoever first makes batteries (including batteries inside products) available in a Member State, including by distance selling to end users there, is a producer and must register in that Member State\u2019s producer register and meet extended producer responsibility.',
      fix: 'Register as a battery producer in each target country (or confirm the marketplace/importer does) before selling.',
      cites: [C('BATT', 'Art. 55'), C('BATT', 'Art. 56')] },
    { id: 'BAT-REMOVE', family: 'Batteries', title: 'Built-in battery: user-replaceable from 18 Feb 2027',
      when: function (f, x) { return x.eu && f.batteryIncluded && f.rechargeable ? 'check' : null; },
      explain: 'From 18 Feb 2027 portable batteries incorporated in appliances must be readily removable and replaceable by the end user (limited derogations, e.g. for appliances used in wet conditions).',
      fix: 'Plan stock: products sold from 18 Feb 2027 need a user-replaceable battery unless a derogation applies.',
      cites: [C('BATT', 'Art. 11')] },
    { id: 'BAT-COIN', family: 'Batteries', title: 'Button/coin battery: ingestion warning missing',
      when: function (f, x) { return x.eu && f.coinCell && !f.coinWarning ? 'missing' : null; },
      explain: 'Swallowed button/coin batteries cause severe internal burns. Ingestion warnings (EN IEC 60086-4) and secured battery compartments are part of a safe product and the warning must also appear in the online offer.',
      fix: 'Add: "' + COIN_WARNING.en + '"',
      cites: [C('GPSR', 'Art. 6(1)'), C('GPSR', 'Art. 19(d)')] },

    // ---- WEEE / energy / lasers
    { id: 'WEEE', family: 'WEEE', title: 'Electrical product: WEEE symbol and producer registration',
      when: function (f, x) { return x.eu && f.eee ? 'check' : null; },
      explain: 'EEE must carry the crossed-out wheeled bin symbol. Producers must register in each Member State; a seller selling by distance to consumers in another Member State must appoint an authorised representative there.',
      fix: 'Check the bin symbol on the product; register (or appoint an authorised representative) in each target country before selling.',
      cites: [C('WEEE', 'Art. 14(4)'), C('WEEE', 'Art. 16'), C('WEEE', 'Art. 17')] },
    { id: 'ENERGY-LABEL', family: 'Energy', title: 'Light source sold separately: energy label in the listing',
      when: function (f, x) { return x.eu && f.lightSource && !f.energyClass ? 'missing' : null; },
      explain: 'Light sources (bulbs, LED tubes/strips) sold on their own need an energy label; online offers must display the energy class and give access to the label and product information sheet (EPREL). Lamps with integrated, non-sold-separately LEDs are "containing products" and do not need the label.',
      fix: 'Get the EPREL registration from the supplier; show the energy class arrow and link the label + product information sheet.',
      cites: [C('ELAB', 'Art. 5'), C('ELAB_LS', 'Art. 4 and annexes on internet display')] },
    { id: 'LASER', family: 'Electrical', title: 'Laser product for consumers',
      when: function (f, x) { return x.eu && f.laser ? 'check' : null; },
      explain: 'Consumer laser products must meet the safety requirements referenced by Commission Decision 2014/59/EU; high-power laser pointers (class 3R/3B/4) are a frequent market-surveillance target and are restricted in several Member States.',
      fix: 'Confirm the laser class (should be class 1 or 2 for consumer pointers) and that the class label and warnings are shown.',
      cites: [C('LASER', 'Art. 1 and Annex'), C('GPSR', 'Art. 5')] },

    // ---- Textiles / footwear
    { id: 'TEX-FIBRE', family: 'Textiles', title: 'Fibre composition not shown before purchase',
      when: function (f, x) { return x.eu && f.textile && !f.fibreComp ? 'missing' : null; },
      explain: 'Textile products must be labelled with their fibre composition (percentages, Annex I names), and when sold online the composition must be clearly visible to the consumer before purchase.',
      fix: 'Add e.g. "Material: 100% polyester" using the Annex I fibre names, in the language of the target country.',
      cites: [C('TEX', 'Art. 14'), C('TEX', 'Art. 16(1)'), C('TEX', 'Art. 9')] },
    { id: 'TEX-NAME', family: 'Textiles', title: 'Non-standard fibre name',
      when: function (f, x) { return x.eu && (f.textile || f.fibreComp) && f.badFibreName ? 'fail' : null; },
      explain: 'Only the fibre names in Annex I may be used to describe fibre composition. Terms like "ice silk", "milk silk", "bamboo fabric" or "spandex" are not Annex I names (bamboo-derived regenerated cellulose is "viscose"; spandex is "elastane").',
      fix: 'Replace with the Annex I name, e.g. "viscose", "polyester", "elastane".',
      cites: [C('TEX', 'Art. 5'), C('TEX', 'Annex I')] },
    { id: 'TEX-100', family: 'Textiles', title: '"100%/pure" used for a fibre blend',
      when: function (f, x) { return x.eu && f.pureContradiction ? 'fail' : null; },
      explain: '"100%", "pure" or "all" may only be used for products composed exclusively of one fibre.',
      fix: 'Remove "100%/pure" and give the full composition with percentages.',
      cites: [C('TEX', 'Art. 7')] },
    { id: 'TEX-ANIMAL', family: 'Textiles', title: 'Non-textile parts of animal origin',
      when: function (f, x) { return x.eu && f.textile && f.realAnimal ? 'missing' : null; },
      explain: 'Textile products with non-textile parts of animal origin (real fur, leather, feathers) must state "Contains non-textile parts of animal origin".',
      fix: 'Add the phrase "Contains non-textile parts of animal origin" (translated).',
      cites: [C('TEX', 'Art. 12')] },
    { id: 'FOOTWEAR-LABEL', family: 'Textiles', title: 'Footwear: materials of upper, lining and sole',
      when: function (f, x) { return x.eu && f.footwear && !f.petProduct ? 'check' : null; },
      explain: 'Footwear must be labelled with the material of the upper, the lining and insock, and the outer sole (pictograms or words). Show the same information in the listing.',
      fix: 'Add e.g. "Upper: textile; lining: textile; sole: other materials".',
      cites: [C('FOOTWEAR', 'Art. 1-4, Annex I')] },

    { id: 'PPE-OVEN', family: 'PPE', title: 'Oven gloves are personal protective equipment',
      when: function (f, x) { return x.eu && f.ovenMitt && !f.ceMark ? 'check' : null; },
      explain: 'Since the PPE Regulation replaced the old directive, oven gloves for domestic use are within its scope: they need CE marking, an EU declaration of conformity and instructions (heat protection, typically tested to EN 407).',
      fix: 'Ask the supplier for the PPE EU declaration of conformity; sell only CE-marked oven gloves and state "CE".',
      cites: [C('PPE', 'Art. 2 (scope) and Annex I (risk categories)')] },

    // ---- Cosmetics
    { id: 'COS-RP', family: 'Cosmetics', title: 'Cosmetic: EU responsible person and CPNP notification',
      when: function (f, x) { return x.eu && f.cosmetic ? 'check' : null; },
      explain: 'Only cosmetic products with a designated responsible person established in the EU may be placed on the market, and they must be notified in the CPNP before being placed on the market.',
      fix: 'Confirm who the EU responsible person is and that the product is notified in the CPNP (ask for the product information file reference).',
      cites: [C('COSM', 'Art. 4'), C('COSM', 'Art. 13')] },
    { id: 'COS-INCI', family: 'Cosmetics', title: 'Cosmetic: ingredient list missing',
      when: function (f, x) { return x.eu && f.cosmetic && !f.inci ? 'missing' : null; },
      explain: 'The packaging must list ingredients (INCI names, descending order of weight). Buyers should see the same list in the offer before purchase.',
      fix: 'Add "Ingredients: ..." exactly as printed on the packaging.',
      cites: [C('COSM', 'Art. 19(1)(g)'), C('GPSR', 'Art. 19(d)')] },
    { id: 'COS-CLAIM', family: 'Cosmetics', title: 'Cosmetic: medicinal or non-compliant claim',
      when: function (f, x) { return x.eu && f.cosmetic && (f.cosmeticMedical || f.medical || f.nonToxic) ? 'fail' : null; },
      explain: 'Cosmetic claims must not attribute characteristics or functions the product does not have; medicinal claims (cure, treat, heal) are not allowed for cosmetics, and "free from chemicals" style claims do not meet the common criteria.',
      fix: 'Remove treatment/cure claims and "chemical-free"; use substantiated cosmetic claims (e.g. "moisturising").',
      cites: [C('COSM', 'Art. 20'), C('COSM_CLAIMS', 'Annex')] },

    // ---- Food contact
    { id: 'FCM-DOC', family: 'Food contact', title: 'Food contact article: compliance documents and labelling',
      when: function (f, x) { return x.eu && f.foodContact ? 'check' : null; },
      explain: 'Materials intended to contact food must not transfer constituents in harmful amounts, must be traceable, and, unless their use is obvious, be labelled "for food contact" or with the glass-and-fork symbol. Plastic articles need a written declaration of compliance (Reg. 10/2011); ceramics need one under Directive 84/500/EEC.',
      fix: 'Get the supplier\u2019s declaration of compliance/migration test (plastic, ceramic, silicone); add "for food contact" where use is not obvious.',
      cites: [C('FCM', 'Art. 3, 15, 17'), C('PLASTIC_FCM', 'Art. 15'), C('CERAMIC_FCM', 'declaration of compliance, as amended by Dir. 2005/31/EC')] },
    { id: 'FCM-BAMBOO', family: 'Food contact', title: 'Bamboo/plant fibre in plastic food contact article',
      when: function (f, x) { return x.eu && f.bambooPlastic ? 'fail' : null; },
      explain: 'Bamboo powder or other plant fibres used as fillers in plastic (e.g. melamine) are not authorised substances for plastic food contact materials; such "bamboo cups/plates" have been withdrawn across the EU.',
      fix: 'Do not sell plastic-bamboo composite tableware; pure bamboo wood items are not affected.',
      cites: [C('PLASTIC_FCM', 'Art. 5 and Annex I (Union list)')] },
    { id: 'FCM-BPA', family: 'Food contact', title: 'Polycarbonate / BPA in food contact article',
      when: function (f, x) { return x.eu && f.foodContact && f.polycarbonate ? 'check' : null; },
      explain: 'The use of bisphenol A in food contact materials is prohibited, with transitional periods for some articles; polycarbonate drinkware is typically made from BPA.',
      fix: 'Do not source polycarbonate drinkware; get a statement that no BPA was used.',
      cites: [C('BPA', 'Art. 2-3, transitional provisions')] },

    // ---- Claims
    { id: 'CLM-ECO', family: 'Claims', title: 'Generic environmental claim',
      when: function (f, x) { return x.eu && f.ecoGeneric ? 'fail' : null; },
      explain: 'Since 27 Sep 2026, generic environmental claims such as "eco-friendly", "green" or "sustainable" are banned in all circumstances unless the trader can demonstrate recognised excellent environmental performance relevant to the claim (e.g. EU Ecolabel).',
      fix: 'Remove the generic claim or replace it with a specific, verifiable fact (e.g. "box made from 80% recycled cardboard").',
      cites: [C('UCPD', 'Annex I, point 4a'), C('ECGT', 'Art. 1 and Annex')] },
    { id: 'CLM-OFFSET', family: 'Claims', title: 'Climate-neutral claim based on offsetting',
      when: function (f, x) { return x.eu && f.offset ? 'fail' : null; },
      explain: 'Claims that a product has a neutral, reduced or positive greenhouse-gas impact based on offsetting are banned.',
      fix: 'Remove "climate/carbon neutral" claims.',
      cites: [C('UCPD', 'Annex I, point 4c'), C('ECGT', 'Annex')] },
    { id: 'CLM-BIODEG', family: 'Claims', title: '"Biodegradable/compostable" claim needs evidence',
      when: function (f, x) { return x.eu && f.biodegradable ? 'check' : null; },
      explain: 'Environmental claims must not be misleading; a specific claim like "biodegradable" must be accurate and substantiated (conditions, timeframe, standard).',
      fix: 'Keep only with a test standard reference (e.g. EN 13432 for industrial composting) or remove.',
      cites: [C('UCPD', 'Art. 6(1)'), C('ECGT', 'Art. 1')] },
    { id: 'CLM-BIOCIDE', family: 'Claims', title: 'Antibacterial / antimicrobial claim',
      when: function (f, x) { return x.eu && f.biocide ? 'fail' : null; },
      explain: 'A product claiming a biocidal property is a treated article: the active substance must be approved for that use, and the label must name it and give the biocidal property and instructions. Unsupported "kills 99.9% of bacteria" claims are not allowed.',
      fix: 'Remove the claim, or obtain the treated-article information (approved active substance, required label text) from the supplier.',
      cites: [C('BPR', 'Art. 58(2)-(3)')] },
    { id: 'CLM-MEDICAL', family: 'Claims', title: 'Medical / health claim on a non-medical product',
      when: function (f, x) { return x.eu && f.medical && !f.cosmetic ? 'fail' : null; },
      explain: 'A product presented for diagnosing, preventing, treating or alleviating a disease is a medical device and needs MDR conformity assessment; claims must not mislead about medical benefits.',
      fix: 'Remove disease/treatment claims (e.g. use "massager for relaxation" instead of "relieves arthritis pain").',
      cites: [C('MDR', 'Art. 2(1)'), C('MDR', 'Art. 7')] },
    { id: 'CLM-NONTOXIC', family: 'Claims', title: '"Non-toxic / 100% safe / chemical-free" claim',
      when: function (f, x) { return x.eu && f.nonToxic && !f.cosmetic ? 'check' : null; },
      explain: 'Absolute safety claims are hard to substantiate and can mislead consumers; they are also not a substitute for the required warnings.',
      fix: 'Replace with a verifiable statement (e.g. "tested to EN 71-3") or remove.',
      cites: [C('UCPD', 'Art. 6(1)')] },
    { id: 'CLM-FDA', family: 'Claims', title: '"FDA approved" in an EU listing',
      when: function (f, x) { return x.eu && f.fda ? 'check' : null; },
      explain: 'US FDA status says nothing about EU compliance and "FDA approved" is often inaccurate (the FDA does not approve most consumer goods); it can mislead buyers.',
      fix: 'Replace with the EU compliance basis (e.g. "complies with Reg. (EU) 10/2011").',
      cites: [C('UCPD', 'Art. 6(1)')] },
    { id: 'PRICE-REDUCTION', family: 'Claims', title: 'Price reduction: prior price rule',
      when: function (f, x) { return x.eu && f.discount ? 'check' : null; },
      explain: 'Any announced price reduction must show the prior price: the lowest price applied in the 30 days before the reduction.',
      fix: 'Show "Lowest price in the last 30 days: \u20ac..." next to the reduction, or remove the reduction claim.',
      cites: [C('PID', 'Art. 6a')] },

    // ---- country modules
    { id: 'DE-VERPACKG', family: 'Germany', country: 'DE', title: 'Germany: packaging registration in LUCID before selling',
      when: function (f, x) { return x.has('DE') ? 'check' : null; },
      explain: 'Anyone who first places filled sales or shipping packaging on the German market (including foreign online sellers shipping to German consumers) must register in the LUCID packaging register before doing so and join a dual system; marketplaces must check this.',
      fix: 'Register in LUCID (free) and license packaging with a dual system; put the LUCID number in your seller profile.',
      cites: [C('DE_VERPACKG', '\u00a77, \u00a79')] },
    { id: 'DE-ELEKTROG', family: 'Germany', country: 'DE', title: 'Germany: stiftung ear registration (WEEE-Reg.-Nr.)',
      when: function (f, x) { return x.has('DE') && f.eee && !f.weeeReg ? 'check' : null; },
      explain: 'Electrical products may only be offered in Germany by producers registered with stiftung ear; foreign distance sellers need an authorised representative, and the WEEE registration number is shown in offers.',
      fix: 'Register via an authorised representative with stiftung ear; show "WEEE-Reg.-Nr. DE ..." in the listing.',
      cites: [C('DE_ELEKTROG', '\u00a76, \u00a78'), C('WEEE', 'Art. 17')] },
    { id: 'DE-BATTDG', family: 'Germany', country: 'DE', title: 'Germany: battery producer registration',
      when: function (f, x) { return x.has('DE') && f.batteryIncluded ? 'check' : null; },
      explain: 'Battery producers (including batteries inside products) register with stiftung ear before making batteries available in Germany.',
      fix: 'Register as battery producer (via authorised representative if established abroad).',
      cites: [C('DE_BATTDG', 'registration'), C('BATT', 'Art. 55')] },
    { id: 'DE-STVZO', family: 'Germany', country: 'DE', title: 'Germany: bicycle lights need StVZO type approval',
      when: function (f, x) { return x.has('DE') && f.bikeLight && !f.stvzo ? 'check' : null; },
      explain: 'Lighting used on bicycles on German roads must be of an approved type (K-mark with "~" and number); lights without it may only be sold as not road-legal.',
      fix: 'Sell only StVZO-approved lights to Germany (state the K-number) or state clearly "not approved for road traffic in Germany".',
      cites: [C('DE_STVZO', '\u00a767, \u00a722a')] },
    { id: 'FR-EPR', family: 'France', country: 'FR', title: 'France: EPR registration (IDU) and Triman/Info-tri',
      when: function (f, x) { return x.has('FR') ? 'check' : null; },
      explain: 'France runs extended producer responsibility schemes for packaging, EEE, batteries, textiles, toys, furniture and more. Producers need a unique identifier (IDU) and consumer products carry the Triman logo with sorting information (Info-tri).',
      fix: 'Join the relevant French eco-organisations (e.g. CITEO for packaging), obtain the IDU and give it to the marketplace; add Triman/Info-tri to the packaging.',
      cites: [C('FR_ENV', 'Art. L541-10-1, L541-10-13, L541-9-3')] },
    { id: 'GB-MARKING', family: 'Great Britain', country: 'GB', title: 'Great Britain: GPSR does not apply; UKCA or CE, UK address',
      when: function (f, x) { return x.has('GB') ? 'check' : null; },
      explain: 'The EU GPSR applies in Northern Ireland but not in Great Britain. For most product types GB accepts either the CE or the UKCA marking; UK importers must add their name and address.',
      fix: 'For GB check the UK product rules for this product type and add a UK importer address.',
      cites: [C('UK_GUIDE', 'CE recognition and importer details')] },

    // ---- info (not scored)
    { id: 'INFO-LANG', family: 'GPSR', info: true, title: 'Language of safety information',
      when: function (f, x) { return x.eu && x.langs.filter(function (l) { return l !== 'en'; }).length ? 'info' : null; },
      explain: 'Warnings, safety information and textile fibre names must be given in a language the consumers of each target country easily understand, as determined by that Member State (usually the official language).',
      fix: 'Translate the safety block for each target country (draft translations of standard warnings are provided).',
      cites: [C('GPSR', 'Art. 19(d)'), C('TEX', 'Art. 16(3)')] },
    { id: 'INFO-TOY2030', family: 'Toys', info: true, title: 'New EU Toy Safety Regulation',
      when: function (f, x) { return x.eu && f.toy ? 'info' : null; },
      explain: 'Regulation (EU) 2025/2509 replaces the Toy Safety Directive from 1 Aug 2030 (digital product passport, stricter chemical rules). Until then Directive 2009/48/EC applies.',
      fix: 'No action now; plan for the digital product passport.',
      cites: [C('TSR', 'Art. on application dates')] },
    { id: 'INFO-PPWR', family: 'Packaging', info: true, title: 'Packaging: EPR in every target country',
      when: function (f, x) { return x.eu ? 'info' : null; },
      explain: 'The Packaging and Packaging Waste Regulation (applies from 12 Aug 2026) harmonises packaging rules; distance sellers must meet extended producer responsibility for packaging in each Member State they ship to (directly or via an authorised representative).',
      fix: 'Check packaging EPR registration for every target country, not only Germany and France.',
      cites: [C('PPWR', 'Chapter VIII (EPR)')] },
    { id: 'INFO-OSS', family: 'VAT', info: true, title: 'VAT on cross-border sales (EUR 10,000 threshold)',
      when: function (f, x) { return x.eu && x.foreignEU ? 'info' : null; },
      explain: 'Above EUR 10,000 per year of intra-EU distance sales of goods to consumers (all Member States together), VAT is due in the customer\u2019s country; the One-Stop-Shop lets you file it in one return. Marketplaces may be the deemed supplier for some sales.',
      fix: 'Track your cross-border B2C sales; register for OSS when you pass EUR 10,000.',
      cites: [C('VAT', 'Art. 59c, Art. 369a-369k')] }
  ];

  // ------------------------------------------------------------------ main
  function parseCountries(c) {
    var arr = Array.isArray(c) ? c : String(c || '').split(/[\s,;|]+/);
    return arr.map(function (s) { return String(s).trim().toUpperCase(); }).filter(Boolean)
      .map(function (s) { return s === 'UK' ? 'GB' : s === 'NI' ? 'XI' : s; });
  }

  function check(listing, opts) {
    opts = opts || {};
    var countries = parseCountries(listing.countries || opts.countries || 'DE,FR');
    var seller = (listing.sellerCountry || opts.sellerCountry || '').toUpperCase();
    var ex = extractFeatures(listing);
    var f = ex.features;
    var ctx = {
      countries: countries,
      eu: countries.some(function (c) { return EU.indexOf(c) >= 0 || c === 'XI'; }),
      foreignEU: countries.some(function (c) { return EU.indexOf(c) >= 0 && c !== seller; }),
      has: function (c) { return countries.indexOf(c) >= 0; },
      langs: countries.map(function (c) { return LANG[c] || 'en'; }).filter(function (v, i, a) { return a.indexOf(v) === i; }),
      manufacturerInEU: listing.manufacturerInEU || opts.manufacturerInEU || 'unknown',
      text: norm(listing.title) + ' ' + norm(listing.description)
    };
    var findings = [], dropped = [];
    RULES.forEach(function (r) {
      var sev = r.when(f, ctx);
      if (!sev) return;
      // citation gate: "no source = no claim"
      var cites = (r.cites || []).filter(function (c) { return SOURCES[c.src] && c.pin; });
      if (!cites.length) { dropped.push(r.id); return; }
      findings.push({
        id: r.id, family: r.family, severity: sev, title: r.title, explain: r.explain, fix: r.fix,
        cites: cites.map(function (c) { var s = SOURCES[c.src]; return { short: s.short, pin: c.pin, title: s.title, url: s.url }; })
      });
    });
    var order = { fail: 0, missing: 1, check: 2, info: 3 };
    findings.sort(function (a, b) { return order[a.severity] - order[b.severity]; });
    var counts = { fail: 0, missing: 0, check: 0, info: 0 };
    findings.forEach(function (x) { counts[x.severity]++; });
    return {
      listing: { title: norm(listing.title), countries: countries },
      features: f, evidence: ex.evidence, findings: findings, counts: counts,
      droppedUncited: dropped, draft: buildDraft(f, ctx, findings), corpusDate: CORPUS_DATE
    };
  }

  function buildDraft(f, ctx, findings) {
    var ids = findings.map(function (x) { return x.id; });
    var lines = [];
    if (ids.indexOf('GPSR-MANUF') >= 0) lines.push('Manufacturer: <name>, <postal address>, <email/website>');
    if (ids.indexOf('GPSR-RESP') >= 0) lines.push('EU responsible person: <name>, <EU postal address>, <email>');
    if (ids.indexOf('GPSR-ID') >= 0) lines.push('Model/Type: <code>   Batch/EAN: <code>');
    if (ids.indexOf('TEX-FIBRE') >= 0) lines.push('Material: <e.g. 100% polyester> (Annex I fibre names)');
    if (f.batteryIncluded) lines.push('Battery: <chemistry, voltage, capacity>, <built in / replaceable>');
    if (ids.indexOf('CHG-USBC') >= 0) lines.push('Charging: USB-C. Charger not included.');
    if (ids.indexOf('COS-INCI') >= 0) lines.push('Ingredients: <INCI list as on the packaging>');
    if (f.ceProduct) lines.push('CE marked. EU declaration of conformity available on request.');
    var warnings = {};
    var langs = ctx.langs.length ? ctx.langs : ['en'];
    if (ids.indexOf('TOY-AGE') >= 0) langs.forEach(function (l) { (warnings[l] = warnings[l] || []).push(TOY_WARNING[l] || TOY_WARNING.en + ' [translate to ' + l + ']'); });
    if (ids.indexOf('BAT-COIN') >= 0) langs.forEach(function (l) { (warnings[l] = warnings[l] || []).push(COIN_WARNING[l] || COIN_WARNING.en + ' [translate to ' + l + ']'); });
    if (ids.indexOf('GPSR-WARN') >= 0 && !Object.keys(warnings).length) lines.push('Warning: <copy every warning printed on the product, packaging and manual>');
    return { block: lines, warnings: warnings };
  }

  // ------------------------------------------------------------------ CSV
  function parseCSV(text) {
    var rows = [], row = [], cell = '', q = false, i, ch;
    text = String(text).replace(/^\ufeff/, '');
    for (i = 0; i < text.length; i++) {
      ch = text[i];
      if (q) {
        if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
        else cell += ch;
      } else if (ch === '"') q = true;
      else if (ch === ',') { row.push(cell); cell = ''; }
      else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        row.push(cell); rows.push(row); row = []; cell = '';
      } else cell += ch;
    }
    if (cell.length || row.length) { row.push(cell); rows.push(row); }
    rows = rows.filter(function (r) { return r.some(function (c) { return c.trim(); }); });
    if (!rows.length) return [];
    var head = rows[0].map(function (h) { return h.trim().toLowerCase(); });
    function col(names) { for (var k = 0; k < names.length; k++) { var j = head.indexOf(names[k]); if (j >= 0) return j; } return -1; }
    var ti = col(['title', 'titel', 'tytul', 'title_en', 'name']);
    var di = col(['description', 'beschreibung', 'opis', 'description_en', 'bullets']);
    var ci = col(['countries', 'country', 'markets', 'target']);
    var mi = col(['manufacturer_in_eu', 'manufacturerineu']);
    var si = col(['sku', 'id']);
    return rows.slice(1).map(function (r, n) {
      return { id: si >= 0 ? r[si] : String(n + 1), title: ti >= 0 ? r[ti] : r[0], description: di >= 0 ? r[di] : (r[1] || ''),
        countries: ci >= 0 ? r[ci] : '', manufacturerInEU: mi >= 0 ? (r[mi] || 'unknown').toLowerCase() : 'unknown' };
    });
  }

  return { check: check, extractFeatures: extractFeatures, parseCSV: parseCSV, RULES: RULES, SOURCES: SOURCES, CORPUS_DATE: CORPUS_DATE, EU: EU };
});
