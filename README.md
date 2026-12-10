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

publications.claritasz.com is built from these folders on every push to `main` (see `build.py`). AI prompts are still described in `build.py`.

Research notes, papers and essays need no build and no change to `build.py`. Each folder has a register (`research-notes/index.json`, `papers/index.json`, `essays/index.json`) that the site reads live. A publication is shown at `/research-notes/RN-YYYY-MM-DD`, `/papers/<name>` or `/essays/<name>`. Topics come from the registers; if `topics.json` exists it is the controlled list of topics. Pushes that only touch these folders, `topics.json`, `linkedin-outbox/` or `.github/` do not start a Netlify build.
