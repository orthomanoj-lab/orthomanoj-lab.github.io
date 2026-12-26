# Dr Manoj Kumar H. V. — personal website

Static single-page website for Dr Manoj Kumar H. V., Bengaluru.

- `index.html` — the page (the text inside `<main>` is what the visual editor changes)
- `styles.css` — design and responsive layout
- `main.js` — mobile navigation, sticky header state, copy-email button, local editor
- `local-editor-server.mjs` — local preview server + save endpoint for the visual editor
- `assets/portrait.jpg` — portrait
- `assets/og-card.jpg` — social sharing card
- `assets/docs/` — downloadable working papers and design studies
- `assets/fonts/` — self-hosted Newsreader, Inter and IBM Plex Mono (Latin subsets)

## Edit the page in the browser

Start the local editor server:

```sh
node local-editor-server.mjs
```

Then open:

- Preview: http://127.0.0.1:8765/
- Editor: http://127.0.0.1:8765/edit

Click any text on the page and type. Use **Save changes** (or Ctrl/Cmd+S).
Saving writes to `index.html` and puts a timestamped copy of the previous version
in `../site-edit-backups/`. The editor only runs on this laptop (127.0.0.1);
it is not part of the public GitHub Pages site.

A plain preview without editing also works with `python3 -m http.server`.

## Publishing

The site is designed for GitHub Pages from the repository `orthomanoj-lab.github.io`
(public repository). The live address is https://orthomanoj-lab.github.io/.

After it is live, a small text correction can also be made directly on GitHub:
open `index.html` → pencil icon → edit the visible text → Commit changes.

## Notes

Research documents are working drafts shared for discussion. They are not medical
devices, are not clinically validated, and are not medical advice.

The full SpineNav design study is not included in this public repository; the site
carries a summary and says the design study is available on request.
