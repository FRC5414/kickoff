#!/usr/bin/env python3
"""Build site/sketcher.html, sketcher.js, sketcher.css and model.js from the sources in this folder.

Run: python3 -I sketcher-src/build.py
Every link is relative and every page sits at the top of site/, so the site works at a domain root
(Vercel) and under a folder (GitHub Pages serves it at /kickoff/).
"""
import os

d = os.path.dirname(os.path.abspath(__file__))
out = os.path.join(os.path.dirname(d), "site")


def read(name):
    with open(os.path.join(d, name), encoding="utf-8") as f:
        return f.read()


def strip(source):
    """Drop the module.exports lines that only the node tests use."""
    return "\n".join(l for l in source.split("\n") if not l.startswith("if (typeof module"))


# Scripts and styles are separate files so the security policy needs no inline code.
files = {
    "sketcher.html": read("shell.html") + '<script src="sketcher.js"></script>\n</body></html>\n',
    "sketcher.js": "".join(strip(read(n + ".js")) + "\n" for n in ("model", "fields", "handoff", "app")),
    "sketcher.css": read("style.css"),
    # The tested math on its own, for the Hub's "Shots and reach" tab.
    "model.js": strip(read("model.js")),
}
os.makedirs(out, exist_ok=True)
for name, text in files.items():
    assert "\u2014" not in text and "\u2013" not in text, name + " has a long dash"
    with open(os.path.join(out, name), "w", encoding="utf-8") as f:
        f.write(text)
    print(name, len(text))
