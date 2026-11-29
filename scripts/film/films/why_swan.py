"""Every requirement of Swan's posting, with proof: a narrated film to send with the application.

The film is drawn on a stage of its own (scripts/film/stages/why-swan), made from screenshots of the site's real pages:
the Swan page, the case study and its Docusaurus how-to. A narrator speaks about Karan in the third person
(lib/narration.cjs, "why-swan"). Each scene lasts as long as its narration, and its parts come in on the words that
name them. The captions are the narration's words, timed as the tool times its caption files, drawn in the picture
so that the film says everything with the sound off.
"""
import json, os, pathlib, shutil, subprocess, sys

HERE = pathlib.Path(__file__).resolve().parent.parent
ROOT = HERE.parent.parent
sys.path.insert(0, str(HERE))
from film import cue_text, FPS, LEAD  # noqa: E402

# The copy sent by email shows a phone number. It is given at render time (WHY_SWAN_PHONE) and never kept here: the
# site's copy, and this repository, show the email address only.
PHONE = os.environ.get("WHY_SWAN_PHONE", "").strip()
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


def at(seg, words):
    """When the narration reaches these words: its share of the segment's characters, from where the voice starts."""
    i = TEXT[seg].lower().find(words.lower())
    assert i >= 0, f"{seg}: no '{words}' in the narration"
    return LEAD + SPOKEN[seg] * i / len(TEXT[seg])


def cues(seg):
    """The captions of a segment, as the film tool times its caption files: each cue's share of the speech is its share
    of the characters."""
    chunks = cue_text(TEXT[seg])
    weights = [len(c.replace("\n", " ")) for c in chunks]
    span, t, out = SPOKEN[seg] + 0.3, LEAD, []
    for c, w in zip(chunks, weights):
        out.append((t, f"cap({json.dumps(c)})")); t += span * w / sum(weights)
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
    "intro": scene("intro", 0.6, [(0.15, "on('hi')")]),
    "who": scene("who", 0.7, [(0, "go('who'); ask('who')"), (at("who", "More than five years"), "on('w1'); count('w1', 900)"),
        (at("who", "over a thousand"), "on('w2'); count('w2', 1400); tick('r-years r-range')"), (at("who", "Five hundred"), "on('w3'); count('w3', 1200)"),
        (at("who", "for IT"), "cls('d1 d2 d3', 'lit')"), (at("who", "HR, Marketing"), "cls('d4 d5 d6', 'lit')")]),
    "tools": scene("tools", 0.7, [(0, "go('tools'); ask('tools')"), (at("tools", "help center"), "on('u1')"), (at("tools", "knowledge base,"), "on('u2')"), (at("tools", "ticketing"), "on('u3')"),
        (at("tools", "a knowledge-base migration"), "on('u4'); tick('r-tools')"), (at("tools", "Confluence"), "on('u5')"), (at("tools", "Document360"), "on('u6')"),
        (at("tools", "MadCap"), "on('u7')"), (at("tools", "Git and"), "on('u8')"), (at("tools", "Markdown"), "on('u9')")]),
    "code": scene("code", 0.7, [(0, "go('code'); ask('code')"), (at("code", "He took"), "commits(4000)"), (at("code", "one commit per stage"), "tick('r-git r-mig')"),
        (at("code", "brought Vale"), "on('c2'); down('vn', 7, 0, 1600)"), (at("code", "published it"), "on('sc3')")]),
    "proof": scene("proof", 0.7, [(0, "go('proof'); ask('proof')"), (at("proof", "The old article"), "on('r1')"), (at("proof", "protected by a password"), "on('s-bad')"),
        (at("proof", "He proved it"), "on('s-good'); tick('r-edit r-guides')")]),
    "ai": scene("ai", 0.7, [(0, "go('ai'); ask('ai')"), (1.0, "on('x1')"), (at("ai", "A GPT knowledge pack"), "on('x4 x5'); tick('r-ai')"),
        (at("ai", "his review caught"), "on('xs x2')"), (at("ai", "the AI had kept"), "on('x3')")]),
    "media": scene("media", 1.6, [(0, "go('media'); ask('media')"), (1.0, "play(2300); on('tr gs')"),
        (at("media", "product videos"), "on('t1')"), (at("media", "narrated"), "on('t2')"), (at("media", "voiceovers"), "on('t3')"), (at("media", "GIFs"), "on('t4')"),
        (at("media", "annotated"), "on('t5'); tick('r-plus')"), (at("media", "Snagit"), "on('t6')"), (at("media", "Final Cut"), "on('t7')"), (at("media", "Google Vids"), "on('t8')"), (at("media", "Google Vids") + 0.6, "on('yt')")]),
    "process": scene("process", 0.8, [(0, "go('process'); ask('process')")] + [(at("process", "from intake") + i * 0.3, f"cls('l{i + 1}', 'lit')") for i in range(7)]
        + [(at("process", "archive"), "tick('r-life')"), (at("process", "with engineering"), "on('q1 q2'); cls('e1 e2 e3', 'lit'); tick('r-team')"), (at("process", "twenty-nine"), "tick('r-a11y')")]),
    "card": scene("card", 6.5, [(0, "go('card'); calm(); cls('rail', 'done')" + (f"; tel({json.dumps(PHONE)})" if PHONE else "")), (0.3, "on('z1')"),
        (at("card", "Karan is ready"), "on('z4')"), (at("card", "the proof"), "on('sc1')"), (at("card", "his videos"), "on('sc2')"),
        (at("card", "his GIFs"), "on('sc3')"), (at("card", "his CV"), "on('sc4')"), (at("card", "Let's talk") - 0.2, "on('z3 z6')")]),
}

SCENES = [(f"{i + 1:02d}-{k}", s, a) for i, (k, (s, a)) in enumerate(_scenes.items())]
