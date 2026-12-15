"""Fictional one-year portfolio, Decimal lot accounting and dated return analysis."""
import argparse
import json
from datetime import date
from decimal import Decimal as D
from pathlib import Path

DATES = [date(2025, m, 1) for m in range(1, 13)] + [date(2026, 1, 1)]
# Company, sector, opening shares, split-neutral prices, quarterly distribution per share.
ASSETS = {
    "VRN": ("Vernal Grid", "Power", 700, [100,105,111,104,93,102,116,121,115,128,123,132,141], ".25"),
    "ORA": ("Orison Labs", "Health", 800, [60,62,61,64,58,65,69,72,74,71,76,78,77], ".18"),
    "KST": ("Kestrel Motion", "Robotics", 600, [80,86,91,78,69,77,82,89,85,90,87,95,99], "0"),
    "TID": ("Tidal Freight", "Transport", 500, [70,67,71,68,62,65,61,66,64,68,65,63,61], ".5"),
    "LUM": ("Lumen Vale", "Property", 400, [50,51,52,53,50,50,54,56,53,56,55,57,59], ".6"),
}
BENCH = [100,102,105,101,95,100,106,110,107,112,111,114,118]
SCENARIOS = {
    "base": "Original portfolio", "early": "February contribution",
    "middle": "July contribution", "late": "December contribution",
    "transfer": "Internal transfer", "split": "2-for-1 split",
    "call": "Covered call", "gap": "Missing valuation", "stale": "Stale closing price",
    "duplicate": "Duplicate transaction", "basis": "Missing cost basis", "partial": "Incomplete account"
}


class Book:
    def __init__(self):
        self.lots = {k: [] for k in ASSETS}
        self.cash = {"Core": D(240000), "Reserve": D(10000)}
        self.realized = {k: D(0) for k in ASSETS}
        self.ids = set()

    def post(self, ref, symbol, units, price):
        """Signed units: purchases positive, FIFO disposals negative."""
        if ref in self.ids:
            raise ValueError("Duplicate transaction")
        if not isinstance(units, int) or isinstance(units, bool) or not units or price <= 0:
            raise ValueError("Invalid trade")
        if units < -self.count(symbol):
            raise ValueError("Insufficient units")
        if units * D(price) > self.cash["Core"]:
            raise ValueError("Insufficient cash")
        self.ids.add(ref)
        self.cash["Core"] -= units * D(price)
        lots = self.lots[symbol]
        if units > 0:
            lots.append([units, D(price)])
            return
        while units:
            quantity, cost = lots[0]
            taken = min(quantity, -units)
            self.realized[symbol] += taken * (price - cost)
            lots[0][0] -= taken
            units += taken
            if not lots[0][0]:
                lots.pop(0)

    def count(self, symbol):
        return sum(q for q, _ in self.lots[symbol])

    def split(self, symbol):
        self.lots[symbol] = [[q * 2, p / 2] for q, p in self.lots[symbol]]

    def transfer(self, amount):
        if not 0 < amount <= self.cash["Core"]:
            raise ValueError("Invalid transfer")
        self.cash["Core"] -= amount
        self.cash["Reserve"] += amount


def returns(values, flows):
    """End-of-period flows. One year, positive balances and contributions only."""
    if len(values) != len(DATES) or len(flows) != len(values) or any(
            v is None or v <= 0 for v in values) or any(f is None or f < 0 for f in flows):
        return None
    growth = [D(1)]
    for i in range(1, len(values)):
        growth.append(growth[-1] * (values[i] - flows[i]) / values[i-1])
    # Solve terminal value = future value of original capital and dated deposits.
    def residual(rate):
        return sum(float(f) * (1 + rate) ** ((DATES[-1] - d).days / 365)
                   for d, f in zip(DATES, [values[0]] + flows[1:])) - float(values[-1])
    lo, hi = -1., 1.
    while residual(hi) < 0:
        hi *= 2
    for _ in range(85):
        mid = (lo + hi) / 2
        if residual(mid) > 0:
            hi = mid
        else:
            lo = mid
    draw = [float(100 * (v / max(growth[:i+1]) - 1)) for i, v in enumerate(growth)]
    curve = [float(100*(v-1)) for v in growth]
    return dict(twr=curve[-1], mwr=100*mid, draw=draw, curve=curve, worst=min(draw))


def run(case="base"):
    book = Book()
    rows, events, values, flows, income = [], [], [], [], []
    issues = []
    paid = dict.fromkeys(ASSETS, D(0))
    for sym, (_, _, units, prices, _) in ASSETS.items():
        book.post(sym, sym, units, prices[0])
    events.append([0, "Opening book", "Five positions plus cash across two accounts."])
    premium = liability = 0
    for i, day in enumerate(DATES):
        flow = 0
        if i == 1:
            book.post("add", "KST", 100, 86)
            events.append([i, "Purchase", "100 KST at $86. Second FIFO lot."])
            if case == "duplicate":
                try:
                    book.post("add", "KST", 100, 86)
                except ValueError as exc:
                    issues.append(str(exc) + " rejected before posting. Results use the original trade once.")
        if i == 3 and case == "transfer":
            book.transfer(5000)
            events.append([i, "Matched transfer", "Core −$5,000 · Reserve +$5,000. Net external flow $0."])
        if i == 5 and case == "split":
            book.split("VRN")
            events.append([i, "Stock split", "700 VRN became 1,400. Unit basis fell from $100 to $50."])
        if i == 7:
            book.post("sale", "KST", -620, 89)
            events.append([i, "FIFO disposal", "620 KST at $89: 600 at $80 and 20 at $86. Realized gain $5,460."])
        if i == 8 and case == "call":
            premium = 400
            book.cash["Core"] += premium
            events.append([i, "Sell one covered call", "100 VRN shares cover a $150 strike. Cash +$400, opening liability −$400."])
        if premium:
            liability = [400, 530, 320, 210, 150][i-8]
        distribution = D(0)
        if i and i % 3 == 0:
            for symbol, (_, _, _, _, dividend) in ASSETS.items():
                amount = book.count(symbol) * D(dividend) / (2 if symbol == "VRN" and case == "split" and i >= 5 else 1)
                paid[symbol] += amount
                distribution += amount
            book.cash["Core"] += distribution
            events.append([i, "Cash dividends", f"Quarterly distributions: ${distribution:,.2f}."])
        if i == {"early": 1, "middle": 6, "late": 11}.get(case):
            flow = 50000
            book.cash["Reserve"] += flow
            events.append([i, "Contribution", "$50,000 deposited at period end and held in cash."])
        income.append(float(distribution))
        flows.append(flow)
        total = sum(book.cash.values()) - liability
        for sym, (name, sector, _, prices, _) in ASSETS.items():
            mark = D(prices[i]) / (2 if sym == "VRN" and case == "split" and i >= 5 else 1)
            if case == "stale" and i == 12 and sym == "ORA":
                mark = None
            quantity = book.count(sym)
            value = mark * quantity if mark is not None else None
            if value is not None:
                total += value
            if i == 12:
                lots = book.lots[sym]
                basis = None if case == "basis" and sym == "TID" else sum(q*p for q,p in lots)
                unreal = value - basis if value is not None and basis is not None else None
                realized = book.realized[sym]
                rows.append(dict(symbol=sym, name=name, sector=sector, units=quantity,
                                 price=mark, value=value, basis=basis, realized=realized,
                                 unreal=unreal, income=paid[sym],
                                 lots=lots if basis is not None else None,
                                 pnl=None if unreal is None else realized+unreal+paid[sym]))
        if (case=="gap" and i==5) or (case=="partial" and i==9) or (case=="stale" and i==12):
            total = None
            issues.append({"gap":"June opening valuation missing. Restore the snapshot to link returns.",
                           "partial":"October Reserve statement missing. Reconcile both accounts before linking.",
                           "stale":"ORA has no current closing mark. Refresh the quote before valuing the book."}[case])
        values.append(total)
    if case == "basis":
        issues.append("TID opening basis missing. Its gain and lot attribution are withheld; observed account values still support returns.")
    profit = None if values[-1] is None else values[-1]-values[0]-sum(flows)
    return dict(name=SCENARIOS[case], values=values, flows=flows, profit=profit,
                returns=returns(values, flows), holdings=rows, events=events, issues=issues,
                cash=book.cash, income=income, premium=premium, liability=liability)


def bundle():
    payload = dict(dates=[d.isoformat() for d in DATES], bench=[x-100 for x in BENCH],
                   cases={key:run(key) for key in SCENARIOS})
    return "const BOOKS = " + json.dumps(payload, default=float, separators=(",", ":")) + ";\n"


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("case", choices=SCENARIOS, nargs="?", default="base")
    parser.add_argument("--build", action="store_true")
    args = parser.parse_args()
    if args.build:
        Path(__file__).with_name("books.js").write_text(bundle(), encoding="utf-8")
    else:
        print(json.dumps(run(args.case), default=float, indent=2))
