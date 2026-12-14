"""Build publications.claritasz.com: the frame of the site.

The publications themselves are not in this script. Research Notes, Papers and
Essays each have a register in this repository (research-notes/index.json,
papers/index.json, essays/index.json) and assets/publications.js reads those
registers in the visitor's browser. A new publication therefore needs no build
and no change here. netlify.toml skips builds for pushes that only touch the
publication folders, topics.json, linkedin-outbox/ or .github/.

Netlify runs this script when the frame changes; nothing it writes (nl/, en/,
note/) is committed. Standard library only.

The reports series closed in October 2026. Its PDFs stay in reports/ under
their published addresses and are no longer listed on the site.
"""

import html
import pathlib

ROOT = pathlib.Path(__file__).parent
BRAND = "https://claritasz.com"
SCRIPT = '\n<script src="/assets/publications.js" defer></script>'

TEXT = {
    "nl": {
        "locale": "nl_NL", "lang_label": "Taal",
        "title": "Publicaties", "lead": "Research notes, papers, essays en AI prompts. Vrij te lezen en te gebruiken.",
        "archive_title": "Archief", "archive_lead": "Alle research notes, papers en essays, per maand.",
        "prompts": "AI prompts",
        "prompt_provenance": "Voor Copilot. Maakt architectuurbesluiten herleidbaar: documentatie en databaseschema. Vrij te gebruiken.",
        "loading": "Laden…", "archive": "Archief",
        "source": "Bron op GitHub", "back": "Terug",
    },
    "en": {
        "locale": "en_GB", "lang_label": "Language",
        "title": "Publications", "lead": "Research notes, papers, essays and AI prompts. Free to read and to use.",
        "archive_title": "Archive", "archive_lead": "All research notes, papers and essays, by month.",
        "prompts": "AI prompts",
        "prompt_provenance": "For Copilot. Makes architecture decisions traceable: documentation and database schema. Free to use.",
        "loading": "Loading…", "archive": "Archive",
        "source": "Source on GitHub", "back": "Back",
    },
}

STYLE = """
<style>
  .topics { display: flex; flex-wrap: wrap; gap: .5rem; }
  .topic { padding: .25rem .75rem; border: 1px solid currentColor; border-radius: 1rem; text-decoration: none; }
  .topic.active { background: #004225; color: #fff; border-color: #004225; }
  .more { margin-top: 1rem; }
  .note-actions { margin: 0 0 1.5rem; }
  .note-frame { width: 100%; height: 85vh; border: 0; box-shadow: 0 1px 6px rgba(0,0,0,.18); background: #fff; }
</style>"""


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


def page(lang, path, title, lead, main, back):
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
<meta property="og:locale" content="{t["locale"]}">{STYLE}{SCRIPT}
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


def dynamic(kind, lang, *after):
    """The part assets/publications.js fills in: topic bar and publications.
    Anything in `after` stays inside the page block, below the publications."""
    t = TEXT[lang]
    extra = "".join("\n" + part for part in after)
    return (f'<div data-page="{kind}">\n'
            f'  <section class="section"><div class="wrap" data-topics></div></section>\n'
            f'  <div data-overview>\n'
            f'    <section class="section"><div class="wrap"><p class="note-message">{e(t["loading"])}</p></div></section>\n'
            f'  </div>{extra}\n'
            f'</div>')


def index_page(lang):
    t = TEXT[lang]
    prompts = section(t["prompts"], tiles([tile("/prompts/provenance-framework-v1.0.zip", "Provenance Framework",
                                                t["prompt_provenance"], "ZIP · 1.0")]), "prompts")
    archive = section(t["archive"], f'      <p><a href="/{lang}/archive/">{e(t["archive_lead"])}</a></p>', "archive")
    notes = '<div data-notes></div>'  # research notes, filled in by the script
    main = "\n".join([dynamic("overview", lang, prompts, notes), archive])
    return page(lang, "", t["title"], t["lead"], main, back=f"{BRAND}/{lang}/")


def archive_page(lang):
    t = TEXT[lang]
    return page(lang, "archive/", t["archive_title"], t["archive_lead"], dynamic("archive", lang),
                back=f"/{lang}/")


def viewer_page():
    """One page for every publication. netlify.toml rewrites /research-notes/RN-...,
    /papers/<name> and /essays/<name> to it; the script fills in the publication."""
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>ClaritasZ · Publication</title>
<meta name="description" content="A ClaritasZ publication.">
<link rel="icon" href="{BRAND}/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="{BRAND}/brand.css">
<link rel="stylesheet" href="{BRAND}/site.css">
<meta property="og:title" content="ClaritasZ · Publication">
<meta property="og:type" content="article">
<meta property="og:locale" content="en_GB">{STYLE}{SCRIPT}
</head>
<body>

<header class="hero" id="note-head">
  <div class="wrap">
    <div class="top">
      <a class="logo" href="{BRAND}/en/"><img src="{BRAND}/claritasz-wordmark.svg" alt="ClaritasZ"></a>
    </div>
    <p class="crumb"><a href="/en/">Publications</a></p>
    <h1>Publication</h1>
    <p class="note-meta"></p>
  </div>
</header>

<main data-page="viewer">
  <section class="section">
    <div class="wrap" data-viewer>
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
        write(f"{lang}/archive/index.html", archive_page(lang))
    write("note/index.html", viewer_page())


if __name__ == "__main__":
    main()
