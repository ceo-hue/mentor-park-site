"""Build the public catalog from the founder's programs-master.csv (UTF-8)."""
import argparse
import csv
import json
import re
from datetime import datetime
from pathlib import Path
from urllib.parse import urlsplit


def district(row):
    name = row["시군구"].split(",")[-1]
    if len(name) > len(row["지역"]) + 1:
        name = name.removeprefix(row["지역"])
    return re.split(r"[(]|(?<=[구시군])청", name)[0].strip()


def period(raw):
    # Only classify explicit ranges. A publication month is not a closing date.
    match = re.fullmatch(
        r"(\d{4})[.-](\d{1,2})[.-](\d{1,2})\s*~\s*"
        r"(?:(\d{4})[.-])?(\d{1,2})[.-](\d{1,2})\.?(?:\s+(\d{1,2}):(\d{2}))?",
        raw,
    )
    if not match:
        return {}
    year, month, day, end_year, end_month, end_day, hour, minute = match.groups()
    try:
        start = datetime(int(year), int(month), int(day))
        end = datetime(int(end_year or year), int(end_month), int(end_day),
                       int(hour or 23), int(minute or 59))
    except ValueError:
        return {}
    if start > end:
        return {}
    return {"start": start.strftime("%Y%m%d%H%M"), "end": end.strftime("%Y%m%d%H%M")}


def program(row):
    link = row["URL"].strip()
    parsed = urlsplit(link)
    if parsed.scheme not in ("http", "https") or not parsed.hostname:
        link = ""
    return {
        "id": int(row["id"]), "name": row["사업명"], "region": row["지역"],
        "district": district(row), "stage": row["단계(5구분)"], "form": row["지원형태"],
        "host": row["소관·주관"], "agency": row["수행기관"], "contact": row["문의"],
        "target": row["지원대상"], "benefit": row["지원내용"], "period": row["신청시기"],
        "url": link, "source": row["출처"], **period(row["신청시기"].strip()),
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("csv", type=Path)
    args = parser.parse_args()
    with args.csv.open(encoding="utf-8-sig", newline="") as source:
        programs = [program(row) for row in csv.DictReader(source)]
    if not programs or len({item["id"] for item in programs}) != len(programs):
        raise ValueError("Expected a nonempty catalog with unique program IDs")
    output = Path(__file__).resolve().parents[1] / "public/support/programs.json"
    output.parent.mkdir(exist_ok=True)
    lines = [json.dumps(item, ensure_ascii=False, separators=(",", ":")) for item in programs]
    output.write_text("[\n" + ",\n".join(lines) + "\n]\n", encoding="utf-8")
    print(f"{len(programs)} programs, {sum('end' in p for p in programs)} dated ranges")
