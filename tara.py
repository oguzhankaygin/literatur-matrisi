#!/usr/bin/env python3
"""OpenAlex ve Crossref'ten siteye aktarılabilir kaynaklar toplar."""

import argparse
import html
import json
import os
import re
import sys
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import urlopen

MAX_RESPONSE = 4_000_000
DOI = re.compile(r"10\.\d{4,9}/[!-~]+", re.ASCII)
YEAR = re.compile(r"[1-9][0-9]{3}")
BLOCK_TAG = re.compile(r"</?(?:jats:)?(?:p|title|sec|br|abstract)(?=[\s/>])", re.I)


def text(value, limit):
    return value.strip()[:limit] if isinstance(value, str) else ""


def obj(value):
    return value if isinstance(value, dict) else {}


def items(value):
    return value if isinstance(value, list) else []


def first(value):
    return value[0] if isinstance(value, list) and value else None


def rebuild_abstract(index):
    words = [""] * 2000
    for word, positions in obj(index).items():
        for position in items(positions):
            if type(position) is int and 0 <= position < len(words) and not words[position]:
                words[position] = word[:200]
    return " ".join(filter(None, words))


def strip_jats(value):
    if not isinstance(value, str):
        return ""
    value = value[:100_000]
    parts = []
    start, tag, quote = 0, None, ""
    for index, char in enumerate(value):
        if tag is None:
            if char == "<" and re.fullmatch(r"[A-Za-z/!?]", value[index + 1:index + 2]):
                tag = index
        elif quote:
            if char == quote:
                quote = ""
        elif char in ('"', "'"):
            quote = char
        elif char == ">":
            parts.append(value[start:tag])
            if BLOCK_TAG.match(value, tag):
                parts.append(" ")
            start, tag = index + 1, None
    parts.append(value[start:])
    return " ".join(html.unescape("".join(parts)).split())


def source(title, authors, year, doi, abstract, journal, language, cited=None):
    title, abstract = text(title, 500), text(abstract, 24_000)
    if not title or not abstract:
        return None
    doi = re.sub(r"^https?://(?:dx\.)?doi\.org/", "", text(doi, 2048), flags=re.I)
    return {
        "title": title,
        "authors": [name for raw in authors[:100] if (name := text(raw, 200))],
        "year": int(year) if isinstance(year, (str, int)) and YEAR.fullmatch(str(year)) else None,
        "doi": doi if DOI.fullmatch(doi) else "",
        "abstract": abstract,
        "journal": text(journal, 300),
        "language": text(language, 12),
        "cited": cited if type(cited) is int and 0 <= cited <= (1 << 53) - 1 else None,
        "example": False,
    }


def openalex_sources(data, count):
    results = obj(data).get("results")
    if not isinstance(results, list):
        raise ValueError("OpenAlex yanıtı okunamadı.")
    output = []
    for raw in results[:count]:
        item = obj(raw)
        authors = [obj(obj(entry).get("author")).get("display_name")
                   for entry in items(item.get("authorships"))[:100]]
        journal = obj(obj(item.get("primary_location")).get("source")).get("display_name")
        record = source(item.get("title"), authors, item.get("publication_year"), item.get("doi"),
                        rebuild_abstract(item.get("abstract_inverted_index")), journal, item.get("language"),
                        item.get("cited_by_count"))
        if record:
            output.append(record)
    return output


def crossref_sources(data, count, language):
    results = obj(obj(data).get("message")).get("items")
    if not isinstance(results, list):
        raise ValueError("Crossref yanıtı okunamadı.")
    output = []
    for raw in results[:count]:
        item = obj(raw)
        authors = []
        for entry in items(item.get("author"))[:100]:
            author = obj(entry)
            name = " ".join(text(author.get(field), 200) for field in ("given", "family")).strip()
            authors.append(name or author.get("name"))
        year = first(first(obj(item.get("issued")).get("date-parts")))
        record = source(first(item.get("title")), authors, year, item.get("DOI"), strip_jats(item.get("abstract")),
                        first(item.get("container-title")), item.get("language"))
        if record and (not language or record["language"].lower().split("-")[0] == language):
            output.append(record)
    return output


def fetch_json(base, params):
    with urlopen(base + "?" + urlencode(params), timeout=15) as response:
        content = response.read(MAX_RESPONSE + 1)
    if len(content) > MAX_RESPONSE:
        raise ValueError("Yanıt boyut sınırını aştı.")
    return json.loads(content)


def search(query, count, years, language, api_key="", fetch=fetch_json):
    filters = ["has_abstract:true"]
    if years:
        filters.append(f"publication_year:{years[0]}-{years[1]}")
    if language:
        filters.append(f"language:{language}")
    params = {"search": query, "per-page": count, "filter": ",".join(filters),
              "select": "id,doi,title,publication_year,authorships,abstract_inverted_index,primary_location,language,cited_by_count"}
    if api_key:
        params["api_key"] = api_key
    try:
        data = fetch("https://api.openalex.org/works", params)
    except HTTPError as error:
        if error.code != 429 and not 500 <= error.code <= 599:
            raise
    except (OSError, TimeoutError):
        # URLError and network timeouts use the alternative provider.
        pass
    else:
        return {"sources": openalex_sources(data, count)}

    filters = ["has-abstract:true"]
    if years:
        filters.extend((f"from-pub-date:{years[0]}", f"until-pub-date:{years[1]}"))
    params = {"query": query, "rows": count, "filter": ",".join(filters),
              "select": "DOI,title,author,issued,abstract,container-title,language"}
    data = fetch("https://api.crossref.org/works", params)
    return {"sources": crossref_sources(data, count, language)}


def year_range(value):
    years = value.split("-")
    if len(years) != 2 or not all(YEAR.fullmatch(year) for year in years) or years[0] > years[1]:
        raise argparse.ArgumentTypeError("Yıl aralığı YYYY-YYYY biçiminde ve artan sırada olmalı.")
    return years


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("query", metavar="anahtar kelimeler")
    parser.add_argument("--adet", type=int, choices=(10, 20, 40), default=20)
    parser.add_argument("--yil", type=year_range)
    parser.add_argument("--dil", choices=("tr", "en"), default="")
    args = parser.parse_args()
    query = args.query.strip()
    if not query or len(query) > 300:
        parser.error("Arama metni 1–300 karakter olmalı.")
    try:
        result = search(query, args.adet, args.yil, args.dil, os.environ.get("OPENALEX_API_KEY", "").strip())
    except HTTPError as error:
        parser.exit(1, f"Arama servisi HTTP {error.code} yanıtı verdi.\n")
    except (URLError, OSError, ValueError):
        parser.exit(1, "Arama tamamlanamadı veya servis yanıtı okunamadı.\n")
    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
