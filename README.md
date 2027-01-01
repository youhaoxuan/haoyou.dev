# haoyou.dev

Haoxuan You's personal site. Source of truth; auto-deploys to Cloudflare Workers on push to `main`.

- `public/`: the static site (HTML, CSS and JS, no build step here)
  - `index.html`: home, with the cell film, selected work, career films and numbers
  - `work.html`: work in detail. Tesla in four areas (data, mechanical, process, production), the line ramp, lithium foil
  - `about.html`, `publications.html`, `resume.html`, `404.html`
  - `assets/`: styles, script, font, portrait and the résumé PDF
  - `media/`: films, posters and the frames of the cell film, served same-origin from the Worker
  - `_redirects`: `/projects` to `/work`, `/experience` to `/about`
- `wrangler.jsonc`: Workers Static Assets config (worker `haoyou-dev`)

Product and process images are 3D renderings or AI-generated illustrations. None shows an employer's facility, equipment or product, and the data on screens is simulated.
