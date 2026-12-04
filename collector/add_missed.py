"""Save an item a teammate reported as missing from a monitor.

Run by the "Add reported item" workflow when someone submits the "Report a
missing article, video or thread" issue form. Reads the form from the
ISSUE_BODY environment variable, validates it, and adds or updates the item in
docs/data/missed.json, which the Google News, YouTube and Reddit dashboards
read. Writes the reply to post on the issue to reply.md. Standard library only.

Stored per item: monitor, link, title, brands, dates, language, publisher or
channel or subreddit, the note, and the issue number. No reporter names.
"""
import json
import os
import re
import sys
from datetime import datetime, timezone
from pathlib import Path

from collect_news import geography, geography_rules

ROOT = Path(__file__).resolve().parent.parent
CONFIG = ROOT / "collector" / "brands.json"
OUTPUT = ROOT / "docs" / "data" / "missed.json"
REPLY = ROOT / "reply.md"
MONITORS = {"Google News": "news", "YouTube": "youtube", "Reddit": "reddit"}
LANGUAGES = {"English": "en", "French": "fr"}
REDDIT_THREAD = re.compile(r"reddit\.com/r/([^/]+)/comments/([a-z0-9]+)", re.IGNORECASE)
YOUTUBE_VIDEO = re.compile(r"(?:youtube\.com/(?:watch\?(?:.*&)?v=|shorts/|live/)|youtu\.be/)([A-Za-z0-9_-]{11})")


def form_fields(body):
    """Issue forms render as '### Label' headings followed by the answer."""
    fields = {}
    for block in re.split(r"^###\s+", body or "", flags=re.MULTILINE)[1:]:
        label, _, value = block.partition("\n")
        value = value.strip()
        fields[label.strip()] = "" if value == "_No response_" else value
    return fields


def parse(fields, issue_created):
    """Turn the form answers into a stored item, or raise ValueError with a message for the reporter."""
    monitor = MONITORS.get(fields.get("Monitor", ""))
    if not monitor:
        raise ValueError("Pick a monitor: Google News, YouTube or Reddit.")
    url = fields.get("Link", "").strip()
    if not re.match(r"https?://\S+$", url):
        raise ValueError("The link must be a full web address starting with https://.")
    title = " ".join(fields.get("Title", "").split())
    if not title:
        raise ValueError("Add the title of the article, video or thread.")

    brands = re.findall(r"^- \[[xX]\] (.+)$", fields.get("Brands", ""), flags=re.MULTILINE)
    known = [b["name"] for b in json.loads(CONFIG.read_text(encoding="utf-8"))["brands"]]
    brands = [b.strip() for b in brands if b.strip() in known]
    if not brands:
        raise ValueError("Tick at least one brand.")

    source, key = fields.get("Publisher, channel or subreddit", "").strip(), ""
    if monitor == "reddit":
        thread = REDDIT_THREAD.search(url)
        if not thread:
            raise ValueError("For Reddit, the link must point to a thread (it contains /comments/).")
        source, key = f"r/{thread.group(1)}", thread.group(2).lower()
    elif monitor == "youtube":
        video = YOUTUBE_VIDEO.search(url)
        if not video:
            raise ValueError("For YouTube, the link must point to a video (youtube.com/watch?v=... or youtu.be/...).")
        key = video.group(1)

    published = fields.get("Published date", "").strip()
    if published:
        try:
            published = datetime.strptime(published, "%Y-%m-%d").strftime("%Y-%m-%dT00:00:00Z")
        except ValueError:
            raise ValueError("Write the published date as YYYY-MM-DD, or leave it empty.") from None

    countries, regions = geography(title, geography_rules())
    return {
        "monitor": monitor,
        "url": url,
        "key": key,
        "title": title,
        "brands": brands,
        "published": published or None,
        "reported_at": issue_created,
        "lang": LANGUAGES.get(fields.get("Language", ""), "en"),
        "source": source,
        "note": fields.get("Note", "").strip(),
        "countries": countries,
        "regions": regions,
    }


def main():
    issue = int(os.environ["ISSUE_NUMBER"])
    created = os.environ.get("ISSUE_CREATED") or datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    try:
        item = parse(form_fields(os.environ.get("ISSUE_BODY", "")), created)
    except ValueError as problem:
        REPLY.write_text(f"Sorry, this report couldn't be added: {problem}\n\nEdit this issue to fix it and it will be processed again.\n", encoding="utf-8")
        sys.exit(str(problem))

    data = json.loads(OUTPUT.read_text(encoding="utf-8")) if OUTPUT.exists() else {"items": []}
    items = [i for i in data["items"] if i.get("issue") != issue]  # an edited issue replaces its earlier version
    duplicate = next((i for i in items if i["monitor"] == item["monitor"] and (i["url"] == item["url"] or (item["key"] and i["key"] == item["key"]))), None)
    if duplicate:
        REPLY.write_text(f"Thanks! This was already reported in #{duplicate['issue']}, so nothing new was added.\n", encoding="utf-8")
        return

    items.append({"id": f"m{issue}", "issue": issue, **item})
    items.sort(key=lambda i: i["reported_at"], reverse=True)
    data["items"] = items
    data["updated"] = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")

    page = {"news": "news.html", "youtube": "youtube.html", "reddit": "reddit.html"}[item["monitor"]]
    REPLY.write_text(
        f"Thanks! **{item['title']}** was added for {', '.join(item['brands'])}.\n\n"
        f"It will show on the [monitor](https://sbs-dm.github.io/sbs-watch/{page}) within a couple of minutes, tagged *Reported by team*. "
        "If the crawler also found it, it's counted once and tagged *crawler found it too*.\n", encoding="utf-8")
    print(f"Added #{issue}: {item['monitor']} / {item['title']}")


if __name__ == "__main__":
    main()
