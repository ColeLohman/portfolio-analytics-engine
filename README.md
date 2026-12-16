# Portfolio Analytics Engine

[![Offline checks](https://github.com/ColeLohman/portfolio-analytics-engine/actions/workflows/tests.yml/badge.svg?branch=main)](https://github.com/ColeLohman/portfolio-analytics-engine/actions/workflows/tests.yml)

[Project map](https://github.com/ColeLohman) · [Engineering Notes](https://colelohman.github.io/loh-down-command-center/case-studies/) · [Release history](CHANGELOG.md)

If I put $50,000 into my account and the balance goes up $50,000, I haven’t made a dime. That’s an easy distinction until you start moving money between accounts, collecting option premiums and sorting through incomplete statements.

I built this walkthrough to show how I separate new capital from investment results, and when I would rather see a blank than a number I can’t defend.

## Try the portfolio

[**Open the interactive Portfolio Analytics Engine →**](https://colelohman.github.io/portfolio-analytics-engine/)

Open [index.html](index.html) from the project folder. It works offline without a server, API keys or installations. All companies, symbols, prices, account records and benchmark observations are fictional. The example is not a report of actual returns.

1. **Overview:** Move over the chart or focus it and use the arrow keys. Switch between returns, dollar value and drawdown. Select KST in Holdings to trace a sale across two lots.
2. **Run experiment:** Choose July contribution. Compare the same $50,000 held in cash from February, July or December. Each case starts at $250,000 and ends at $351,136, including $51,136 of investment profit. Different cash weights and time invested change the returns.
3. **Ledger:** Compare an internal transfer with an external deposit. Check how the VRN split preserves cost basis and income. The covered call adds $400 of cash and an equal initial liability.
4. **Attribution:** Inspect realized and unrealized gains, dividend income and the separate option result.
5. **Data integrity:** Try removing a price, a statement, an intermediate valuation or a lot cost. Replay a duplicate purchase. Each experiment resets the book before changing one assumption.

## Reproduce the numbers

Python 3.9+ standard library. Run from this directory:

```sh
python3 -B engine.py middle
python3 -B -S -m unittest -v
```

The [Python engine](engine.py) produces a complete JSON scenario. Keys: base, early, middle, late, transfer, split, call, gap, stale, duplicate, basis, partial. Run `python3 -B engine.py --build` after editing the inputs to refresh [the static dataset](books.js). The [tests](test_engine.py) compare the browser data against a fresh build. The [browser](desk.js) switches between those precomputed results; it does not execute Python or connect to a brokerage.

### Reconciliation

| Base book | USD |
| --- | ---: |
| Opening securities + cash | 250,000 |
| Realized gain: 600 × 9 + 20 × 3 | 5,460 |
| Remaining unrealized gain | 42,440 |
| Cash dividends: 4 × 809 | 3,236 |
| Closing value | 301,136 |

Opening holdings start at cost. Dividend cash stays uninvested. FIFO removes the oldest shares first. For the 2-for-1 split the quantity doubles while price, per-share cost and dividend halve. The separate short call is marked as a liability, not treated as dividend income. Positive asset weights use gross assets before that liability.

### Performance conventions

- Thirteen monthly observations span exactly 365 days. Net profit is closing value less opening value and external contributions. The ledger dates are synthetic valuation boundaries, not trading sessions.
- Time-weighted growth chains each period’s closing value less its ending contribution, divided by the previous close. The flow itself is excluded; leaving the deposit idle changes later market exposure.
- Money-weighted return solves for the annual rate that grows opening value and each dated contribution to the final balance (actual days / 365, bisection). This example is limited to positive balances, contributions only and one year.
- Drawdown measures the linked index relative to its running high. Monthly observations can miss intramonth losses. The illustrative benchmark is a total-return series.
- Intermediate gaps block linked performance, not endpoint profit. A missing closing mark blocks valuation. Missing basis blocks affected gain attribution, not the observed account balance. Duplicate trade IDs are rejected before posting.

This is a bounded demonstration, not a general tax ledger or option pricer. It excludes fees, taxes, withdrawals, option exercise and assignment, foreign exchange and live feeds.

## Engineering in practice

[The Difference Between Refreshing a Dashboard and Refreshing the Data](https://colelohman.github.io/loh-down-command-center/case-studies/refreshing-the-data.html) · Why recalculating a portfolio should not advance the last confirmed account read.

These notes describe the private system. This repository uses fictional examples.
