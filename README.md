# bmis235-html-4 · Chunk It

Two tools for one problem: I put off any assignment I think will take more than 4 hours.

| Page | What it does |
|---|---|
| `index.html` | Home page: problem statement, links to the tools, "Did it work?" |
| `chunker.html` | **Assignment Chunker.** Upload any assignment's instructions (PDF, .docx, .txt, or pasted text) and it builds chunks from them: due date, each part or bullet, rubric points, and format/citation rules. Breaks work into chunks (45 min max by default) and flags any chunk that's too big. Comes loaded with the MKTG310 Marketing Plan, mapped to the rubric (10.0 points). |
| `timeline.html` | **Timeline Planner.** Spreads the remaining chunks evenly between today and the due date, shows today's goal, has a focus timer, and exports to a calendar (.ics). |

The instructions reader (`js/parser.js`) runs entirely in the browser. Files are never uploaded. PDF and Word reading use bundled copies of [pdf.js](https://github.com/mozilla/pdf.js) and [mammoth.js](https://github.com/mwilliamson/mammoth.js) in `vendor/`.

Data is saved in the browser (localStorage). Use **Download file / Import file** in the Chunker to share an assignment with group members.

## Deploy on Cloudflare Pages

1. Go to dash.cloudflare.com, then **Workers & Pages → Create → Pages → Connect to Git**.
2. Pick the `bmis235-html-4` repo.
3. Set **Framework preset:** None, leave **Build command** empty, and set **Build output directory** to `/`.
4. Click **Save and Deploy**. Your link will be `https://bmis235-html-4.pages.dev` (or something close to it).
