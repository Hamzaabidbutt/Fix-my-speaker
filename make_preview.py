"""Make a noindex GitHub Pages preview of public/ under a base path (e.g. /fix-my-speaker/)."""
import os, re, shutil, sys
src, dst, base = sys.argv[1], sys.argv[2], sys.argv[3].rstrip("/") + "/"
if os.path.isdir(dst): shutil.rmtree(dst)
shutil.copytree(src, dst)
for f in ("robots.txt", "sitemap.xml"):
    p = os.path.join(dst, f)
    if os.path.exists(p): os.remove(p)
open(os.path.join(dst, ".nojekyll"), "w").close()
for root, _, files in os.walk(dst):
    for fn in files:
        p = os.path.join(root, fn)
        if fn.endswith(".html"):
            s = open(p, encoding="utf-8").read()
            s = re.sub(r'((?:href|src)=")/(?!/)', r'\1' + base, s)
            s = re.sub(r'<link rel="canonical"[^>]*>\n?', "", s)
            s = s.replace('<meta name="robots" content="index,follow,max-image-preview:large">', '<meta name="robots" content="noindex,nofollow">')
            if 'name="robots"' not in s: s = s.replace("<head>", '<head>\n<meta name="robots" content="noindex,nofollow">', 1)
            open(p, "w", encoding="utf-8").write(s)
        elif fn.endswith(".css"):
            s = open(p).read(); s = re.sub(r"url\(/(?!/)", "url(" + base, s); open(p, "w").write(s)
        elif fn.endswith(".webmanifest"):
            s = open(p).read(); s = re.sub(r'"/', '"' + base, s); open(p, "w").write(s)
print("preview ready", dst)
