"""Eksport oferty salonu do JSON i CSV. Wyłącznie odczyt."""
from __future__ import annotations

import argparse
import csv
import json
import os
import sys
from pathlib import Path
from typing import Callable, Iterator

from silkcrm import SilkApiError, SilkClient, SilkClientError

COLUMNS = ["salon", "usługa", "kategoria", "minuty", "cena_od_zł", "cena_do_zł"]


def pages(fetch: Callable, *args: str) -> Iterator[dict]:
    """Przechodzi po stronach listy aż do next_cursor = null."""
    cursor = None
    while True:
        data = fetch(*args, cursor=cursor).data
        yield from data["data"]
        cursor = data["next_cursor"]
        if cursor is None:
            return


def zloty(cents: "int | None") -> str:
    return "" if cents is None else f"{cents // 100},{cents % 100:02d}"


def cell(value: object) -> str:
    """Apostrof przed znakiem formuły: nazwa usługi nie może uruchomić się w arkuszu."""
    text = "" if value is None else str(value)
    return "'" + text if text.lstrip()[:1] in ("=", "+", "-", "@") else text


def collect(silk: SilkClient) -> list:
    return [{**location, "services": list(pages(silk.list_services, location["id"]))}
            for location in pages(silk.list_locations)]


def write(path: Path, content: str) -> None:
    """Przez plik tymczasowy: przerwany eksport nie zostawia uciętego pliku."""
    temporary = path.with_suffix(path.suffix + ".tmp")
    temporary.write_text(content, encoding="utf-8")
    os.replace(temporary, path)


def export(silk: SilkClient, out: Path) -> int:
    locations = collect(silk)
    out.mkdir(parents=True, exist_ok=True)
    write(out / "oferta.json", json.dumps(locations, ensure_ascii=False, indent=2))
    temporary = out / "oferta.csv.tmp"
    count = 0
    with temporary.open("w", encoding="utf-8-sig", newline="") as file:
        writer = csv.writer(file, delimiter=";")
        writer.writerow(COLUMNS)
        for location in locations:
            for service in location["services"]:
                low = service["price_cents"] if service["price_mode"] == "fixed" else service["price_min_cents"]
                high = service["price_cents"] if service["price_mode"] == "fixed" else service["price_max_cents"]
                writer.writerow([cell(location["name"]), cell(service["name"]), cell(service["category"]),
                                 service["duration_minutes"], zloty(low), zloty(high)])
                count += 1
    os.replace(temporary, out / "oferta.csv")
    return count


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, default=Path("export"))
    args = parser.parse_args()
    try:
        count = export(SilkClient.from_env(), args.out)
    except (SilkApiError, SilkClientError) as error:
        print(f"Eksport nieudany: {error}", file=sys.stderr)
        return 1
    print(f"Zapisano usług: {count}.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
