import unittest
from pathlib import Path
from decimal import Decimal as D

from engine import Book, DATES, SCENARIOS, bundle, returns, run


class Accounting(unittest.TestCase):
    def test_opening_and_close(self):
        s = run()
        self.assertEqual(s["values"][0], 250000)
        # Reconstruct the endpoint independently from quantities and cash movements.
        equities = 700*141 + 800*77 + 80*99 + 500*61 + 400*59
        cash = 29000 - 100*86 + 620*89 + 4*809
        self.assertEqual(s["values"][-1], equities + cash)
        self.assertEqual(s["profit"], 51136)

    def test_fifo(self):
        book = Book()
        book.post("a","KST",10,20)
        book.post("b","KST",10,30)
        book.post("c","KST",-12,25)
        self.assertEqual(book.realized["KST"], 40)
        self.assertEqual(book.lots["KST"], [[8,30]])

    def test_duplicate(self):
        self.assertEqual(run("duplicate")["values"], run()["values"])
        self.assertEqual(len(run("duplicate")["issues"]), 1)

    def test_rejections_preserve_cash(self):
        book = Book()
        for units in (-1, 0, 100000, True):
            with self.assertRaises(ValueError):
                book.post("a","VRN",units,50)
        with self.assertRaises(ValueError):
            book.transfer(240001)
        self.assertEqual(book.cash["Core"], 240000)
        self.assertFalse(book.ids)

    def test_transfer(self):
        s = run("transfer")
        self.assertEqual(s["values"], run()["values"])
        self.assertEqual(s["cash"]["Reserve"], 15000)
        self.assertEqual(sum(s["flows"]), 0)

    def test_split(self):
        s = run("split")
        self.assertEqual(s["values"], run()["values"])
        self.assertEqual(s["income"], run()["income"])
        self.assertEqual(s["holdings"][0]["lots"], [[1400,50]])

    def test_short_call(self):
        s = run("call")
        self.assertEqual(s["values"][8], run()["values"][8])
        self.assertEqual(s["values"][9], run()["values"][9] - 130)
        self.assertEqual(s["profit"], 51136 + 400 - 150)
        self.assertEqual(sum(s["income"]), 3236)

    def test_profit_bridge(self):
        for case in SCENARIOS:
            with self.subTest(case=case):
                s = run(case)
                if case not in ("stale","basis"):
                    self.assertEqual(sum(h["pnl"] for h in s["holdings"]) +
                                     s["premium"] - s["liability"], s["profit"])

    def test_unpriced(self):
        s = run("stale")
        self.assertIsNone(s["profit"])
        self.assertIsNone(s["values"][-1])
        self.assertIsNone(s["holdings"][1]["pnl"])

    def test_basis(self):
        s = run("basis")
        self.assertEqual(s["returns"], run()["returns"])
        self.assertIsNone(s["holdings"][3]["pnl"])
        self.assertIsNone(s["holdings"][3]["lots"])


class Performance(unittest.TestCase):
    def test_endpoint(self):
        for method in ("twr","mwr"):
            self.assertAlmostEqual(run()["returns"][method], 20.4544)

    def test_no_gain_on_deposit(self):
        r = returns([D(100)]*6 + [D(150)]*7, [0]*6 + [50] + [0]*6)
        self.assertEqual(r["twr"], 0)
        self.assertAlmostEqual(r["mwr"], 0)

    def test_dated_contributions(self):
        for key in ("early","middle","late"):
            s = run(key)
            self.assertEqual(s["profit"], 51136)
            i = s["flows"].index(50000)
            annual = 1 + s["returns"]["mwr"]/100
            days = (DATES[-1]-DATES[i]).days
            self.assertAlmostEqual(250000*annual + 50000*annual**(days/365), 351136)
            before = float(s["values"][i]) - 50000
            self.assertAlmostEqual((before/250000 * 351136/(before+50000)-1)*100, s["returns"]["twr"])

    def test_incomplete(self):
        for case in ("gap","partial","stale"):
            self.assertIsNone(run(case)["returns"])
        self.assertEqual(run("gap")["profit"], 51136)

    def test_drawdown(self):
        result = returns([100,120,90]+[120]*10,[0]*13)
        self.assertAlmostEqual(result["worst"],-25)
        self.assertEqual(result["draw"][-1],0)

    def test_browser_parity(self):
        self.assertEqual(Path(__file__).with_name("books.js").read_text(),bundle())
