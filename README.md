# PIN

[PIN website](https://thedoorw.github.io/PIN/)

Static website publishing repository. Contains only website runtime, public display data, site settings and source verification on the published branch.

- Entry: `index.html`
- Runtime: `app.js`, `research-sheet.js`, `site-settings.js`, `styles/`, `assets/`
- Public data: `catalog/entries.json`, `config/site.json`
- Verification: `node tools/verify.mjs`
- GitHub Pages: `main` / root; no build step required.

For local use, serve the files over HTTP. Private Google data requires Google authorization and is not stored in this public repository.

This is a publishing repository, not a development or discussion workspace. Historical records are retained; new development and review take place privately. Only approved website artifacts are published here.
