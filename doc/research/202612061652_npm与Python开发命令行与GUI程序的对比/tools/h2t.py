"""h2t.py <html-file> : HTML -> text so documentation pages can be grepped offline.

Uses only the standard library. Newlines at block tags, "|" between table cells,
script/style/svg dropped, entities decoded.
"""
import re
import sys
from html.parser import HTMLParser

BLOCK = {"p", "div", "li", "h1", "h2", "h3", "h4", "h5", "h6", "tr", "pre", "dt", "dd", "section",
         "blockquote", "br", "table", "ul", "ol", "nav", "footer", "header", "main", "article",
         "summary", "details", "figure", "figcaption", "aside"}
SKIP = {"script", "style", "noscript", "svg"}


class Text(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.out, self.skip = [], 0

    def handle_starttag(self, tag, attrs):
        if tag in SKIP:
            self.skip += 1
        if tag in BLOCK:
            self.out.append("\n")
        if tag in ("td", "th"):
            self.out.append(" | ")

    def handle_endtag(self, tag):
        if tag in SKIP:
            self.skip = max(0, self.skip - 1)
        if tag in BLOCK:
            self.out.append("\n")

    def handle_data(self, data):
        if not self.skip:
            self.out.append(data)


def main():
    parser = Text()
    with open(sys.argv[1], encoding="utf-8", errors="replace") as fh:
        parser.feed(fh.read())
    text = "".join(parser.out)
    text = re.sub(r"[ \t\r\f\v]+", " ", text)
    text = re.sub(r" ?\n ?", "\n", text)
    sys.stdout.reconfigure(encoding="utf-8")
    print("\n".join(line.strip() for line in text.split("\n") if line.strip()))


if __name__ == "__main__":
    main()
