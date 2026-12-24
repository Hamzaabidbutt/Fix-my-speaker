# Fix My Speaker

A fast static website with free browser tools that play cleaning tones to push water and dust out of phone speakers, plus 10 troubleshooting guides.

- **Tools:** water eject (home page), speaker dust cleaner, left/right speaker test, tone generator. All sound is generated in the browser with the Web Audio API; nothing is uploaded.
- **Pages:** 19 indexable pages + 404, each with title, meta description, canonical, Open Graph tags and JSON-LD (WebSite, Organization, WebPage/Article/CollectionPage, WebApplication on tools, BreadcrumbList, FAQPage where a visible FAQ exists).
- **Indexing files:** `sitemap.xml`, `robots.txt`, favicons, web manifest.

## Set your domain (required before going live)

1. Open `config.json` and set `"site_url"` to your real domain, for example `"https://www.yourdomain.com"` (no trailing slash).
2. Optional: set `"contact_email"` to show an email address on the Contact page.
3. Optional: paste analytics or ad code into `"head_code"` (it is added to every page's `<head>`).
4. Rebuild:

```bash
python3 build.py
```

The finished site is in `public/`. Upload the **contents** of `public/` to the root of any static host (Hostinger, Cloudflare Pages, Netlify, GitHub Pages, Nginx/Apache). Then submit `https://yourdomain/sitemap.xml` in Google Search Console.

**Cloudflare Workers:** `wrangler.jsonc` serves `public/` as static assets with no build step. Leave the build command empty and keep the deploy command `npx wrangler deploy`.

Until `site_url` is changed, canonical, sitemap and schema URLs point to `https://example.com`, and the build prints a warning.

## Project layout

```
build.py        static site builder (no dependencies beyond Python 3.9+)
config.json     domain, site name, contact email, extra head code
content/        one HTML file per page; JSON meta block at the top
static/         CSS, JS (tools), fonts, images  -> served from /assets/
root/           favicon, apple-touch-icon, web manifest -> site root
public/         built site (committed so it can be uploaded as is)
```

## Editing content

Each file in `content/` starts with a `<!--META {...} META-->` block (URL, title, description, H1, intro, Quick Answer, FAQ, related pages). The FAQ in the meta block is shown on the page and also written to the FAQPage schema, so they always match. Run `python3 build.py` after any change; it reports broken internal links, outbound links, orphan pages and title/description lengths.

Heading font: Space Grotesk (SIL Open Font License, see `static/fonts/OFL-SpaceGrotesk.txt`).

## GitHub Pages preview

`docs/` holds a preview copy for GitHub Pages at `https://hamzaabidbutt.github.io/Fix-my-speaker/`. It is built for that sub-path and every page is `noindex`, so Google will not index it in place of your real domain. To refresh it after changes:

```bash
python3 build.py
python3 make_preview.py public docs /Fix-my-speaker/
```

In the repo's Settings › Pages, set Source to "Deploy from a branch", Branch `main`, folder `/docs`.
