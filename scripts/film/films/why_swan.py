"""Three reasons to hire Karan as Swan's technical writer: a narrated film to send with the application.

The film is drawn on a stage of its own (scripts/film/stages/why-swan), made from screenshots of the site's real pages:
the Swan page, the case study and its Docusaurus how-to. A narrator speaks about Karan in the third person
(lib/narration.cjs, "why-swan"). Each scene lasts as long as its narration, and its parts come in on the words that
name them. The captions are the narration's words, timed as the tool times its caption files, drawn in the picture
so that the film says everything with the sound off.
"""
import json, pathlib, shutil, subprocess, sys

HERE = pathlib.Path(__file__).resolve().parent.parent
ROOT = HERE.parent.parent
sys.path.insert(0, str(HERE))
from film import cue_text, FPS, LEAD  # noqa: E402

NAME = "why-swan"
PAGE = "/_film/why-swan/index.html"
FRAME = (1280, 720, 1.5)
NARRATION = "why-swan"
BURN_CAPTIONS = False      # the stage draws its own captions, two lines at most
TOUCH = False
DEST = ("content/films", "why-swan")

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
    "intro": scene("intro", 0.7, [(0, "go('intro')"), (0.25, "on('i1')"), (0.7, "on('i2')"), (1.5, "on('i3')")]),
    "scale": scene("scale", 0.9, [(0, "go('scale')"), (at("scale", "At MongoDB"), "on('t1')"), (at("scale", "supported the migration"), "on('t2')"), (at("scale", "At Magna"), "on('t3')")]),
    "before": scene("before", 0.7, [(0, "go('before')"), (at("before", "This help-center"), "on('n1')"), (at("before", "delete"), "on('r1'); cls('bcard','zoom')"), (at("before", "For a moment"), "on('n2')")]),
    "after": scene("after", 0.8, [(0, "go('after')"), (0.5, "on('o1')"), (at("after", "checked against"), "cls('az','zoom'); on('m1')"), (at("after", "an audit"), "on('f1')"), (at("after", "MDX"), "on('f2')"), (at("after", "Vale"), "on('f3')"), (at("after", "a Docusaurus"), "on('f4')"), (at("after", "tested for translation"), "on('f5')")]),
    "evidence": scene("evidence", 0.9, [(0, "go('evidence')"), (at("evidence", "Each requirement"), "cls('ftab','zoom'); on('h1')"), (at("evidence", "verified professional"), "on('h2')"), (at("evidence", "or an independent"), "on('h3')")]),
    "new": scene("new", 0.8, [(0, "go('new')"), (0.3, "on('w1')"), (at("new", "He hasn't worked"), "on('w2')"), (at("new", "The nearest"), "on('w3')")]),
    "card": scene("card", 2.6, [(0, "go('card')"), (0.3, "on('c1')"), (at("card", "karandeshmukh"), "on('c2')"), (at("card", "karandeshmukh") + 0.9, "on('c3')")]),
}

SCENES = [(f"{i + 1:02d}-{k}", s, a) for i, (k, (s, a)) in enumerate(_scenes.items())]
