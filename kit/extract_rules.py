#!/usr/bin/env python3
"""Split an FRC game manual into searchable rule and section records.

Usage:
    python3 -I extract_rules.py <manual.txt> <out.rules.json>

The input must be produced with exactly this command (no other flags):
    pdftotext -layout <manual.pdf> <manual.txt>

Output: a JSON array, in document order, of
    {"id", "kind": "rule"|"section", "title", "section", "page", "text"}

Deterministic, standard library only. The manual is treated purely as data.
"""
import json
import re
import sys
from collections import defaultdict

MIN_RULES = 100

# A rule starts near the left margin: one capital letter, three digits, then
# the title (optionally marked with "*"). Cross references inside rule bodies
# are indented much further, so they do not match.
RULE_RE = re.compile(r'^ {0,4}([A-Z]\d{3})(?=[\s*])\s*(\*?\s*["\u201c(]?[A-Z0-9].*)$')
# A numbered heading starts in column 0.
HEAD_RE = re.compile(r'^(\d{1,2}(?:\.\d{1,2}){0,4})(\s+)((?:\d+-)?[A-Z].*)$')
FOOTER_RE = re.compile(r'(?:\s|^)(?:V\d+|Version:\s*\S+|TU\d+)\s+\d+ of \d+\s*$')
BARE_PAGE_RE = re.compile(r'^\s*\d+ of \d+\s*$')
DOTS_RE = re.compile(r'\.{5,}')
LIST_MARK_RE = re.compile(r'^(?:[A-Za-z]\.|\d{1,2}\.|[ivx]+\.|[\u2022\u2212\u25aa\u25cf\uf0b7o-]|[A-Z]\d{3}\s*\*?)\s+')


def clean_pages(raw):
    """Yield (page_number, lines) with footers and contents pages removed."""
    for number, page in enumerate(raw.split('\f'), 1):
        if len(DOTS_RE.findall(page)) >= 3:
            continue  # table of contents
        lines = [ln.rstrip() for ln in page.split('\n')]
        lines = [ln for ln in lines if not FOOTER_RE.search(ln) and not BARE_PAGE_RE.match(ln)]
        yield number, lines


def normalize(line):
    """Single spaces in prose, at most two spaces in table-like lines."""
    body = line.strip()
    probe = LIST_MARK_RE.sub('', body)
    if re.search(r'\S {3,}\S', probe):
        return re.sub(r' {2,}', '  ', body)
    return re.sub(r' {2,}', ' ', body)


def join_text(lines):
    out = []
    for line in lines:
        text = normalize(line)
        if not text and (not out or not out[-1]):
            continue
        out.append(text)
    return '\n'.join(out).strip()


def follows(prev, cur):
    """True if heading number cur can plausibly come right after prev."""
    if not prev:
        return cur == (1,)
    if len(cur) == len(prev) + 1 and cur[:-1] == prev and cur[-1] in (0, 1, 2):
        return True
    k = len(cur)
    if k <= len(prev) and cur[:-1] == prev[:k - 1]:
        # sibling of prev or of an ancestor, allowing small gaps in numbering
        return 1 <= cur[-1] - prev[k - 1] <= (1 if k == 1 else 3)
    return False


def chapter_key(num, title):
    return num, re.sub(r'[^a-z0-9]', '', title.lower())


def contents_chapters(raw):
    """Top-level chapter entries listed in the table of contents."""
    found = set()
    for m in re.finditer(r'^(\d{1,2})[ \t]+([A-Z][^\n]*?)[ \t]*\.{5,}', raw.replace('\f', '\n'), re.M):
        found.add(chapter_key(m.group(1), m.group(2)))
    return found


def heading_match(line, prev, chapters):
    m = HEAD_RE.match(line)
    if not m:
        return None
    num, gap, title = m.groups()
    cur = tuple(int(x) for x in num.split('.'))
    title = title.strip()
    if not follows(prev, cur) or len(title) > 90 or title.endswith((',', '.', ';', ':')):
        return None
    if len(cur) == 1:
        # Reject wrapped prose such as "1 ROBOT ...": a chapter title must be in
        # the contents (or, with no contents, be set off by a wide gap).
        if chapters:
            if chapter_key(num, title) not in chapters:
                return None
        elif len(gap) < 2:
            return None
    title = re.sub(r'\s+([\u00ae\u2122])', r'\1', re.sub(r'\s+', ' ', title))
    return cur, num, title


def rule_title(lines):
    """First sentence of the rule (FIRST prints it as the bold short title)."""
    text = ' '.join(ln.strip() for ln in lines[:4] if ln.strip())
    text = re.sub(r'^[A-Z]\d{3}\s*\*?\s*', '', re.sub(r'\s+', ' ', text))
    for m in re.finditer(r'[.?!](?=\s|$|["\u201d])', text):
        head = text[:m.end()]
        if re.search(r'\b(?:e\.g|i\.e|vs|approx|etc|in|ft|lbs|oz|No)\.$', head):
            # units and abbreviations only end a title at the very end
            if not re.match(r'\s+[A-Z]', text[m.end():]) or re.search(r'\b(?:e\.g|i\.e|vs|approx|No)\.$', head):
                continue
        return head.strip()
    first = re.sub(r'^[A-Z]\d{3}\s*\*?\s*', '', re.sub(r'\s+', ' ', lines[0].strip()))
    return first


def extract(raw):
    records = []          # (record, raw_lines) in document order
    seen_rules = set()
    section = None        # current section record entry
    rule = None           # current rule record entry
    prev_num = ()
    chapters = contents_chapters(raw)

    for page, lines in clean_pages(raw):
        for line in lines:
            head = heading_match(line, prev_num, chapters)
            if head:
                prev_num, num, title = head
                section = ({'id': num, 'kind': 'section', 'title': title,
                            'section': num, 'page': page}, [num + ' ' + title])
                records.append(section)
                rule = None
                continue
            if section is None:
                continue  # cover and front matter before chapter 1
            m = RULE_RE.match(line)
            if m and m.group(1) not in seen_rules:
                seen_rules.add(m.group(1))
                rule = ({'id': m.group(1), 'kind': 'rule', 'title': '',
                         'section': section[0]['id'], 'page': page}, [line])
                records.append(rule)
                continue
            # Rule bodies and blue boxes are indented. Text back at column 0
            # is section prose, so the rule has ended.
            if rule is not None and line and not line[0].isspace():
                rule = None
            (rule or section)[1].append(line)

    result = []
    for rec, lines in records:
        if rec['kind'] == 'rule':
            rec['title'] = rule_title(lines)
        result.append({'id': rec['id'], 'kind': rec['kind'], 'title': rec['title'],
                       'section': rec['section'], 'page': rec['page'],
                       'text': join_text(lines)})
    return result


def gap_warnings(rule_ids):
    groups = defaultdict(set)
    for rid in rule_ids:
        groups[(rid[0], rid[1])].add(int(rid[1:]))
    warnings = []
    for (prefix, hundred), nums in sorted(groups.items()):
        first = int(hundred) * 100 + 1
        missing = [n for n in range(first, max(nums) + 1) if n not in nums]
        if missing:
            warnings.append('possible missed rule(s): ' +
                            ', '.join('%s%d' % (prefix, n) for n in missing))
    return warnings


def main(argv):
    if len(argv) != 3:
        sys.stderr.write('usage: extract_rules.py <manual.txt> <out.rules.json>\n')
        return 2
    with open(argv[1], encoding='utf-8', errors='replace') as fh:
        raw = fh.read()
    records = extract(raw)
    rules = [r for r in records if r['kind'] == 'rule']
    if len(rules) < MIN_RULES:
        sys.stderr.write('ERROR: only %d rule records found (need %d). Is the input '
                         '"pdftotext -layout" output of a full game manual?\n'
                         % (len(rules), MIN_RULES))
        return 1
    with open(argv[2], 'w', encoding='utf-8') as fh:
        json.dump(records, fh, ensure_ascii=False, indent=1)
        fh.write('\n')

    counts = defaultdict(int)
    for r in rules:
        counts[r['id'][0]] += 1
    print('rules: %d (%s)' % (len(rules), ', '.join('%s=%d' % kv for kv in sorted(counts.items()))))
    print('sections: %d' % (len(records) - len(rules)))
    print('total characters: %d' % sum(len(r['text']) for r in records))
    for warning in gap_warnings([r['id'] for r in rules]):
        print('WARNING: ' + warning)
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv))
