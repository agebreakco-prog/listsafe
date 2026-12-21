"""Renders the ListSafe demo video (no face, no voice) from real screenshots of the app plus
code-drawn slides. Frames are drawn with PIL and piped to ffmpeg.
Usage: python3 render_demo.py [ffmpeg path]   -> listsafe-demo.mp4 (1280x720, 30 fps, ~2:40)
Screenshots in shots/ are taken with headless Edge/Chrome from docs/index.html#ex=<n> (see README)."""
import json, math, os, subprocess, sys
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
FF = sys.argv[1] if len(sys.argv) > 1 else '/mnt/c/ProgramData/chocolatey/bin/ffmpeg.exe'
W, H, FPS = 1280, 720, 30
FONT = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
BOLD = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
MONO = '/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf'
f = lambda size, bold=False: ImageFont.truetype(BOLD if bold else FONT, size)
BG, INK, MUTED, ACC = (246, 247, 249), (22, 32, 44), (91, 103, 118), (31, 95, 191)
FAIL, MISS, CHECK, OK = (180, 35, 24), (161, 92, 0), (31, 95, 191), (18, 122, 70)
R = json.load(open(os.path.join(HERE, '..', 'docs', 'results.json')))
_cache = {}
def shot(n):
    if n not in _cache: _cache[n] = Image.open(os.path.join(HERE, 'shots', n + '.png')).convert('RGB')
    return _cache[n]

def ease(x): x = max(0.0, min(1.0, x)); return x * x * (3 - 2 * x)

def wrap(d, text, font, width):
    words, lines, cur = text.split(), [], ''
    for w in words:
        t = (cur + ' ' + w).strip()
        if d.textlength(t, font=font) <= width: cur = t
        else: lines.append(cur); cur = w
    if cur: lines.append(cur)
    return lines

def caption(img, text, sub=None):
    d = ImageDraw.Draw(img, 'RGBA')
    font, sf = f(27, True), f(20)
    lines = wrap(d, text, font, W - 160)
    h = 26 + 36 * len(lines) + (30 if sub else 0)
    d.rounded_rectangle((60, H - h - 28, W - 60, H - 28), 14, fill=(16, 24, 34, 232))
    y = H - h - 14
    for ln in lines:
        d.text((84, y), ln, font=font, fill=(255, 255, 255)); y += 36
    if sub: d.text((84, y + 2), sub, font=sf, fill=(170, 196, 235))

def slide(title, bullets=(), kicker=None, t=1.0):
    img = Image.new('RGB', (W, H), BG); d = ImageDraw.Draw(img)
    d.rectangle((0, 0, W, 8), fill=ACC)
    y = 90
    if kicker: d.text((90, 60), kicker.upper(), font=f(18, True), fill=ACC); y = 92
    for ln in wrap(d, title, f(42, True), W - 180):
        d.text((90, y), ln, font=f(42, True), fill=INK); y += 54
    y += 22
    for i, b in enumerate(bullets):
        a = ease((t - 0.6 - i * 0.9) / 0.5)
        if a <= 0: continue
        col = tuple(int(BG[k] + (INK[k] - BG[k]) * a) for k in range(3))
        d.ellipse((92, y + 12, 102, y + 22), fill=ACC)
        for j, ln in enumerate(wrap(d, b, f(28), W - 240)):
            d.text((120, y), ln, font=f(28), fill=col); y += 38
        y += 14
    return img

def logo(d, x, y, s=64):
    d.rounded_rectangle((x, y, x + s, y + s), s // 5, fill=ACC)
    d.text((x + s / 2, y + s / 2), 'LS', font=f(int(s * .42), True), fill='white', anchor='mm')

def title_frame(t):
    img = Image.new('RGB', (W, H), BG); d = ImageDraw.Draw(img)
    a = ease(t / 1.2)
    logo(d, 90, 200, 96)
    d.text((210, 196), 'ListSafe', font=f(64, True), fill=INK)
    d.text((212, 272), 'EU compliance pre-check for marketplace listings', font=f(30), fill=MUTED)
    if a > 0:
        d.text((90, 380), 'Every finding cites the official law text. Guidance, not legal advice.', font=f(26), fill=INK)
        d.text((90, 440), 'NeuraViz AI Challenge 2026-27  |  Stage 4 proof of concept  |  Mick Paja', font=f(22, True), fill=ACC)
    d.rectangle((0, H - 8, int(W * ease(t / 6)), H), fill=ACC)
    return img

def pipeline_frame(t):
    img = Image.new('RGB', (W, H), BG); d = ImageDraw.Draw(img)
    d.rectangle((0, 0, W, 8), fill=ACC)
    d.text((90, 50), 'HOW IT WORKS', font=f(18, True), fill=ACC)
    d.text((90, 80), 'Four steps, all in the browser', font=f(40, True), fill=INK)
    boxes = [('1  Read', 'Features from the\ntitle + description:\ntoy? battery? radio?\ntextile? claims?'),
             ('2  Decide', 'Deterministic rules\nper target country\n(EU + DE, FR, GB)'),
             ('3  Cite', 'Citation gate:\nno official source\n+ article =\nno finding'),
             ('4  Fix', 'Checklist + draft\ntext with standard\nwarnings in each\ntarget language')]
    bw, gap, x0, y0 = 255, 28, 90, 210
    for i, (h, body) in enumerate(boxes):
        a = ease((t - 0.5 - i * 1.6) / 0.6)
        if a <= 0: continue
        x = x0 + i * (bw + gap); yy = y0 + int((1 - a) * 30)
        d.rounded_rectangle((x, yy, x + bw, yy + 230), 16, fill='white', outline=(221, 226, 232), width=2)
        d.rounded_rectangle((x, yy, x + bw, yy + 8), 4, fill=ACC)
        d.text((x + 20, yy + 26), h, font=f(28, True), fill=INK)
        d.multiline_text((x + 20, yy + 78), body, font=f(20), fill=MUTED, spacing=9)
        if i < 3: d.polygon([(x + bw + 6, yy + 110), (x + bw + 22, yy + 120), (x + bw + 6, yy + 130)], fill=ACC)
    if t > 8:
        d.text((90, 500), 'Step 1 here uses a transparent multilingual lexicon so results are reproducible.', font=f(22), fill=INK)
        d.text((90, 535), 'In the full system a multimodal LLM fills the same feature schema; rules and citations stay deterministic.', font=f(22), fill=INK)
        d.text((90, 590), f"{R['rules']} rules  |  {R['sources']} official sources (EUR-Lex + national law portals)  |  corpus date {R['corpusDate']}", font=f(20, True), fill=ACC)
    return img

def eval_frame(t):
    img = Image.new('RGB', (W, H), BG); d = ImageDraw.Draw(img)
    d.rectangle((0, 0, W, 8), fill=ACC)
    d.text((90, 50), 'EVALUATION', font=f(18, True), fill=ACC)
    d.text((90, 80), 'Tested on my own real listings', font=f(40, True), fill=INK)
    p = lambda x: f'{100 * x:.1f}%'
    hb, dv, ho = R['heldoutBlind'], R['dev'], R['heldout']
    rows = [('Set', 'Listings', 'Labels', 'Recall', 'Precision'),
            ('Development (real + synthetic)', dv['n'], dv['tp'] + dv['fn'], p(dv['recall']), p(dv['precision'])),
            ('Held-out, first blind run', hb['n'], hb['tp'] + hb['fn'], p(hb['recall']), p(hb['precision'])),
            ('Held-out, after fixing its errors', ho['n'], ho['tp'] + ho['fn'], p(ho['recall']), p(ho['precision'])),
            ('Target from the proposal', '', '', '>= 90%', '>= 80%')]
    xs = [90, 560, 700, 850, 1010]
    for i, r in enumerate(rows):
        if ease((t - 0.4 - i * 0.7) / 0.4) <= 0: continue
        y = 170 + i * 52
        if i == 0: d.rectangle((80, y - 8, 1190, y + 38), fill=(232, 240, 252))
        if i == 2: d.rectangle((80, y - 8, 1190, y + 38), fill=(255, 244, 224))
        for j, c in enumerate(r):
            d.text((xs[j], y), str(c), font=f(23, i == 0 or i == 2), fill=INK)
    if t > 4.5:
        d.text((90, 450), f"0 uncited claims (automatic check).  Unit: one (listing, obligation) pair; {hb['tp'] + hb['fn'] + dv['tp'] + dv['fn']} labels in total.", font=f(21), fill=INK)
    if t > 7:
        d.text((90, 505), 'Lessons from the blind run: all 7 errors were in reading messy text,', font=f(23, True), fill=INK)
        d.text((90, 540), 'not in the legal rules: "hot water bottle" read as a drinking bottle, "faux rabbit fur"', font=f(21), fill=MUTED)
        d.text((90, 572), 'as real fur, "clockwork" as a clock, "18m+" age not parsed. That is the step an LLM', font=f(21), fill=MUTED)
        d.text((90, 604), 'extractor should take over, while rules and citations stay checkable.', font=f(21), fill=MUTED)
    return img

def pan_kf(name, kfs, t):
    im = shot(name); y = kfs[0][1]
    for i in range(1, len(kfs)):
        if t >= kfs[i][0]: y = kfs[i - 1][1] + (kfs[i][1] - kfs[i - 1][1]) * ease((t - kfs[i][0]) / 1.4) if t < kfs[i][0] + 1.4 else kfs[i][1]
    y = int(max(0, min(im.height - H, y)))
    return im.crop((0, y, W, y + H))

def pan(name, y0, y1, t, dur, crop_top=0):
    im = shot(name)
    y = int(y0 + (y1 - y0) * ease((t - 1.0) / max(0.1, dur - 3.0)))
    y = max(crop_top, min(im.height - H, y))
    return im.crop((0, y, W, y + H))

# scene list: (duration, frame function(t), captions [(start, text, sub)])
S = []
S.append((7, title_frame, []))
S.append((13, lambda t: slide('Selling one product in ten EU countries means ten sets of rules',
    ['Since 13 Dec 2024 the GPSR requires manufacturer, EU responsible person, product ID and warnings in every online offer',
     'Toys, electronics, batteries, textiles, food contact items and claims each add their own rules',
     'Rules sit on national sites in 24 languages; marketplaces delist without saying which rule was missed',
     'A lawyer costs more than a micro-seller earns on a hundred orders'], 'The problem', t), []))
S.append((16, pipeline_frame, []))
S.append((26, lambda t: pan_kf('toy', [(0, 0), (4.5, 300), (11.5, 1050), (17.5, 1580), (21.5, 1900)], t), [
    (0, 'A real listing from my own shop: "Highland cow plush toy", for DE, FR, PL, EE', 'Pasted as-is. Nothing leaves the browser.'),
    (5, 'ListSafe reads it as a toy and lists what the law requires in the online offer', 'GPSR Art. 19: manufacturer, EU responsible person, product identifier, warnings'),
    (12, 'The toy age warning must be visible before purchase, also online', 'Toy Safety Directive 2009/48/EC Art. 11 and Annex V'),
    (18, 'Every finding links the official text; country duties come as "check" items', 'Germany: LUCID packaging register. France: EPR / IDU / Triman'),
    (22, 'A draft fix with the standard warning in German, French, Polish and Estonian', 'The seller reviews it. Nothing is published automatically.')]))
S.append((20, lambda t: pan_kf('bamboo', [(0, 0), (3.5, 300), (14, 540)], t), [
    (0, 'Synthetic edge case: "antibacterial bamboo fibre kids cups, eco-friendly"', None),
    (4, 'FAIL: bamboo filler in melamine is not an authorised plastic food contact substance', 'Regulation (EU) No 10/2011, Art. 5 and Annex I'),
    (10, 'FAIL: generic "eco-friendly" claims are banned since 27 Sep 2026', 'Directive 2005/29/EC Annex I point 4a, added by Directive (EU) 2024/825'),
    (15, 'FAIL: "kills 99.9% of germs" makes it a treated article', 'Biocidal Products Regulation (EU) 528/2012 Art. 58')]))
S.append((18, lambda t: pan_kf('karaoke', [(0, 0), (4.5, 1150), (9.5, 2150), (13.5, 1750)], t), [
    (0, 'Real listing: kids Bluetooth karaoke microphone', 'Toy + radio equipment + rechargeable battery in one product'),
    (5, 'Common charger rule: USB-C and "charger included or not" must be stated', 'Radio Equipment Directive as amended by Directive (EU) 2022/2380'),
    (10, 'Battery: labelling, producer registration, and user-replaceable from 18 Feb 2027', 'Batteries Regulation (EU) 2023/1542 Art. 11, 13, 55, 56'),
    (14, 'Radio + toy: CE under the RED and the Toy Safety Directive', None)]))
S.append((10, lambda t: pan('compliant', 0, 0, t, 10), [
    (0, 'A listing written the right way: 0 fails, 0 missing', 'Only the off-listing German packaging registration remains to check')]))
S.append((14, lambda t: pan('csv', 170, 170, t, 14), [
    (0, 'Batch mode: a whole CSV export from a marketplace at once', '12 sample listings with counts per listing; click a row for its findings'),
    (7, 'Export all findings with their legal sources as CSV', 'Works offline; GitHub Pages static site')]))
S.append((16, eval_frame, []))
S.append((11, lambda t: slide('Built to be safe to rely on',
    ['No source = no claim: the citation gate drops any finding without an official source',
     'Clear notice: guidance, not legal advice; uncertain items are "check", not verdicts',
     'Runs locally: listing text never leaves the browser, no account, no buyer data',
     'The seller always decides; every item links the original text and its date'], 'Responsibility', t), []))
S.append((8, lambda t: slide('Next: LLM feature extraction, more countries, the 200-listing study',
    ['Try it: the ListSafe web app (GitHub Pages)', 'Code, rules, tests and results table in the repository'], 'ListSafe  |  Mick Paja', t), []))

total = sum(s[0] for s in S)
print('duration', total, 's')
if os.environ.get('PREVIEW'):
    PREV = os.environ['PREVIEW']
    os.makedirs(PREV, exist_ok=True)
    for si, (dur, fn, caps) in enumerate(S):
        for t in (dur * 0.3, dur * 0.85):
            img = fn(t); cur = [c for c in caps if c[0] <= t]
            if cur: caption(img, cur[-1][1], cur[-1][2])
            img.save(os.path.join(PREV, 's%02d_%d.png' % (si, int(t))))
    sys.exit(0)
out = os.path.join(HERE, 'listsafe-demo.mp4')
cmd = [FF, '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
       '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo', '-shortest',
       '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '96k',
       '-movflags', '+faststart', 'listsafe-demo.mp4']
p = subprocess.Popen(cmd, stdin=subprocess.PIPE, cwd=HERE, stderr=subprocess.DEVNULL)
prev = None
for si, (dur, fn, caps) in enumerate(S):
    n = int(dur * FPS)
    for k in range(n):
        t = k / FPS
        img = fn(t)
        cur = [c for c in caps if c[0] <= t]
        if cur: caption(img, cur[-1][1], cur[-1][2])
        if k < 12 and prev is not None:  # short cross-fade between scenes
            img = Image.blend(prev, img, (k + 1) / 12)
        if k == n - 1: prev = img
        p.stdin.write(img.tobytes())
p.stdin.close(); p.wait()
print('wrote', out, 'rc', p.returncode)
