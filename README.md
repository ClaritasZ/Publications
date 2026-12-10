# ClaritasZ Publications

Everything ClaritasZ publishes, in one place: essays, papers and AI prompts.

| Kind | Folder |
|---|---|
| Essays | [`essays/`](./essays/) |
| Papers | [`papers/`](./papers/) |
| AI prompts | [`prompts/`](./prompts/) |
| Research notes | [`research-notes/`](./research-notes/) |

Published files are never overwritten. A new version is added next to the previous one.

## Reports

The weekly and monthly reports series closed in October 2026. The published editions remain in [`reports/`](./reports/) under their original addresses and are no longer listed on the site.

## How to publish

publications.claritasz.com is built from these folders on every push to `main` (see `build.py`). Essays, papers and AI prompts each have their own description in `build.py`; adding one there is a separate step.

Research notes need no build and no change to `build.py`. Each note is a PDF, a JSON file and a PNG with the same name in `research-notes/`, listed in the register `research-notes/index.json`; the site reads the register live and shows each at `/research-notes/RN-YYYY-MM-DD`. Pushes that only touch `research-notes/`, `linkedin-outbox/` or `.github/` do not start a Netlify build.
