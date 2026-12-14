# EMAM Q&A Explorer

An independent search pilot for Engineer Muhammad Ali Mirza’s public Q&A sessions. The starter data covers ten **recent** official-channel uploads (sessions 255–264), not the ten most viewed across the channel. It contains 51 paraphrased chapter leads with links, upload dates and video runtimes. The [AskEMAM catalog](https://askemam.pk/) supplies the chapter offsets and mirrored video metadata; each record links to its source.

## Run it

Node 20+. No dependencies or API key required for the base app.

```sh
npm test
npm start
```

Open **http://127.0.0.1:3000**. Try “Giving zakat to a friend in debt”, which points to session 262 at 58:02. To host the keyless pilot, serve the contents of `dist/` over HTTPS with any static host. Opening `index.html` directly is not supported.

## Add transcripts

The pilot contains **zero transcripts** and **zero audited scripture citations**. Chapter titles are navigation leads; the app deliberately does not treat them as answers or extract a supposed reference from them. YouTube’s [official captions download endpoint](https://developers.google.com/youtube/v3/docs/captions/download) requires permission to edit a video’s captions.

- **Try a file privately:** choose **Import captions** in the app and select a matching SRT or WebVTT. These imports remain in browser memory, are not sent to a server and disappear on refresh. Search then returns a labeled transcript excerpt with its time range.
- **Build a shared corpus:** use caption files you have permission to store and distribute. `npm run import -- LkH19xH87ZA path/to/session-262.vtt` writes indexed segments to `dist/data/pilot.json`. Do not commit copyrighted or private transcripts without permission: this repository is public. Add future videos and chapter offsets to the same JSON, using real YouTube IDs, ISO upload dates, and runtimes in seconds.
- **Optional GPT summaries:** set server-side `OPENAI_API_KEY` and `OPENAI_MODEL` (a Chat Completions model with JSON mode), then run `npm start`. Only questions that match server-indexed transcript evidence qualify. The server sends the question and up to three excerpts to OpenAI, validates returned source IDs, and falls back to a labeled transcript excerpt when necessary. In-memory rate and concurrency limits are included; add authentication and deployment-level quotas before exposing a paid endpoint publicly. The private static preview does not run this server.

## Audit a reference

Add a record to `reviews` in the corpus for the exact video and segment start. A review can also contain a separate editor-written `summary`, `title`, and `keywords` when the answer has been checked against the clip. Example schema (illustrative, not a real verdict):

```json
{
  "videoId": "<11-character YouTube ID>",
  "start": 123,
  "references": [{
    "locator": "<collection, edition/number or surah:verse>",
    "sourceUrl": "https://example.org/primary-text",
    "status": "unverified",
    "note": "<what was actually cited and what the source says>"
  }]
}
```

Use `verified` when the reference and quoted substance match, `incorrect` only for a documented mismatch, `disputed` for a documented interpretation/authenticity dispute, and `unverified` otherwise. Different editions can use different numbering. The app never lets GPT assign these verdicts.
