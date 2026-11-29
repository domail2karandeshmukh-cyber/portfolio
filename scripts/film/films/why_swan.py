"""Every requirement of Swan's posting, with proof: a narrated film to send with the application.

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
    "intro": scene("intro", 0.8, [(0, "go('intro')"), (0.25, "on('i1')"), (0.6, "on('i2')"), (1.3, "on('i3')"), (at("intro", "Here is"), "list(170)")]),
    "who": scene("who", 0.8, [(0, "go('who')"), (at("who", "more than five years"), "on('w1'); count('w1', 900)"),
        (at("who", "more than a thousand"), "on('w2'); count('w2', 1400); tick('q-years q-range')"), (at("who", "At MongoDB"), "on('w3'); count('w3', 1200)"),
        (at("who", "for IT"), "cls('d1 d2 d3', 'lit')"), (at("who", "HR, Marketing"), "cls('d4 d5 d6', 'lit')")]),
    "tools": scene("tools", 0.8, [(0, "go('tools')"), (at("tools", "help center"), "on('u1')"), (at("tools", "knowledge base and"), "on('u2')"), (at("tools", "ticketing"), "on('u3')"),
        (at("tools", "a knowledge-base migration"), "on('u4'); tick('q-tools')"), (at("tools", "Confluence"), "on('u5')"), (at("tools", "Document360"), "on('u6')"),
        (at("tools", "MadCap"), "on('u7')"), (at("tools", "Git and"), "on('u8')"), (at("tools", "Markdown"), "on('u9')")]),
    "code": scene("code", 0.8, [(0, "go('code')"), (0.3, "on('c1')"), (at("code", "one commit per stage"), "tick('q-git q-mig')"),
        (at("code", "checked it with Vale"), "on('c2'); down('vn', 7, 0, 1500)"), (at("code", "published it"), "on('c3')")]),
    "proof": scene("proof", 0.8, [(0, "go('proof')"), (at("proof", "The old article"), "on('r1')"), (at("proof", "protected by a password"), "on('s-bad')"),
        (at("proof", "He proved it"), "on('s-good'); tick('q-edit q-guides')")]),
    "ai": scene("ai", 0.8, [(0, "go('ai')"), (at("ai", "At MongoDB"), "tick('q-ai')"), (at("ai", "In his case study"), "cls('apage', 'zoom')")]),
    "media": scene("media", 0.8, [(0, "go('media')"), (0.3, "on('m1 m2 rec'); cls('ph', 'go')"),
        (at("media", "product videos"), "on('t1')"), (at("media", "narrated"), "on('t2')"), (at("media", "voiceovers"), "on('t3')"), (at("media", "GIFs"), "on('t4')"),
        (at("media", "annotated"), "on('t5'); tick('q-plus')"), (at("media", "Snagit"), "on('t6')"), (at("media", "Final Cut"), "on('t7')"), (at("media", "Google Vids"), "on('t8')")]),
    "process": scene("process", 0.9, [(0, "go('process')")] + [(at("process", "runs content") + i * 0.32, f"cls('l{i + 1}', 'lit')") for i in range(7)]
        + [(at("process", "archive"), "tick('q-life')"), (at("process", "works with"), "on('q1 q2'); cls('e1 e2 e3', 'lit'); tick('q-team')"), (at("process", "twenty-nine"), "tick('q-a11y')")]),
    "card": scene("card", 2.8, [(0, "go('card'); calm()"), (0.3, "on('z1')"), (at("card", "karandeshmukh"), "on('z2')"), (at("card", "karandeshmukh") + 0.9, "on('z3')")]),
}

SCENES = [(f"{i + 1:02d}-{k}", s, a) for i, (k, (s, a)) in enumerate(_scenes.items())]
