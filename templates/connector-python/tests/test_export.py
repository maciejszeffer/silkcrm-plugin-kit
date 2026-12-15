"""Wymaga działającego symulatora i zmiennych z .env.example: python3 tests/test_export.py"""
import csv
import json
import sys
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from export_services import cell, export, pages, zloty  # noqa: E402
from silkcrm import SilkClient  # noqa: E402


class ExportTest(unittest.TestCase):
    def test_export_from_simulator(self):
        with tempfile.TemporaryDirectory() as directory:
            out = Path(directory) / "wynik"
            self.assertEqual(export(SilkClient.from_env(), out), 4)
            rows = list(csv.reader((out / "oferta.csv").open(encoding="utf-8-sig"), delimiter=";"))
            self.assertEqual(rows[1], ["Salon Alicja - Centrum", "Manicure hybrydowy", "Paznokcie", "60", "120,00", "120,00"])
            self.assertEqual(len(json.loads((out / "oferta.json").read_text("utf-8"))), 2)
            self.assertEqual(sorted(path.name for path in out.iterdir()), ["oferta.csv", "oferta.json"])

    def test_pages_follow_cursor(self):
        data = {None: {"data": [1], "next_cursor": "b"}, "b": {"data": [2], "next_cursor": None}}
        self.assertEqual(list(pages(lambda cursor: SimpleNamespace(data=data[cursor]))), [1, 2])

    def test_cells(self):
        self.assertEqual(cell("=1+1"), "'=1+1")
        self.assertEqual((zloty(12005), zloty(None)), ("120,05", ""))


if __name__ == "__main__":
    unittest.main()
