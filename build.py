#!/usr/bin/env python3
"""Static site builder for Fix My Speaker.

Usage:  python3 build.py            -> builds ./public
Set the live domain once in config.json ("site_url"), then rebuild.
"""
import json, os, re, shutil, sys, html, datetime
from urllib.parse import urljoin

ROOT = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(ROOT, "public")
CFG = json.load(open(os.path.join(ROOT, "config.json")))
SITE = CFG["site_url"].rstrip("/")
NAME = CFG["site_name"]
TODAY = CFG.get("build_date") or datetime.date.today().isoformat()

LOGO = ('<svg viewBox="0 0 40 40" aria-hidden="true"><rect width="40" height="40" rx="11" fill="#22d3ee"/>'
        '<path d="M9 16h5l7-6v20l-7-6H9z" fill="#0a1120"/><path d="M25 14c2.4 1.6 3.6 3.6 3.6 6s-1.2 4.4-3.6 6" '
        'stroke="#0a1120" stroke-width="2.6" fill="none" stroke-linecap="round"/><path d="M31 23.5c0 1.9-1.4 3.2-3 3.2s-3-1.3-3-3.2'
        'c0-1.6 3-5.3 3-5.3s3 3.7 3 5.3z" fill="#fff" stroke="#0a1120" stroke-width="1.4"/></svg>')

NAV = [("/", "Water Eject"), ("/speaker-dust-cleaner/", "Dust Cleaner"), ("/speaker-test/", "Speaker Test"),
       ("/tone-generator/", "Tone Generator"), ("/guides/", "Guides")]


TOOLS = [("/", "Water Eject", '<path d="M12 3s6 6.6 6 11a6 6 0 0 1-12 0c0-4.4 6-11 6-11z"/>'),
         ("/speaker-dust-cleaner/", "Dust Cleaner", '<path d="M4 20l7-7M14 4l6 6-8 8-6-6zM16 13l2 2"/>'),
         ("/speaker-test/", "Speaker Test", '<path d="M3 10v4h4l5 4V6L7 10H3zM16 9a4 4 0 0 1 0 6M19 6a8 8 0 0 1 0 12"/>'),
         ("/tone-generator/", "Tone Generator", '<path d="M2 12h3l3-7 4 14 4-10 2 3h4"/>')]


def tool_thumb(p):
    if not p.get("thumb"):
        return ""
    return (f'<figure class="thumb"><img src="/assets/img/{p["thumb"]}" alt="{esc(p["thumb_alt"])}" '
            f'title="{esc(p.get("thumb_title", p["h1"]))}" width="768" height="401" loading="lazy" decoding="async"></figure>')


INSTALL_ROW = ('<div class="install-row" data-install-row hidden>'
               '<button type="button" class="btn install-btn" data-install>'
               '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7 10l5 5 5-5M5 21h14"/></svg>'
               'Install this app</button>'
               '<p class="install-note">Add Fix My Speaker to your home screen and open it in one tap next time.</p>'
               '<ol class="ios-steps" hidden><li>Tap the <strong>Share</strong> button in Safari.</li><li>Choose <strong>Add to Home Screen</strong>.</li><li>Tap <strong>Add</strong>.</li></ol></div>')

INSTALL_BANNER = ('<div class="install-banner" data-install-banner role="region" aria-label="Install the app" hidden><div class="wrap">'
                  '<span class="ib-icon" aria-hidden="true">' + LOGO + '</span>'
                  '<p><strong>Install Fix My Speaker</strong><span class="ib-sub">Free app for your home screen, one tap to clean your speaker.</span></p>'
                  '<button type="button" class="btn primary" data-install>Install</button>'
                  '<button type="button" class="ib-close" data-install-dismiss aria-label="Not now">×</button>'
                  '</div></div>')


def badges_html(p):
    if not p.get("badges"):
        return ""
    return '<ul class="badges">' + "".join(f"<li>{esc(x)}</li>" for x in p["badges"]) + "</ul>"


def tool_switch(current):
    items = []
    for u, t, icon in TOOLS:
        cur = ' aria-current="page"' if u == current else ""
        items.append(f'<li><a href="{u}"{cur}><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">{icon}</svg><span>{t}</span></a></li>')
    return f'<nav class="tool-switch" aria-label="Speaker tools"><ul>{"".join(items)}</ul></nav>'


def esc(s):
    return html.escape(s, quote=True)


def read_pages():
    pages = []
    cdir = os.path.join(ROOT, "content")
    for fn in sorted(os.listdir(cdir)):
        if not fn.endswith(".html"):
            continue
        raw = open(os.path.join(cdir, fn), encoding="utf-8").read()
        m = re.match(r"\s*<!--META\s*(\{.*?\})\s*META-->\s*(.*)$", raw, re.S)
        if not m:
            sys.exit(f"missing META block in {fn}")
        meta = json.loads(m.group(1))
        body = m.group(2)
        tool = ""
        t = re.search(r"<!--TOOL-->(.*?)<!--/TOOL-->", body, re.S)
        if t:
            tool = t.group(1)
            body = body.replace(t.group(0), "")
        email = CFG.get("contact_email", "").strip()
        contact = (f'Email us at <a href="mailto:{esc(email)}">{esc(email)}</a>. We read every message and usually reply within a few working days.'
                   if email else "Our contact email will be published here shortly.")
        body = body.replace("{{CONTACT}}", contact)
        meta.update(body=body.strip(), tool=tool.strip(), file=fn)
        pages.append(meta)
    return pages


def abs_url(path):
    return SITE + path


def headings(body):
    return [(m.group(1), re.sub(r"<[^>]+>", "", m.group(2)).strip())
            for m in re.finditer(r'<h2 id="([^"]+)"[^>]*>(.*?)</h2>', body, re.S)]


def crumbs_html(p, by_url):
    items = [("/", "Home")]
    if p.get("parent") and p["parent"] != "/":
        items.append((p["parent"], by_url[p["parent"]]["nav_title"]))
    if p["url"] != "/":
        items.append((p["url"], p["nav_title"]))
    lis = []
    for i, (u, t) in enumerate(items):
        if i == len(items) - 1:
            lis.append(f'<li aria-current="page">{esc(t)}</li>')
        else:
            lis.append(f'<li><a href="{u}">{esc(t)}</a></li>')
    return items, f'<nav class="crumbs" aria-label="Breadcrumb"><ol>{"".join(lis)}</ol></nav>'


def faq_html(faq):
    if not faq:
        return ""
    out = ['<section class="faq" aria-labelledby="faq"><h2 id="faq">Frequently asked questions</h2>']
    for q in faq:
        qid = re.sub(r"[^a-z0-9]+", "-", q["q"].lower()).strip("-")[:60]
        out.append(f'<details><summary><h3 id="{qid}">{esc(q["q"])}</h3></summary><div>{q["a"]}</div></details>')
    out.append("</section>")
    return "\n".join(out)


def strip_tags(s):
    return re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", s)).strip()


def jsonld(p, crumbs, thumb_url):
    org = {"@type": "Organization", "@id": SITE + "/#org", "name": NAME, "url": SITE + "/",
           "logo": {"@type": "ImageObject", "url": SITE + "/assets/img/logo-512.png", "width": 512, "height": 512}}
    website = {"@type": "WebSite", "@id": SITE + "/#website", "name": NAME, "url": SITE + "/", "publisher": {"@id": SITE + "/#org"},
               "inLanguage": "en"}
    url = abs_url(p["url"])
    page_type = {"tool": "WebPage", "article": "WebPage", "hub": "CollectionPage", "page": p.get("webpage_type", "WebPage")}[p["type"]]
    webpage = {"@type": page_type, "@id": url + "#webpage", "url": url, "name": p["title"], "description": p["description"],
               "isPartOf": {"@id": SITE + "/#website"}, "inLanguage": "en", "datePublished": p.get("published", TODAY),
               "dateModified": p.get("modified", TODAY)}
    if thumb_url:
        webpage["primaryImageOfPage"] = {"@type": "ImageObject", "url": thumb_url, "width": 768, "height": 401}
    graph = [org, website, webpage]
    if len(crumbs) > 1:
        graph.append({"@type": "BreadcrumbList", "@id": url + "#breadcrumb", "itemListElement": [
            {"@type": "ListItem", "position": i + 1, "name": t, "item": abs_url(u)} for i, (u, t) in enumerate(crumbs)]})
        webpage["breadcrumb"] = {"@id": url + "#breadcrumb"}
    if p["type"] == "tool":
        graph.append({"@type": "WebApplication", "@id": url + "#app", "name": p.get("app_name", p["h1"]), "url": url,
                      "applicationCategory": "UtilitiesApplication", "operatingSystem": "Any (runs in a web browser)",
                      "browserRequirements": "Requires a browser with the Web Audio API", "isAccessibleForFree": True,
                      "offers": {"@type": "Offer", "price": "0", "priceCurrency": "USD"},
                      "description": p["description"], "publisher": {"@id": SITE + "/#org"}})
    if p["type"] == "article":
        art = {"@type": "Article", "@id": url + "#article", "headline": p["h1"], "description": p["description"],
               "mainEntityOfPage": {"@id": url + "#webpage"}, "author": {"@id": SITE + "/#org"}, "publisher": {"@id": SITE + "/#org"},
               "datePublished": p.get("published", TODAY), "dateModified": p.get("modified", TODAY), "inLanguage": "en"}
        if thumb_url:
            art["image"] = {"@type": "ImageObject", "url": thumb_url, "width": 768, "height": 401}
        graph.append(art)
    if p["type"] == "hub" and p.get("list"):
        graph.append({"@type": "ItemList", "itemListElement": [
            {"@type": "ListItem", "position": i + 1, "url": abs_url(u)} for i, u in enumerate(p["list"])]})
    if p.get("faq"):
        graph.append({"@type": "FAQPage", "@id": url + "#faq", "mainEntity": [
            {"@type": "Question", "name": q["q"], "acceptedAnswer": {"@type": "Answer", "text": strip_tags(q["a"])}} for q in p["faq"]]})
    return json.dumps({"@context": "https://schema.org", "@graph": graph}, ensure_ascii=False, separators=(",", ":"))


def related_html(p, by_url):
    rel = p.get("related") or []
    if not rel:
        return ""
    cards = "".join(f'<li><a class="card" href="{u}"><b>{esc(by_url[u]["nav_title"])}</b><span>{esc(by_url[u]["card"])}</span></a></li>'
                    for u in rel)
    return f'<nav class="related" aria-label="Related pages"><p class="related-h">Related</p><ul class="cards">{cards}</ul></nav>'


def render(p, by_url):
    crumbs, crumbs_markup = crumbs_html(p, by_url)
    thumb = p.get("thumb")
    thumb_url = abs_url("/assets/img/" + thumb) if thumb else None
    og_img = thumb_url or abs_url("/assets/img/og-default.png")
    hs = headings(p["body"])
    toc = ""
    if p.get("toc", len(hs) >= 5):
        items = "".join(f'<li><a href="#{i}">{esc(t)}</a></li>' for i, t in hs)
        if p.get("faq"):
            items += '<li><a href="#faq">Frequently asked questions</a></li>'
        toc = f'<nav class="toc" aria-label="Table of contents"><details open><summary>On this page</summary><ol>{items}</ol></details></nav>'
    qa = f'<div class="quick-answer"><strong class="quick-answer__label">Quick Answer</strong><p>{p["quick_answer"]}</p></div>' if p.get("quick_answer") else ""
    intro = f'<p class="lead">{p["intro"]}</p>' if p.get("intro") else ""
    date_line = ""
    if p["type"] == "article":
        d = p.get("modified", TODAY)
        date_line = f'<p class="meta-line">By the {esc(NAME)} team · Updated <time datetime="{d}">{datetime.date.fromisoformat(d).strftime("%B %-d, %Y")}</time></p>'
    if p["type"] == "tool":
        main = (f'<section class="{"hero" if p["url"] == "/" else "tool-band"}"><div class="wrap">{crumbs_markup if p["url"] != "/" else ""}'
                f'<h1>{esc(p["h1"])}</h1><p class="tagline">{p.get("tagline", "")}</p>{badges_html(p)}{re.sub(r"(<form[^>]*>)", lambda m: m.group(1) + tool_switch(p["url"]), p["tool"], count=1)}{INSTALL_ROW}</div></section>'
                f'<div class="content"><article class="narrow">{intro}{qa}{tool_thumb(p)}{toc}{p["body"]}{faq_html(p.get("faq"))}{related_html(p, by_url)}</article></div>')
    else:
        fig = ""
        if thumb:
            fig = (f'<figure class="thumb"><img src="/assets/img/{thumb}" alt="{esc(p["thumb_alt"])}" title="{esc(p["h1"])}" '
                   f'width="768" height="401" fetchpriority="high"></figure>')
        main = (f'<div class="content"><article class="narrow"><header>{crumbs_markup}<h1>{esc(p["h1"])}</h1>{date_line}{intro}</header>'
                f'{qa}{fig}{toc}{p["body"]}{faq_html(p.get("faq"))}{related_html(p, by_url)}</article></div>')
    robots = '<meta name="robots" content="noindex,follow">' if p.get("noindex") else '<meta name="robots" content="index,follow,max-image-preview:large">'
    navl = "".join(f'<li><a href="{u}"{" aria-current=\"page\"" if u == p["url"] else ""}>{t}</a></li>' for u, t in NAV)
    canonical = abs_url(p["url"])
    return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{esc(p["title"])}</title>
<meta name="description" content="{esc(p["description"])}">
{robots}
{"" if p.get("noindex") else f'<link rel="canonical" href="{canonical}">'}
<meta property="og:type" content="{"article" if p["type"] == "article" else "website"}">
<meta property="og:site_name" content="{esc(NAME)}">
<meta property="og:title" content="{esc(p["title"])}">
<meta property="og:description" content="{esc(p["description"])}">
<meta property="og:url" content="{canonical}">
<meta property="og:image" content="{og_img}">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#0a1120">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/favicon.ico" sizes="32x32">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
<link rel="preload" href="/assets/fonts/space-grotesk-bold.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/assets/css/style.css?v={CFG["asset_version"]}">
<script type="application/ld+json">{jsonld(p, crumbs, thumb_url)}</script>
{CFG.get("head_code", "")}
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="site-header"><div class="wrap">
<a class="brand" href="/"><img src="/assets/img/fix-my-speaker-logo.svg" alt="{esc(NAME)}" width="210" height="100"></a>
<button class="nav-toggle" aria-expanded="false" aria-controls="site-nav">Menu</button>
<nav id="site-nav" class="site-nav" aria-label="Main"><ul>{navl}</ul></nav>
</div></header>
{INSTALL_BANNER}
<main id="main">
{main}
</main>
<footer class="site-footer"><div class="wrap">
<div class="cols">
<div><a class="brand" href="/"><img src="/assets/img/fix-my-speaker-logo.svg" alt="{esc(NAME)}" width="210" height="100" loading="lazy"></a><p>Free browser tools that play cleaning tones to help push water and dust out of phone, tablet and laptop speakers. Nothing to install, and no sound or data leaves your device.</p></div>
<div><p class="fh">Tools</p><ul><li><a href="/">Water eject tool</a></li><li><a href="/speaker-dust-cleaner/">Dust cleaner</a></li><li><a href="/speaker-test/">Speaker test</a></li><li><a href="/tone-generator/">Tone generator</a></li></ul></div>
<div><p class="fh">Guides</p><ul><li><a href="/guides/how-to-get-water-out-of-phone-speaker/">Water in speaker</a></li><li><a href="/guides/phone-speaker-muffled/">Muffled speaker</a></li><li><a href="/guides/dropped-phone-in-water/">Phone in water</a></li><li><a href="/guides/">All guides</a></li></ul></div>
<div><p class="fh">Site</p><ul><li><a href="/about/">About</a></li><li><a href="/contact/">Contact</a></li><li><a href="/privacy-policy/">Privacy policy</a></li><li><a href="/terms/">Terms of use</a></li></ul></div>
</div>
<p class="legal">© {TODAY[:4]} {esc(NAME)}. Sound can help with water or dust near the speaker grille; it cannot repair a damaged speaker.</p>
</div></footer>
<script src="/assets/js/app.js?v={CFG["asset_version"]}" defer></script>
</body>
</html>
"""


def main():
    pages = read_pages()
    by_url = {p["url"]: p for p in pages}
    if len(by_url) != len(pages):
        sys.exit("duplicate URLs")
    if os.path.isdir(OUT):
        shutil.rmtree(OUT)
    os.makedirs(OUT)
    shutil.copytree(os.path.join(ROOT, "static"), os.path.join(OUT, "assets"))
    for f in os.listdir(os.path.join(ROOT, "root")):
        shutil.copy(os.path.join(ROOT, "root", f), OUT)
    problems = []
    inbound = {p["url"]: 0 for p in pages}
    for p in pages:
        out = render(p, by_url)
        for h in set(re.findall(r'href="(/[^"#?]*)', out)):
            if h.startswith("/assets/") or h in ("/favicon.svg", "/favicon.ico", "/apple-touch-icon.png", "/site.webmanifest"):
                continue
            if h not in by_url:
                problems.append(f"{p['url']}: broken internal link {h}")
        for h in set(re.findall(r'href="(/[^"#?]*)', render_body_only(p, by_url))):
            if h in inbound and h != p["url"]:
                inbound[h] += 1
        for ext in re.findall(r'href="(https?://[^"]+)"', p["body"] + p.get("tool", "") + json.dumps(p.get("faq", []))):
            problems.append(f"{p['url']}: outbound link not allowed {ext}")
        if len(p["title"]) > 60:
            problems.append(f"{p['url']}: title {len(p['title'])} chars")
        if not 70 <= len(p["description"]) <= 160:
            problems.append(f"{p['url']}: description {len(p['description'])} chars")
        if p.get("thumb") and not os.path.exists(os.path.join(ROOT, "static", "img", p["thumb"])):
            problems.append(f"{p['url']}: missing thumbnail {p['thumb']}")
        d = os.path.join(OUT, p["url"].strip("/"))
        os.makedirs(d, exist_ok=True)
        open(os.path.join(d, "index.html"), "w", encoding="utf-8").write(out)
    for u, n in inbound.items():
        if u != "/" and n == 0 and by_url[u]["type"] != "page":
            problems.append(f"orphan (no in-content links): {u}")
    # 404
    nf = {"url": "/404/", "type": "page", "title": f"Page not found | {NAME}", "description": "The page you asked for does not exist. Use the water eject tool or browse the speaker guides.",
          "h1": "Page not found", "nav_title": "Not found", "noindex": True, "parent": "/",
          "intro": "That page does not exist or has moved.", "body": '<p>Try the <a href="/">water eject tool</a>, the <a href="/speaker-test/">speaker test</a> or the <a href="/guides/">guides</a>.</p>'}
    open(os.path.join(OUT, "404.html"), "w").write(render(nf, by_url))
    # sitemap + robots
    sm = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    for p in sorted(pages, key=lambda x: x["url"]):
        if p.get("noindex"):
            continue
        sm.append(f"<url><loc>{abs_url(p['url'])}</loc><lastmod>{p.get('modified', TODAY)}</lastmod></url>")
    sm.append("</urlset>")
    open(os.path.join(OUT, "sitemap.xml"), "w").write("\n".join(sm) + "\n")
    open(os.path.join(OUT, "robots.txt"), "w").write(f"User-agent: *\nAllow: /\n\nSitemap: {SITE}/sitemap.xml\n")
    if "example.com" in SITE:
        problems.append("WARNING: site_url is still the placeholder — set your domain in config.json before going live")
    print(f"built {len(pages)} pages -> {OUT}")
    for x in problems:
        print(" -", x)
    return 1 if any(not x.startswith("WARNING") for x in problems) else 0


def render_body_only(p, by_url):
    return p.get("tool", "") + p["body"] + json.dumps(p.get("faq", [])) + related_html(p, by_url) + (p.get("intro") or "") + (p.get("quick_answer") or "")


if __name__ == "__main__":
    sys.exit(main())
