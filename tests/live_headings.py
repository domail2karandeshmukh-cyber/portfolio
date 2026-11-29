"""The headings the studio tools write in the browser, in English, checked against the house rule (src/style.js
titleCase). The build's Title Case pass sees only the HTML it writes; this sees what a visitor sees once a tool has
drawn its panels. A count beside a heading (<small>) is not part of it.

    python3 tests/live_headings.py http://localhost:8765
"""
import json, re, subprocess, sys, pathlib
from playwright.sync_api import sync_playwright

B = sys.argv[1].rstrip("/") if len(sys.argv) > 1 else "http://localhost:8765"
ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGES = ["/studio", "/studio/aerospace", "/studio/ietm", "/studio/ietm?dm=DMC-ARFRIG-A-20-00-00-00A-520A-A", "/studio/ietm?dm=DMC-ARFRIG-A-20-00-00-00A-421A-A",
         "/studio/ietm?dm=DMC-ARFRIG-A-00-00-00-00A-941A-D", "/studio/csdb", "/studio/ipc", "/studio/s1000d", "/studio/ste100", "/studio/screenshots", "/studio/guides",
         "/studio/video", "/studio/kb", "/studio/control", "/studio/dita"]
seen = {}
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={"width": 1366, "height": 900})
    for u in PAGES:
        pg.goto(B + u); pg.wait_for_timeout(1800)
        for t, x in pg.evaluate("""() => [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')].filter(e => e.offsetParent !== null && !e.closest('[data-case=as-written],textarea,[contenteditable]'))
            .map(e => { const c = e.cloneNode(true); c.querySelectorAll('small').forEach(s => s.remove()); return [e.tagName, c.textContent.replace(/\\s+/g, ' ').trim()]; }).filter(x => x[1])"""):
            seen.setdefault(x, (u, t))
    b.close()
names = list(seen)
cased = json.loads(subprocess.run(["node", "-e", "const S=require(process.argv[1]);let d='';process.stdin.on('data',c=>d+=c).on('end',()=>process.stdout.write(JSON.stringify(JSON.parse(d).map(S.titleCase))))", str(ROOT / "src/style.js")],
                                  input=json.dumps(names), capture_output=True, text=True, check=True).stdout)
bad = [(seen[n][0], seen[n][1], n, c) for n, c in zip(names, cased) if n != c]
for u, t, n, c in bad: print(f"{u} {t}: '{n}' -> '{c}'")
print(f"{len(names)} headings on {len(PAGES)} studio views: {len(bad)} not in Title Case")
sys.exit(1 if bad else 0)
