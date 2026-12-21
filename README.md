# ListSafe

EU product-compliance pre-check for marketplace listings. Paste a listing (or a CSV of listings), choose the target countries, and ListSafe lists what the law requires in that online offer, with the official source and article for every finding and a draft fix text.

Proof of concept for the NeuraViz AI Challenge 2026-27 (Stage 4), by Mick Paja.

**Live demo:** https://agebreakco-prog.github.io/listsafe/ · **Demo video (2:39):** https://agebreakco-prog.github.io/listsafe/video/listsafe-demo.mp4

AI disclosure: built with help from an AI coding assistant; the idea, rule choices, labels and decisions are mine.

> **Guidance, not legal advice.** ListSafe points out likely gaps and links the official text for each one. It can be wrong or incomplete. You decide, and you verify with the source or the competent authority. Corpus date: 2026-12-20.

## What it checks

| Area | Examples of checks | Main sources |
|---|---|---|
| General product safety | manufacturer details, EU responsible person, product identifier, warnings in the online offer | Reg. (EU) 2023/988 (GPSR) Art. 16, 19; Reg. (EU) 2019/1020 Art. 4 |
| CE / UKCA | CE for toys, electrical, radio; CE claimed on non-CE products; UKCA-only goods in the EU; "CE approved" wording | Reg. (EC) 765/2008 Art. 30; Dir. 2009/48/EC, 2014/35/EU, 2014/30/EU, 2011/65/EU, 2014/53/EU |
| Toys | age warning visible before purchase, under-3 toys, toy status of plush items, magnets, phthalates | Dir. 2009/48/EC Art. 2, 11, Annex II, Annex V; REACH Annex XVII entries 51-52; Reg. (EU) 2025/2509 (from 2030) |
| Radio / common charger | USB-C and "charger included" statement | Dir. (EU) 2022/2380 amending Dir. 2014/53/EU |
| Batteries, WEEE, energy, lasers | battery labelling, producer registration, user-replaceable from 18 Feb 2027, coin-cell warnings, WEEE symbol and registration, energy label for light sources, consumer lasers | Reg. (EU) 2023/1542 Art. 11, 13, 55, 56; Dir. 2012/19/EU Art. 14, 16, 17; Reg. (EU) 2017/1369; Del. Reg. (EU) 2019/2015; Decision 2014/59/EU |
| Textiles, footwear, PPE | fibre composition visible before purchase, Annex I fibre names, "100%" on blends, animal-origin parts, footwear materials, oven gloves as PPE | Reg. (EU) 1007/2011 Art. 5, 7, 9, 12, 14, 16; Dir. 94/11/EC; Reg. (EU) 2016/425 |
| Cosmetics | EU responsible person and CPNP, ingredient list, medicinal claims | Reg. (EC) 1223/2009 Art. 4, 13, 19, 20; Reg. (EU) 655/2013 |
| Food contact | documents and labelling, bamboo-melamine composites, BPA | Reg. (EC) 1935/2004; Reg. (EU) 10/2011; Dir. 84/500/EEC; Reg. (EU) 2024/3190 |
| Claims | generic green claims (banned since 27 Sep 2026), offsetting claims, biodegradable, antibacterial (treated articles), medical claims, "non-toxic", "FDA approved", price reductions | Dir. 2005/29/EC Annex I points 4a, 4c (added by Dir. (EU) 2024/825); Reg. (EU) 528/2012 Art. 58; Reg. (EU) 2017/745 Art. 2, 7; Dir. 98/6/EC Art. 6a |
| Country modules | DE: LUCID packaging register, stiftung ear (WEEE, batteries), StVZO bicycle lights. FR: EPR, IDU, Triman. GB: CE/UKCA, GPSR not applicable | VerpackG, ElektroG, BattDG, StVZO; Code de l'environnement; UK guidance |

All 38 sources and their URLs are in `docs/listsafe-engine.js` (`SOURCES`) and listed in the app footer.

Severity levels: **fail** = the listing contains something prohibited or misleading; **missing** = required information is absent from the listing; **check** = an obligation that very likely applies but cannot be verified from the text (registration, CE documents); **info** = context, not scored.

## How it works

1. **Read**: product features (toy, battery, radio, textile, food contact, claims, ...) are extracted from title and description with a transparent multilingual lexicon (EN, DE, FR, PL, ET and more). In the full system a multimodal LLM fills the same feature schema; the evidence for every feature is shown in the app.
2. **Decide**: deterministic rules decide which obligations apply for each target country.
3. **Cite**: a citation gate drops any finding without an official source and pinpoint ("no source = no claim"). The tests verify there are 0 uncited findings.
4. **Fix**: a draft text block and standard warnings in the target languages (toy and coin-cell warnings).

Everything runs in the browser. The listing text is never sent anywhere. Nothing is published automatically; the seller decides.

## Evaluation

`tests/cases.json` (frozen output of `tests/build_cases.py`, which reads my private catalog files; 72 listings: real listings from my own marketplace catalog plus synthetic edge cases for rules my catalog never triggered) and `tests/heldout.json` (38 real listings, labelled before the engine first ran on them). Unit of evaluation: one (listing, obligation) pair.

| Set | Listings | Labels | Recall | Precision |
|---|---|---|---|---|
| Held-out, first blind run | 38 | 275 | 98.5% | 94.4% |
| Development + held-out, current engine | 110 | 894 | 100% | 100% |
| Target from the proposal | | | >= 90% | >= 80% |

The blind run is the honest number; the current-engine row is no longer blind. All 7 blind-run errors were text-reading errors, not legal-rule errors (details and the per-listing table: [tests/RESULTS.md](tests/RESULTS.md)). The labels are my own reading of the law, not a lawyer's review; this is a limitation of the evaluation.

## Run it

```bash
python3 build.py            # unit tests + evaluation, regenerates docs/examples.js and tests/RESULTS.md
node tests/run-tests.js     # evaluation only (exit code 1 if targets are missed)
node tests/unit.js          # invariants: citation gate, CSV parser, sources
python3 -m http.server -d docs 8000   # then open http://localhost:8000
```

No dependencies besides Node.js (tests) and Python 3 (build script, local server). The app itself is static HTML/JS.

**GitHub Pages**: push the repository, then Settings > Pages > Deploy from a branch > `main` / `docs`. `docs/.nojekyll` is included.

**Deep links**: `index.html#ex=0` ... `#ex=12` open an example; `#csv` runs the sample CSV.

## Demo video

`docs/video/listsafe-demo.mp4` (2:39, 1280x720, no voice) is rendered by `video/render_demo.py` from real screenshots of the app (`video/shots/`, taken with headless Edge from the deep links above) plus code-drawn slides.

## Limitations

- Rule coverage is focused on the product types I actually sell (household goods, toys, small electronics, textiles). Many areas are not covered (machinery, chemicals and mixtures (CLP), food, medical devices beyond claims, construction products, detailed national rules outside DE/FR/GB).
- The text extractor can misread unusual wording; every feature it detected is shown so the seller can see why a rule fired.
- "Check" items cannot be verified from listing text (registrations, test reports).
- Law changes: every source has a corpus date; the plan is a weekly refresh with change detection.

## Disclosure

Built by Mick Paja with help from an AI coding assistant. The idea, rule choices and test labels are mine. Not affiliated with the EU, any Member State authority or any marketplace.

License: MIT.
