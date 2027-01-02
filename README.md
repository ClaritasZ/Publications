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

Research notes, papers and essays need no build and no change to `build.py`. Each folder has a register (`research-notes/index.json`, `papers/index.json`, `essays/index.json`) that the site reads live. A publication is shown at `/research-notes/RN-YYYY-MM-DD`, `/papers/<name>` or `/essays/<name>`. Topics come from the registers; if `topics.json` exists it is the controlled list of topics. Pushes that only touch these folders, `topics.json`, `display.json`, `linkedin-outbox/` or `.github/` do not start a Netlify build.

## What the overview shows

`display.json` decides what the overview shows. The site reads it live, so a change needs no build. It never removes anything: the archive and every address keep working.

| Setting | Meaning |
|---|---|
| `order` | Order of the sections: `papers`, `essays`, `prompts`, `research-notes`. A section left out comes last; the archive always closes the page. |
| `days` | How many days a publication stays on the overview, today included. `null` is no limit. |
| `max` | The highest number shown. `null` is no limit; `0` with `min` `0` hides the section, unless something is pinned. |
| `min` | The newest publications that stay, whatever `days` and `max` say. |
| `pin` | Publications that always stay, by address: `"papers/the-governance-chain"`. |
| `archive` | Publications taken off the overview, by address. |

`archive` wins over `pin`, `pin` over `min`, and `min` over `days` and `max`. A language version stands for the whole work. Choosing a topic shows every publication on that topic, whatever `display.json` says. A missing file or an invalid value falls back to the defaults in `assets/publications.js`.


## LinkedIn publication outbox

`linkedin-outbox/` is the explicit authorization and delivery queue for the ClaritasZ LinkedIn company page. Publishing a document on the website does **not** by itself authorize a LinkedIn post. The existing daily Research Note automation and its `RN-YYYY-MM-DD.json` contract are unchanged (including its 400–600-word text, approved thumbnail and immediate publication).

For an ad-hoc essay, paper or AI prompt, first publish and verify the corresponding public file/page. Once the owner has approved the LinkedIn text, its publication and its timing, add exactly one new immutable JSON record per commit:

```json
{
  "approved": true,
  "publication_id": "PUB-essays-example_v1_0",
  "title": "Example",
  "url": "https://publications.claritasz.com/essays/example_v1_0",
  "text": "The approved company-page post.\n\nhttps://publications.claritasz.com/essays/example_v1_0\n\n#Kenniswerk",
  "mode": "addToQueue"
}
```

Name the record `linkedin-outbox/<publication_id>.json`. Use `PUB-essays-<PDF stem>`, `PUB-papers-<PDF stem>` or `PUB-prompts-<ZIP stem>`, preserving the exact version and filename stem. Essays and papers must be uniquely registered with the matching title; prompts must have a published ZIP. The post must include the exact stable website URL and fit within LinkedIn's 3,000-character limit. The owner must explicitly select `mode`: `shareNow` (immediate), `addToQueue` (next Buffer slot), or `customScheduled` (specified date and time). There is no default. For `customScheduled` include `due_at` as an ISO 8601 timestamp with timezone, e.g. `2027-01-15T10:00:00+01:00` for 10:00 Dutch winter time. For other modes omit `due_at`. Ask the owner if the timing has not been specified. An optional `description` overrides the link-card description. An optional `image` must be the corresponding 1200×627 PNG at the raw GitHub URL in the publication folder; a post without an image uses a link card.

Write from the ClaritasZ company perspective. Do not use personal-name hashtags. Use genuine, verified mentions only where the publication channel supports them; the automated ad-hoc contract currently rejects literal @mentions and uses plain names instead. Hashtags can cover topics and organizations.

The workflow verifies the public package, requires exactly one unlocked ClaritasZ LinkedIn company page, checks for existing Buffer posts (including drafts and errors), and refuses duplicates. It never publishes an existing record just because the workflow changes. Check the workflow result and Buffer status before adding another record, since GitHub Actions concurrency is not a FIFO queue.

For status verification, add `linkedin-outbox/status/<publication_id>.json` with `{"publication_id":"<publication_id>","post_id":"<Buffer post ID>"}`. For recovery after a confirmed failure without an existing Buffer post, add `linkedin-outbox/retry/<publication_id>-retry1.json` with `{"publication_id":"<publication_id>","retry":true}`; use the next unused retry number for subsequent recovery. Never change the original outbox record. The existing Research Note status and retry contracts continue using `note_id`.

For a separately authorized scheduling change to an already scheduled ad-hoc message, add `linkedin-outbox/schedule/<publication_id>-schedule1.json` with `{"approved":true,"publication_id":"<publication_id>","post_id":"<Buffer post ID>","mode":"shareNow"}` (or the explicitly selected other mode, including `due_at` if required). Use the next unused schedule number for subsequent changes. The workflow verifies the company page and publication URL, changes the existing post only, and refuses to create another post or alter an already sent post.

A successful Buffer request is not proof of LinkedIn publication: report the actual returned status (e.g. scheduled or sent) and verified scheduled timestamp when available.
