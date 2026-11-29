"""A tour of the Swan page, to send with the link: the before and after, what backs each number, the three pieces of
work, the seven stages of the workflow, and the role's requirements matched to experience.

Silent, with the captions drawn in the picture, so it plays with the sound off in an email or a feed. The page is
the site's own; the film adds the captions, the pointer and the last card.
"""

NAME = "for-swan"
PAGE = "/for/swan"
FRAME = (1120, 630, 2)
OUTPUT = (1920, 1080)
NARRATION = None
BURN_CAPTIONS = True
TOUCH = False
DEST = ("content/films", "for-swan")

LAST_CARD = (
    '<h2>Selected work for the Technical Writer role at Swan.</h2>'
    '<p class="url">karandeshmukh.dev/for/swan</p>'
    '<p class="who"><b>Karan Deshmukh</b>Technical writer, with more than five years of documentation work.</p>'
)


def prepare(page):
    page.evaluate("() => document.fonts.ready.then(() => 1)")


def state(f):
    return f.js("() => 'scrolled to ' + Math.round(pageYOffset)")


def rest(f):
    f.js("() => document.activeElement && document.activeElement.blur()")


def hero(f):
    f.run(0.6)
    f.caption("A help-center article, <mark>before and after</mark>.")
    f.run(4.4)


def after(f):
    f.caption("The old steps left the account <mark>protected by a password alone</mark>.")
    f.run(2.6)
    f.caption("After: the same task as <mark>tested docs-as-code</mark>.")
    f.glide(250, 900)
    f.run(2.6)


def numbers(f):
    f.caption("Each number says <mark>what backs it</mark>.")
    f.glide(880, 1500)
    f.run(4.6)


def work(f):
    f.caption("Three pieces of work, <mark>each opens in the browser</mark>.")
    f.glide(f.top("#work-h") - 90, 1500)
    f.run(3.0)
    f.glide(f.top("#work-h") + 620, 1200)
    f.run(3.0)


def workflow(f):
    f.caption("How I work: <mark>seven stages</mark>, each with what it produced.")
    f.glide(f.top("#wf-h") - 90, 1400)
    f.run(1.8)
    f.tap("#t-wf-structure", 0.4)
    rest(f)
    f.run(1.1)
    f.tap("#t-wf-validate", 0.4)
    rest(f)
    f.run(1.1)
    f.tap("#t-wf-publish", 0.4)
    rest(f)
    f.run(1.6)


def fit(f):
    f.caption("The role's requirements, <mark>matched to my experience</mark>.")
    f.glide(f.top("#fit-h") - 90, 1500)
    f.run(4.8)


def card(f):
    f.caption("")
    f.js("h => __film.end(h)", LAST_CARD)
    f.run(4.6)


SCENES = [
    ("01-hero", 5.0, hero),
    ("02-after", 5.2, after),
    ("03-numbers", 4.6, numbers),
    ("04-work", 6.0, work),
    ("05-workflow", 6.8, workflow),
    ("06-fit", 4.8, fit),
    ("07-card", 4.6, card),
]
