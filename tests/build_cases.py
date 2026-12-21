"""Builds tests/cases.json: real listings from the author's own selling catalog (titles/descriptions as
used, shipping lines removed) + clearly-marked synthetic edge cases. Expected flags are hand labels."""
import csv, json, re, os
HERE = os.path.dirname(os.path.abspath(__file__))
CAT = os.path.join(HERE, '..', '..', '..', 'catalog')
cat = {r['supplier_id']: r for r in csv.DictReader(open(os.path.join(CAT, 'catalog.csv'), encoding='utf-8'))}
def lst(fn, title_col, desc_col):
    return {r['sku']: (r[title_col], r[desc_col]) for r in csv.DictReader(open(os.path.join(CAT, fn), encoding='utf-8'))}
en, de, pl = lst('listings.csv', 'title', 'description'), lst('listings-de.csv', 'titel', 'beschreibung'), lst('listings-pl.csv', 'tytul', 'opis')
SHIP = re.compile(r'(ships? from[^.]*\.?|delivery[^.]*\.|versand[^.]*\.|lieferzeit[^.]*\.|wysyłka[^.]*\.|czas dostawy[^.]*\.|\(?ship(ping)? est[^)]*\)?)', re.I)
def clean(s): return re.sub(r'\s+', ' ', SHIP.sub('', s or '')).strip(' ,')
C4 = 'DE,FR,PL,EE'
BASE = ['GPSR-MANUF', 'GPSR-ID', 'GPSR-RESP', 'DE-VERPACKG', 'FR-EPR']
ELEC = ['GPSR-WARN', 'CE-ELEC', 'WEEE', 'DE-ELEKTROG']
RAD = ['GPSR-WARN', 'CE-RADIO', 'WEEE', 'DE-ELEKTROG']
BAT = ['BAT-INFO', 'BAT-EPR', 'DE-BATTDG']
TOY = ['GPSR-WARN', 'CE-TOY', 'TOY-AGE']
real = [  # (sku, extra expected flags, note)
 ('PJ-143', ['FCM-DOC'], 'lunch box: food contact'),
 ('PJ-144', ['FCM-DOC'], 'porcelain mug: food contact (ceramic DoC)'),
 ('PJ-152', ['TEX-FIBRE'], 'towel: fibre composition'),
 ('PJ-163', ELEC + BAT + ['BAT-REMOVE'], 'USB rechargeable lamp'),
 ('PJ-166', TOY + ELEC + BAT, 'kids camera = toy + electronics'),
 ('PJ-167', ELEC + BAT + ['BAT-REMOVE'], 'rechargeable night light'),
 ('PJ-175', TOY + ELEC + BAT, 'projection drawing toy'),
 ('PJ-177', ELEC, 'USB mug warmer: not food contact, no battery'),
 ('PJ-187', ELEC + BAT + ['BAT-REMOVE'], 'rechargeable hand warmer'),
 ('PJ-189', TOY + RAD + BAT, 'kids walkie-talkies: toy + radio'),
 ('PJ-190', RAD + BAT + ['DE-STVZO'], 'bike light with wireless remote: StVZO in DE'),
 ('PJ-192', TOY + ELEC + BAT, 'singing plush = electronic toy'),
 ('PJ-193', ELEC + BAT + ['BAT-REMOVE'], 'massage gun'),
 ('PJ-196', RAD + BAT + ['CHG-USBC'], 'portable karaoke speaker: common charger'),
 ('PJ-199', TOY, 'building block set'),
 ('PJ-204', ['TOY-STATUS'], 'animal plush pillow: toy status unclear'),
 ('PJ-206', ['TEX-FIBRE'], 'faux fur hat'),
 ('PJ-209', TOY + ELEC, 'felt tree for kids with string light'),
 ('PJ-212', ['TEX-FIBRE', 'GPSR-CHILD'], 'kids bean bag cover'),
 ('PJ-218', ELEC + BAT, 'USB/battery lamp'),
 ('PJ-219', ELEC + ['TEX-FIBRE'], 'mains heated eye mask'),
 ('PJ-220', ['GPSR-WARN', '-GPSR-ID'], 'wax stove + candle: heat warnings; has product code'),
 ('PJ-245', ['TEX-FIBRE'], 'throw blanket'),
 ('PJ-251', ['TOY-STATUS'], 'weighted plush animal'),
 ('PJ-253', RAD, 'wireless mouse, AA not included: no battery duties, no USB-C rule'),
 ('PJ-254', ELEC, 'mains humidifier, IR remote'),
 ('PJ-255', TOY + ['-GPSR-ID'], 'wooden puzzle (kitten motif, not a pet product); has product code'),
 ('PJ-272', ['TEX-FIBRE', 'PPE-OVEN'], 'oven mitts = PPE + textile'),
 ('PJ-299', RAD + BAT + ['CHG-USBC'], 'bluetooth karaoke speaker'),
 ('PJ-303', ['FCM-DOC'], 'glass cup, natural bamboo lid: not a bamboo-plastic composite'),
 ('PJ-304', TOY, 'plush toy'),
 ('PJ-312', ['GPSR-WARN', 'CE-TOY', 'TOY-UNDER3'], 'toddler busy book: under-3 toy'),
 ('PJ-316', ELEC, 'mains hair styler'),
 ('PJ-325', ['TEX-FIBRE'], 'wearable blanket'),
 ('PJ-328', ELEC + BAT + ['BAT-REMOVE'], 'night lamp, "food-grade" silicone is not a food contact article'),
 ('PJ-344', ['TEX-FIBRE'], 'satin pillowcase set'),
 ('PJ-356', TOY + ELEC + BAT, 'kids camera'),
 ('PJ-358', ['GPSR-CHILD'] + ELEC + BAT + ['BAT-REMOVE'], 'kids alarm clock: child product, not a toy'),
 ('PJ-367', TOY + RAD + BAT + ['BAT-REMOVE', 'CHG-USBC'], 'kids bluetooth karaoke mic: toy + radio + USB-C'),
 ('PJ-470', RAD + BAT, 'solar wifi bird camera'),
 ('PJ-471', ELEC, 'mains foot massager'),
 ('PJ-472', ELEC, 'mains leg massager (no medical claim in text)'),
 ('PJ-474', RAD, 'wifi photo frame (mains)'),
 ('PJ-526', TOY + ELEC + BAT + ['BAT-REMOVE'], 'kids digital microscope'),
 ('PJ-539', TOY + ELEC, 'light-up building set'),
 ('PJ-248', [], 'dog toy: pet products are not toys'),
 ('PJ-233', ['GPSR-WARN'], 'sewing kit: scissors/needles'),
 ('PJ-224', [], 'laptop bed table: not an electrical product'),
]
cases = []
for sku, extra, note in real:
    r = cat[sku]
    cases.append({'id': sku, 'source': 'real (own catalog)', 'title': r['title_en'], 'description': clean(r['description_en']),
                  'countries': C4, 'manufacturerInEU': 'no', 'expect': sorted(set(BASE + [e for e in extra if not e.startswith('-')]) - {e[1:] for e in extra if e.startswith('-')}), 'note': note})
def add_lst(sku, src, countries, base, extra, note, lang):
    t, d = src[sku]
    cases.append({'id': sku + '-' + lang, 'source': 'real (own catalog, %s)' % lang, 'title': t, 'description': clean(d),
                  'countries': countries, 'manufacturerInEU': 'no', 'expect': sorted(set(base + extra)), 'note': note})
add_lst('PJ-005', en, C4, BASE, [], 'pet bowl "food-safe": pet bowls are not food contact materials', 'en')
add_lst('PJ-014', en, C4, BASE, [], 'remote control HOLDER is not electrical', 'en')
add_lst('PJ-016', en, C4, BASE, [], 'router SHELF is not radio equipment', 'en')
add_lst('PJ-015', en, C4, BASE, ['TEX-FIBRE'], 'laundry bags are textile products', 'en')
add_lst('PJ-015', de, 'DE', ['GPSR-MANUF', 'GPSR-ID', 'GPSR-RESP', 'DE-VERPACKG'], ['TEX-FIBRE'], 'German listing', 'de')
add_lst('PJ-005', pl, 'PL', ['GPSR-MANUF', 'GPSR-ID', 'GPSR-RESP'], [], 'Polish pet bowl', 'pl')
add_lst('PJ-006', de, 'DE', ['GPSR-MANUF', 'GPSR-ID', 'GPSR-RESP', 'DE-VERPACKG'], [], '"Spielzeug für Hunde" is a pet product, not a toy', 'de')
r = cat['PJ-304']
cases.append({'id': 'PJ-304-GB', 'source': 'real (own catalog)', 'title': r['title_en'], 'description': clean(r['description_en']),
              'countries': 'GB', 'manufacturerInEU': 'no', 'expect': ['GB-MARKING'], 'note': 'Great Britain only: EU rules not applied'})
S = lambda **k: cases.append(dict(source='synthetic edge case', manufacturerInEU=k.pop('m', 'unknown'), **k))
S(id='S01', title='Organic hydrating face cream 50 ml', description='Eco-friendly face cream that cures acne in 7 days. Chemical-free, 100% natural. Made in France.',
  countries='FR,DE', m='yes', expect=['GPSR-MANUF', 'GPSR-ID', 'COS-RP', 'COS-INCI', 'COS-CLAIM', 'CLM-ECO', 'DE-VERPACKG', 'FR-EPR'], note='cosmetic with medicinal + generic green claims')
S(id='S02', title='Antibacterial bamboo fibre kids cup set (4 cups)', description='Eco-friendly melamine cups with bamboo fibre, BPA free, 100% non-toxic, kills 99.9% of germs.',
  countries='DE,NL', expect=['GPSR-MANUF', 'GPSR-ID', 'GPSR-RESP', 'FCM-DOC', 'FCM-BAMBOO', 'CLM-BIOCIDE', 'CLM-ECO', 'CLM-NONTOXIC', 'GPSR-CHILD', 'DE-VERPACKG'], note='bamboo-melamine + biocidal claim')
S(id='S03', title='LED bulb E27 9W warm white 806 lm', description='Replaces 60W. 230V.',
  countries='DE,FR,PL', expect=['GPSR-MANUF', 'GPSR-ID', 'GPSR-RESP', 'GPSR-WARN', 'CE-ELEC', 'WEEE', 'ENERGY-LABEL', 'DE-VERPACKG', 'DE-ELEKTROG', 'FR-EPR'], note='light source needs energy label')
S(id='S04', title='Wireless Bluetooth earbuds with charging case', description='Micro USB charging, 300 mAh battery, CE approved, FDA approved. -50% today only, was €39.99.',
  countries='DE,FR', expect=['GPSR-MANUF', 'GPSR-ID', 'GPSR-RESP', 'GPSR-WARN', 'CLM-CE-APPROVED', 'CHG-USBC', 'CLM-FDA', 'PRICE-REDUCTION', 'WEEE', 'BAT-INFO', 'BAT-EPR', 'BAT-REMOVE', 'DE-VERPACKG', 'DE-ELEKTROG', 'DE-BATTDG', 'FR-EPR'], note='micro-USB earbuds')
S(id='S05', title="Women's T-shirt, 100% cotton feel", description='Ice silk sleeves. Composition: 95% cotton, 5% spandex.',
  countries='PL,EE', expect=['GPSR-MANUF', 'GPSR-ID', 'GPSR-RESP', 'TEX-NAME', 'TEX-100'], note='fibre names + 100% on a blend')
S(id='S06', title='Climate neutral bamboo toothbrush set', description='Biodegradable handle, carbon neutral shipping.',
  countries='DE', expect=['GPSR-MANUF', 'GPSR-ID', 'GPSR-RESP', 'CLM-OFFSET', 'CLM-BIODEG', 'DE-VERPACKG'], note='offsetting claim')
S(id='S07', title='Wooden stacking toy rainbow, 6 pieces, for children 3+',
  description='Model: WR-6P-01. Batch: 2611. Manufacturer: Example Toys Ltd, 12 Long Road, Shenzhen, info@example-toys.test. EU responsible person: Example Import, Parnu mnt 10, 10148 Tallinn, Estonia, eu@example-import.test. CE marked, tested to EN 71-1/2/3. Warning! Not suitable for children under 36 months. Small parts. Choking hazard.',
  countries='EE,DE', m='no', expect=['DE-VERPACKG'], note='compliant toy listing: only the off-listing DE packaging duty remains')
S(id='S08', title='Bluetooth speaker BX-20, USB-C rechargeable',
  description='Model: BX-20. Manufacturer: Example Audio Co., 8 Harbour Road, Hong Kong, support@example-audio.test. EU responsible person: Example Import, Parnu mnt 10, 10148 Tallinn, eu@example-import.test. CE. Charging: USB-C. Charger not included. Battery: Li-ion 3.7 V 1200 mAh, built in. Warning: do not expose to heat or water. WEEE-Reg.-Nr. DE 12345678.',
  countries='DE', m='no', expect=['WEEE', 'BAT-INFO', 'BAT-EPR', 'BAT-REMOVE', 'DE-VERPACKG', 'DE-BATTDG'], note='compliant electronics listing: only off-listing checks remain')
S(id='S09', title='Baby rattle teether 0+ months', description='Not suitable for children under 3 years. Silicone.',
  countries='FR', expect=['GPSR-MANUF', 'GPSR-ID', 'GPSR-RESP', 'CE-TOY', 'TOY-UNDER3', 'FR-EPR'], note='baby toy with a contradictory 0-3 warning')
S(id='S10', title='Bath towel 70x140, CE certified', description='100% cotton, 500 gsm.',
  countries='DE', expect=['GPSR-MANUF', 'GPSR-ID', 'GPSR-RESP', 'CE-MISUSE', 'CLM-CE-APPROVED', 'DE-VERPACKG'], note='CE on a towel')
S(id='S11', title='Laser pointer for cats, USB rechargeable', description='Red dot, 5 modes.',
  countries='NL,SE', expect=['GPSR-MANUF', 'GPSR-ID', 'GPSR-RESP', 'GPSR-WARN', 'CE-ELEC', 'LASER', 'WEEE', 'BAT-INFO', 'BAT-EPR', 'BAT-REMOVE'], note='laser product')
S(id='S12', title='LED tea lights, 12 pack, CR2032 included', description='Flickering warm light, 100 hours.',
  countries='IT,ES', expect=['GPSR-MANUF', 'GPSR-ID', 'GPSR-RESP', 'GPSR-WARN', 'CE-ELEC', 'WEEE', 'BAT-INFO', 'BAT-EPR', 'BAT-COIN'], note='coin cell warning')
S(id='S13', title='Electric heated blanket, UKCA marked', description='Double size, 220-240V EU plug, 6 heat settings, 100% polyester.',
  countries='DE', expect=['GPSR-MANUF', 'GPSR-ID', 'GPSR-RESP', 'GPSR-WARN', 'CE-UKCA-EU', 'CE-ELEC', 'WEEE', 'DE-ELEKTROG', 'DE-VERPACKG'], note='UKCA-only product offered in the EU')
S(id='S14', title='Neck massager with heat - relieves arthritis pain, clinically proven', description='USB rechargeable.',
  countries='PL', expect=['GPSR-MANUF', 'GPSR-ID', 'GPSR-RESP', 'GPSR-WARN', 'CE-ELEC', 'CLM-MEDICAL', 'WEEE', 'BAT-INFO', 'BAT-EPR', 'BAT-REMOVE'], note='medical claim')
S(id='S15', title='Kuscheltier Hase 30 cm', description='Weiches Plüschtier. Achtung! Nicht für Kinder unter 3 Jahren geeignet. Kleine Teile.',
  countries='DE', expect=['GPSR-MANUF', 'GPSR-ID', 'GPSR-RESP', 'CE-TOY', 'DE-VERPACKG'], note='German toy listing with warning')
S(id='S16', title='Koc z mikrofibry 150x200', description='Skład: 100% poliester. Rabat -30%.',
  countries='PL', expect=['GPSR-MANUF', 'GPSR-ID', 'GPSR-RESP', 'PRICE-REDUCTION'], note='Polish blanket with composition + discount')
json.dump(cases, open(os.path.join(HERE, 'cases.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(len(cases), 'cases')

# ---------------------------------------------------------------- held-out set
# Labelled on 2026-12-20 BEFORE the engine was run on them; never used for tuning.
held = [
 ('PJ-146', ['FCM-DOC']), ('PJ-147', ['FCM-DOC']), ('PJ-150', ['TEX-FIBRE']), ('PJ-162', ELEC),
 ('PJ-164', ['GPSR-WARN']), ('PJ-173', ['FOOTWEAR-LABEL']), ('PJ-176', ELEC), ('PJ-179', ELEC), ('PJ-182', ELEC),
 ('PJ-185', ['FCM-DOC']), ('PJ-186', []), ('PJ-195', []), ('PJ-198', ['TEX-FIBRE']), ('PJ-200', ELEC + BAT),
 ('PJ-207', []), ('PJ-215', ['TEX-FIBRE', '-GPSR-ID']), ('PJ-225', ['TEX-FIBRE']), ('PJ-229', ['-GPSR-ID']),
 ('PJ-232', ['TEX-FIBRE']), ('PJ-247', ['GPSR-WARN']), ('PJ-256', TOY), ('PJ-262', ELEC), ('PJ-266', ['TEX-FIBRE']),
 ('PJ-269', []), ('PJ-271', []), ('PJ-273', []), ('PJ-274', ['TEX-FIBRE']), ('PJ-292', []), ('PJ-301', ELEC + BAT),
 ('PJ-307', ELEC + BAT + ['BAT-REMOVE']), ('PJ-311', TOY), ('PJ-336', []), ('PJ-347', TOY + ELEC), ('PJ-354', TOY + ELEC),
 ('PJ-359', ELEC), ('PJ-363', ['GPSR-WARN', 'CE-TOY', 'TOY-UNDER3']), ('PJ-366', ['GPSR-WARN', 'CE-TOY', 'TOY-UNDER3']), ('PJ-477', ELEC),
]
hcases = []
for sku, extra in held:
    r = cat[sku]
    hcases.append({'id': sku, 'source': 'real (own catalog, held-out)', 'title': r['title_en'], 'description': clean(r['description_en']),
                   'countries': C4, 'manufacturerInEU': 'no',
                   'expect': sorted(set(BASE + [e for e in extra if not e.startswith('-')]) - {e[1:] for e in extra if e.startswith('-')})})
json.dump(hcases, open(os.path.join(HERE, 'heldout.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(len(hcases), 'held-out cases')
