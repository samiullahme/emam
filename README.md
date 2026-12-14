# EMAM Q&A Explorer

An independent search MVP for Engineer Muhammad Ali Mirza’s public Q&A. The corpus contains ten selected official-channel videos: nine recent Sunday sessions (256–264) and one special Q&A. It includes 46 paraphrased Sunday chapter leads, seven reviewed summaries from the special Q&A and six reference checks against primary texts. It is not an all-time view ranking.

The [AskEMAM catalog](https://askemam.pk/) supplies chapter offsets and video metadata. The seven original paraphrases use the [timestamped public transcript of the special Q&A](https://pickscribe.com/v/Ze95k0VqsM8). Full third-party captions are not copied into this public repository. The transcript may have recognition errors, so the video remains the source of record. Each answer links to the clip and transcript evidence.

## Run it

Node 20+. No dependencies or API key required for the base app.

```sh
npm test
npm start
```

Open **http://127.0.0.1:3000**. Try “Who created God?”, which opens a reviewed, source-linked answer, or “Giving zakat to a friend in debt”, which points to session 262 at 58:02. You can also ask one or multiple original questions in the same submission. The browser composes answers from the relevant reviewed details, quotes imported caption evidence when relevant, and marks questions or clauses it cannot answer. The keyless version is evidence-driven and does not require an LLM. To host the keyless pilot, serve the contents of `dist/` over HTTPS with any static host. Opening `index.html` directly is not supported.

## Add transcripts

The public data contains reviewed paraphrases, not raw third-party caption files. Where only a chapter title was available, the app offers a navigation lead and does not invent an answer or a citation. YouTube’s [official captions download endpoint](https://developers.google.com/youtube/v3/docs/captions/download) requires permission to edit a video’s captions.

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

Use `verified` when the source can be identified in the clip and the quoted substance matches, `matched` for identifiable parallel wording where the exact source or numbering was not specified, `incorrect` only for a documented mismatch, `disputed` for a documented interpretation/authenticity dispute, and `unverified` otherwise. Different editions can use different numbering. The app never lets GPT assign these verdicts.
