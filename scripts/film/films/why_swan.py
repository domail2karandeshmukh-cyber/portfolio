"""Every requirement of Swan's posting, with proof: a narrated film to send with the application.

The film is drawn on a stage of its own (scripts/film/stages/why-swan), made from screenshots of the site's real pages:
the Swan page, the case study and its Docusaurus how-to. A narrator speaks about Karan in the third person
(lib/narration.cjs, "why-swan"). Each scene lasts as long as its narration, and its parts come in on the words that
name them. The captions are the narration's words, timed as the tool times its caption files, drawn in the picture
so that the film says everything with the sound off.
"""
import json, os, pathlib, re, shutil, subprocess, sys

HERE = pathlib.Path(__file__).resolve().parent.parent
ROOT = HERE.parent.parent
sys.path.insert(0, str(HERE))
from film import cue_text, FPS, LEAD  # noqa: E402

# The copy sent by email shows a phone number. It is given at render time (WHY_SWAN_PHONE) and never kept here: the
# site's copy, and this repository, show the email address only.
PHONE = os.environ.get("WHY_SWAN_PHONE", "").strip()
GREET = os.environ.get("WHY_SWAN_GREET", "").strip()   # the email copy's greeting on screen, such as a first name
NAME = "why-swan-email" if PHONE else "why-swan"
PAGE = "/_film/why-swan/index.html"
FRAME = (1280, 720, 1.5)
NARRATION = "why-swan"
BURN_CAPTIONS = False      # the stage draws its own captions, two lines at most
TOUCH = False
DEST = ("../swan/out", "why-swan-email") if PHONE else ("content/films", "why-swan")

# The stage is served with the built site while the film is made. It is not part of the site.
_stage = ROOT / "public/_film/why-swan"
shutil.rmtree(_stage, ignore_errors=True)
shutil.copytree(HERE / "stages/why-swan", _stage)

_scripts = json.loads(subprocess.run(["node", "-e", "console.log(JSON.stringify(require(process.argv[1]).SCRIPTS))", str(ROOT / "lib/narration.cjs")], capture_output=True, text=True, check=True).stdout)
TEXT = {g["id"]: g["text"] for g in _scripts[NARRATION]["segments"]}


def _length(seg):
    hits = sorted((ROOT / "content/narration" / NARRATION).glob(f"{seg}.*.mp3"))
    if not hits: return len(TEXT[seg]) / 14.5          # until it is recorded: about the narrator's pace
    return float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(hits[-1])], capture_output=True, text=True).stdout)


SPOKEN = {seg: _length(seg) for seg in TEXT}


def _frames(s): return round(s * FPS)


def _silences(seg):
    """The pauses in a segment's recording, [(start, end)] in seconds, as ffmpeg hears them."""
    hits = sorted((ROOT / "content/narration" / NARRATION).glob(f"{seg}.*.mp3"))
    if not hits: return []
    err = subprocess.run(["ffmpeg", "-hide_banner", "-i", str(hits[-1]), "-af", "silencedetect=noise=-38dB:d=0.1", "-f", "null", "-"], capture_output=True, text=True).stderr
    st = [float(x) for x in re.findall(r"silence_start: ([0-9.]+)", err)]
    en = [float(x) for x in re.findall(r"silence_end: ([0-9.]+)", err)]
    return list(zip(st, en))


def _anchors(seg):
    """Where the voice really is: (character, second) pairs. Each comma, full stop or question mark is matched to the
    nearest pause of the recording, so a beat lands on its word even when the narrator speeds up or lingers. Between two
    pauses, time is shared by characters."""
    text, length = TEXT[seg], SPOKEN[seg]
    pauses = _silences(seg)
    start = pauses[0][1] if pauses and pauses[0][0] < 0.05 else 0.0
    end = pauses[-1][0] if pauses and pauses[-1][1] > length - 0.08 else length
    inner = [q for q in pauses if q[0] > start + 0.05 and q[1] < end - 0.02]
    pts, used, last = [(0, start)], set(), start
    for m in re.finditer(r"[,.?!:;](?=\s)", text):
        b = m.end()
        guess = start + (end - start) * b / len(text)
        best = min((k for k in range(len(inner)) if k not in used and inner[k][0] > last), key=lambda k: abs(sum(inner[k]) / 2 - guess), default=None)
        if best is None or abs(sum(inner[best]) / 2 - guess) > 0.9: continue
        used.add(best); last = inner[best][1]
        pts += [(b - 1, inner[best][0]), (b + 1, inner[best][1])]
    pts.append((len(text), end))
    return pts


ANCHORS = {seg: _anchors(seg) for seg in TEXT}


def _when(seg, i):
    pts = ANCHORS[seg]
    for (c0, t0), (c1, t1) in zip(pts, pts[1:]):
        if c0 <= i <= c1: return t0 + (t1 - t0) * (i - c0) / max(1, c1 - c0)
    return pts[-1][1]


def at(seg, words):
    """When the narration reaches these words, from the recording's own pauses (see _anchors)."""
    i = TEXT[seg].lower().find(words.lower())
    assert i >= 0, f"{seg}: no '{words}' in the narration"
    return LEAD + _when(seg, i)


def cues(seg):
    """The captions of a segment, each shown when the voice reaches its first word."""
    text, out, pos = TEXT[seg], [], 0
    for c in cue_text(text):
        i = text.find(c.replace("\n", " ").split(" ")[0], pos)
        if i < 0: i = pos
        out.append((LEAD + _when(seg, i) - 0.08, f"cap({json.dumps(c)})")); pos = i + 1
    return out


def scene(seg, pad, beats):
    """A scene as long as its narration and `pad`, its beats [(seconds, js)] and its captions played in order."""
    seconds = _frames(LEAD + SPOKEN[seg] + pad) / FPS

    def act(f):
        events = sorted(beats + cues(seg), key=lambda e: e[0])
        done = 0
        for t, js in events:
            fr = max(done, min(_frames(t), _frames(seconds)))
            if fr > done: f.run((fr - done) / FPS); done = fr
            f.js("() => { " + js + " }")
        if _frames(seconds) > done: f.run((_frames(seconds) - done) / FPS)
    return seconds, act


def prepare(page):
    page.evaluate("() => Promise.all([document.fonts.ready, ...[...document.images].map(i => i.decode())]).then(() => 1)")


def state(f):
    return f.js("() => (document.querySelector('.slide.on') || {}).id || 'nothing'")


_scenes = {
    "intro": scene("intro", 0.6, ([(0, f"greet({json.dumps(GREET)})")] if GREET else []) + [(0.15, "on('hi')")]),
    "who": scene("who", 0.7, [(0, "go('who'); ask('who')"), (at("who", "More than five years"), "on('w1'); count('w1', 900)"),
        (at("who", "over a thousand"), "on('w2'); count('w2', 1400); tick('r-years r-range')"), (at("who", "Five hundred"), "on('w3'); count('w3', 1200)"),
        (at("who", "for IT"), "cls('d1 d2 d3', 'lit')"), (at("who", "HR, Marketing"), "cls('d4 d5 d6', 'lit')")]),
    "tools": scene("tools", 0.7, [(0, "go('tools'); ask('tools')"), (at("tools", "help center"), "on('u1')"), (at("tools", "knowledge base,"), "on('u2')"), (at("tools", "ticketing"), "on('u3')"),
        (at("tools", "a knowledge-base migration"), "on('u4'); tick('r-tools')"), (at("tools", "Confluence"), "on('u5')"), (at("tools", "Document360"), "on('u6')"),
        (at("tools", "MadCap"), "on('u7')"), (at("tools", "Git and"), "on('u8')"), (at("tools", "Markdown"), "on('u9')")]),
    "code": scene("code", 0.7, [(0, "go('code'); ask('code')"), (at("code", "I took"), "commits(4000)"), (at("code", "one commit per stage"), "tick('r-git r-mig')"),
        (at("code", "brought Vale"), "on('c2'); down('vn', 7, 0, 1600)"), (at("code", "published it"), "on('c3')")]),
    "api": scene("api", 0.9, [(0, "go('api'); ask('api')"), (at("api", "I built"), "on('g1'); seq('g-q1 g-q2 g-q3 g-q4 g-q5 g-q6', 140)"),
        (at("api", "just to document"), "seq('g-r1 g-r2 g-r3 g-r4', 160)"), (at("api", "Eleven examples"), "on('g2'); seq('g-c1 g-c2 g-c3 g-c4', 170)"),
        (at("api", "errors included"), "seq('g-c5 g-c6 g-c7', 200)"), (at("api", "every build"), "on('g4'); up('gn', 11, 900); tick('r-api')"),
        (at("api", "If one answer"), "on('g3')"), (at("api", "the build fails") + 0.6, "on('g5')")]),
    "proof": scene("proof", 0.7, [(0, "go('proof'); ask('proof')"), (at("proof", "The old article"), "on('r1')"), (at("proof", "protected by a password"), "on('s-bad')"),
        (at("proof", "I proved it"), "on('s-good'); tick('r-edit r-guides')")]),
    "ai": scene("ai", 0.7, [(0, "go('ai'); ask('ai')"), (1.0, "on('x1')"), (at("ai", "At MongoDB"), "on('x4')"), (at("ai", "the prompts and sources"), "on('x6')"),
        (at("ai", "validated before"), "on('x5'); tick('r-ai')"), (at("ai", "my review caught"), "on('xs x2')"), (at("ai", "the AI had kept"), "on('x3')")]),
    "media": scene("media", 6.2, [(0, "go('media'); ask('media')"), (1.0, "play(1500); on('tr')"),
        (at("media", "product videos"), "on('t1')"), (at("media", "narrated"), "on('t2')"), (at("media", "voiceovers"), "on('t3')"),
        (at("media", "annotated"), "on('t5')"), (at("media", "Snagit"), "on('t6')"), (at("media", "Final Cut"), "on('t7')"), (at("media", "Google Vids"), "on('t8')"),
        (at("media", "And GIFs"), "on('t4'); tick('r-plus'); gifbig(80)"), (at("media", "And GIFs") + 6.4, "on('yt')")]),
    "process": scene("process", 1.0, [(0, "go('process'); ask('process')"), (at("process", "the whole lifecycle"), "on('q1')"),
        (at("process", "request"), "cls('l1', 'lit'); status('Requested')"), (at("process", "plan,"), "cls('l2', 'lit'); status('Planned')"),
        (at("process", "draft,"), "cls('l3', 'lit'); status('Draft')"), (at("process", "review,"), "cls('l4', 'lit'); status('In review')"),
        (at("process", "approve,"), "cls('l5', 'lit'); status('Approved')"), (at("process", "publish,"), "cls('l6', 'lit'); status('Published', 'live')"),
        (at("process", "maintain"), "cls('l7', 'lit'); status('Updated', 'live'); ver('1.2')"), (at("process", "archive"), "cls('l8', 'lit'); status('Archived', 'old')"),
        (at("process", "working with"), "on('q2')"), (at("process", "engineering"), "cls('e1', 'lit')"), (at("process", "product and"), "cls('e2', 'lit')"),
        (at("process", "support."), "cls('e3', 'lit'); tick('r-team')")]),
    "measure": scene("measure", 0.9, [(0, "go('measure'); ask('measure')"), (at("measure", "For every page"), "on('p2')"),
        (at("measure", "searches with no result"), "on('m1')"), (at("measure", "was this helpful"), "on('m2')"),
        (at("measure", "support tickets"), "on('m3')"), (at("measure", "each with a fix"), "on('m4'); tick('r-life')")]),
    "access": scene("access", 0.9, [(0, "go('access'); ask('access')"), (at("access", "Alternative text"), "on('a1'); setTimeout(function () { on('a2'); }, 500)"),
        (at("access", "Axe-core"), "on('a4')"), (at("access", "on a desktop"), "on('a5')"), (at("access", "and a phone"), "on('a6')"),
        (at("access", "zero WCAG"), "on('a7')"), (at("access", "pseudo-locale"), "on('a3'); tick('r-a11y')")]),
    "card": scene("card", 6.5, [(0, "go('card'); calm(); cls('rail', 'done')" + (f"; tel({json.dumps(PHONE)})" if PHONE else "")), (0.3, "on('z1')"),
        (at("card", "I'm ready"), "on('z4')"), (at("card", "my portfolio"), "on('sc1')"), (at("card", "my videos"), "on('sc2')"),
        (at("card", "my GIFs"), "on('sc3')"), (at("card", "my CV"), "on('sc4')"), (at("card", "Let's talk") - 0.2, "on('z3 z6')")]),
}

SCENES = [(f"{i + 1:02d}-{k}", s, a) for i, (k, (s, a)) in enumerate(_scenes.items())]
