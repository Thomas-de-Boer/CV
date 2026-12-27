# Thomas de Boer: CV website

A static CV site with a small, working neural-network demo on the page. No
framework and no backend.

| Path          | What                                                              |
| ------------- | ----------------------------------------------------------------- |
| `index.html`  | The CV page.                                                      |
| `assets/`     | Its styles (`main.css`), scripts and fonts. `site.js` runs the page, `demo.js` is the small digit demo, `js/` holds the three scenes and `vendor/` the libraries. |
| `ai/`         | The neural network: Rust source, weights and the full demo page (`ai/web/`). See [`ai/README.md`](ai/README.md). |

## Run it locally

```bash
cd ai
wasm-pack build nn-wasm --target web --release --out-dir ../web/pkg
cd ..
py -m http.server 8000        # WASM won't load from file://
```

Then open <http://localhost:8000>. The full demo is at
<http://localhost:8000/ai/web/>.

## Editing the content

- Text in both languages (English and Dutch) lives in `STRINGS` at the top of
  `assets/site.js`. Change it there: the text in `index.html` is only what
  shows before the script runs, and is replaced by `STRINGS`.
- Every section has its own look: the air hockey table (`js/ice.js`), the
  chessboard with a piece per project (`js/board.js`, Three.js), the paper pad
  (`demo.js`), the timeline (`site.js`) and the badminton court you can play
  on (`js/court.js`). `js/snap.js` lets the page settle on a section.
  Colours, sizes and spacing are variables at the top of `assets/main.css`.
- To add a school or job, copy an `<li>` in the timeline in `index.html` and set
  `data-from` and `data-to` (years; leave out `data-to` for "now"). The bars and
  the year axis place themselves.
- The projects are the repositories pinned on the GitHub profile, stored
  in `assets/projects.json`. Every deploy refreshes that file; to refresh it
  locally run `bash tools/update-projects.sh` (needs the GitHub CLI). To give a project a picture,
  upload one on GitHub under the repository's **Settings → Social preview**
  (1280×640 works best); it appears with the project after the next deploy. If the
  repository has a **Website** set in its About box, the project also gets a
  "Visit website" link.
- `assets/og-image.png` is the picture shown when the site's link is shared;
  its source is `tools/og-image.html`. `assets/apple-touch-icon.png` comes from
  `tools/touch-icon.html` the same way.
- The chess pieces in `assets/models/` are from Poly Haven (CC0, see `LICENSE.txt` there).
- The full demo in `ai/web/` draws the network in 3D (`network3d.js`), or flat
  without WebGL (`visualizer.js`). It shares `assets/main.css`.
- To add a photo: put a square photo (at least 600×600) at `assets/photo.jpg`
  and remove the comment markers around `photo` in `index.html`.
- The font is Gabarito (`assets/fonts/gabarito-latin.woff2`, SIL Open Font
  License in `assets/fonts/gabarito-OFL.txt`).

## Deploying

`.github/workflows/deploy.yml` tests the Rust code, builds the WASM module and
publishes the site to GitHub Pages on every push to `main`. In the repository
settings, set **Pages → Source** to **GitHub Actions**. All paths are
relative, so it works under `/<repo-name>/`.
