"""Build publications.claritasz.com from the folders in this repository.

The folders are the single source of truth. Netlify runs this script on every
push; nothing it writes (nl/, en/) is committed. Standard library only.

The reports series closed in October 2026. Its PDFs stay in reports/ under
their published addresses and are no longer listed on the site.

Research notes are not listed here. They live in research-notes/ and are read
in the visitor's browser from research-notes/index.json by assets/research-notes.js, so a new note needs no
build. netlify.toml skips builds for pushes that only touch research-notes/,
linkedin-outbox/ or .github/.
"""

import html
import pathlib

ROOT = pathlib.Path(__file__).parent
BRAND = "https://claritasz.com"

TEXT = {
    "nl": {
        "locale": "nl_NL", "lang_label": "Taal",
        "title": "Publicaties", "lead": "Essays, papers en AI prompts. Vrij te lezen en te gebruiken.",
        "essays": "Essays", "papers": "Papers", "prompts": "AI prompts",
        "essay_ambiguity": "Een reflectie of betoog, dat één gedachte uitwerkt.",
        "essay_any": "Waarom goed testontwerp bepaalt wat agentic AI-tests aantonen en welke risico’s ze scheppen.",
        "paper_chain": "Bron, beleid, principe, kader, richtlijn, maatregel. Hoe besluiten door een organisatie stromen.",
        "paper_grounds": "Architectuurpraktijk in complexe, veranderende omgevingen.",
        "paper_grammar": "Een model met zeven objecten voor het beschrijven van diensten via expliciete relaties, eigenaren en afspraken.",
        "prompt_provenance": "Voor Copilot. Maakt architectuurbesluiten herleidbaar: documentatie en databaseschema. Vrij te gebruiken.",
        "notes": "Research Notes",
        "notes_loading": "Laden…",
        "source": "Bron op GitHub", "back": "Terug",
    },
    "en": {
        "locale": "en_GB", "lang_label": "Language",
        "title": "Publications", "lead": "Essays, papers and AI prompts. Free to read and to use.",
        "essays": "Essays", "papers": "Papers", "prompts": "AI prompts",
        "essay_ambiguity": "A reflection or argument, developing a single thought.",
        "essay_any": "Why test design determines what agentic AI testing can show—and what risks it creates.",
        "paper_chain": "Source, policy, principle, framework, guideline, measure. How decisions flow through an organisation.",
        "paper_grounds": "Architecture practice in complex, changing environments.",
        "paper_grammar": "A seven object grammar for describing services through explicit relations, owners and agreements.",
        "prompt_provenance": "For Copilot. Makes architecture decisions traceable: documentation and database schema. Free to use.",
        "notes": "Research Notes",
        "notes_loading": "Loading…",
        "source": "Source on GitHub", "back": "Back",
    },
}


def e(text):
    return html.escape(text, quote=True)


def tile(href, title, text="", where="", cls="tile"):
    parts = [f'        <a class="{cls}" href="{e(href)}">']
    parts.append(f"          <h3>{e(title)}</h3>")
    if text:
        parts.append(f"          <p>{e(text)}</p>")
    if where:
        parts.append(f'          <p class="where">{e(where)}</p>')
    parts.append("        </a>")
    return "\n".join(parts)


def section(heading, body, anchor=""):
    ident = f' id="{anchor}"' if anchor else ""
    lines = [f'  <section class="section"{ident}>', '    <div class="wrap">', f"      <h2>{e(heading)}</h2>"]
    lines += [body, "    </div>", "  </section>"]
    return "\n".join(lines)


def tiles(items):
    return '      <div class="tiles">\n' + "\n".join(items) + "\n      </div>"


def page(lang, path, title, lead, main, back, scripts=""):
    t = TEXT[lang]
    other = "en" if lang == "nl" else "nl"
    here = f'<span aria-current="true" lang="{lang}">{lang.upper()}</span>'
    there = f'<a href="/{other}/{path}" hreflang="{other}" lang="{other}">{other.upper()}</a>'
    nav = f"{here}\n        {there}" if lang == "nl" else f"{there}\n        {here}"
    crumb_html = f'\n    <p class="crumb"><a href="{back}">{e(t["back"])}</a></p>'
    full = f"ClaritasZ · {title}"
    url = f"https://publications.claritasz.com/{lang}/{path}"
    return f"""<!DOCTYPE html>
<html lang="{lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{e(full)}</title>
<meta name="description" content="{e(lead)}">
<link rel="canonical" href="{url}">
<link rel="alternate" hreflang="nl" href="https://publications.claritasz.com/nl/{path}">
<link rel="alternate" hreflang="en" href="https://publications.claritasz.com/en/{path}">
<link rel="icon" href="{BRAND}/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="{BRAND}/brand.css">
<link rel="stylesheet" href="{BRAND}/site.css">
<meta property="og:title" content="{e(full)}">
<meta property="og:description" content="{e(lead)}">
<meta property="og:url" content="{url}">
<meta property="og:type" content="website">
<meta property="og:locale" content="{t["locale"]}">{scripts}
</head>
<body>

<header class="hero">
  <div class="wrap">
    <div class="top">
      <a class="logo" href="{BRAND}/{lang}/"><img src="{BRAND}/claritasz-wordmark.svg" alt="ClaritasZ"></a>
      <nav class="lang" aria-label="{t["lang_label"]}">
        {nav}
      </nav>
    </div>{crumb_html}
    <h1>{e(title)}</h1>
    <p>{e(lead)}</p>
  </div>
</header>

<main>
{main}
</main>

<footer>
  <div class="wrap">
    <p><span class="tagline">ClaritasZ</span> · Consistent in design. Powered by logic.</p>
    <p><a href="https://github.com/ClaritasZ/Publications" target="_blank" rel="noopener">{e(t["source"])}</a></p>
  </div>
</footer>

</body>
</html>
"""


def index_page(lang):
    t = TEXT[lang]
    notes = (f'      <div data-research-notes="list">\n'
             f'        <p class="note-message">{e(t["notes_loading"])}</p>\n      </div>')
    main = "\n".join([
        section(t["notes"], notes, "research-notes"),
        section(t["essays"], tiles([tile("/essays/ClaritasZ_Any_Direction_Will_Do_v1_0.pdf",
                                         "Any Direction Will Do", t["essay_any"], "PDF · 1.0"),
                                    tile("/essays/ClaritasZ_Ambiguity_Is_the_Attack_Surface_v1_0.pdf",
                                         "Ambiguity Is the Attack Surface", t["essay_ambiguity"], "PDF · 1.0")]), "essays"),
        section(t["papers"], tiles([tile("/papers/the-governance-chain.pdf", "The Governance Chain", t["paper_chain"], "PDF"),
                                    tile("/papers/explicit-grounds.pdf", "Explicit Grounds", t["paper_grounds"], "PDF"),
                                    tile("/papers/the-grammar-of-work.pdf", "A Grammar of Work", t["paper_grammar"], "PDF · EN")]), "papers"),
        section(t["prompts"], tiles([tile("/prompts/provenance-framework-v1.0.zip", "Provenance Framework",
                                          t["prompt_provenance"], "ZIP · 1.0")]), "prompts"),
    ])
    return page(lang, "", t["title"], t["lead"], main, back=f"{BRAND}/{lang}/", scripts=NOTES_SCRIPT)


NOTES_SCRIPT = '\n<script src="/assets/research-notes.js" defer></script>'


def viewer_page():
    """One page for every research note. netlify.toml rewrites
    /research-notes/RN-YYYY-MM-DD to it; the script fills in the note."""
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>ClaritasZ · Research Note</title>
<meta name="description" content="A ClaritasZ Research Note.">
<link rel="icon" href="{BRAND}/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="{BRAND}/brand.css">
<link rel="stylesheet" href="{BRAND}/site.css">
<meta property="og:title" content="ClaritasZ · Research Note">
<meta property="og:type" content="article">
<meta property="og:locale" content="en_GB">
<style>
  .note-actions {{ margin: 0 0 1.5rem; }}
  .note-frame {{ width: 100%; height: 85vh; border: 0; box-shadow: 0 1px 6px rgba(0,0,0,.18); background: #fff; }}
</style>
<script src="/assets/research-notes.js" defer></script>
</head>
<body>

<header class="hero" id="note-head">
  <div class="wrap">
    <div class="top">
      <a class="logo" href="{BRAND}/en/"><img src="{BRAND}/claritasz-wordmark.svg" alt="ClaritasZ"></a>
    </div>
    <p class="crumb"><a href="/en/#research-notes">Research Notes</a></p>
    <h1>Research Note</h1>
    <p class="note-meta"></p>
  </div>
</header>

<main>
  <section class="section">
    <div class="wrap" data-research-notes="viewer">
      <p class="note-message">Loading…</p>
    </div>
  </section>
</main>

<footer>
  <div class="wrap">
    <p><span class="tagline">ClaritasZ</span> · Consistent in design. Powered by logic.</p>
    <p><a href="https://github.com/ClaritasZ/Publications" target="_blank" rel="noopener">Source on GitHub</a></p>
  </div>
</footer>

</body>
</html>
"""


def write(rel, content):
    target = ROOT / rel
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(content, encoding="utf-8")


def main():
    for lang in TEXT:
        write(f"{lang}/index.html", index_page(lang))
    write("note/index.html", viewer_page())


if __name__ == "__main__":
    main()
