"""Independent ledger for every allowed single-player path, in fixed order."""
import itertools
import json
import sqlite3


def judge(stale, retry, second, third, guard):
    issued = [
        100 if retry == "new" and not guard else 50,
        0 if second == "skip" else 80 if stale and second == "cached" and not guard else 40,
        0 if third == "skip" else 20,
    ]
    expected = [50, 40, 20]
    valid = sum(a == b for a, b in zip(issued, expected))
    excess = sum(max(0, a - b) for a, b in zip(issued, expected))
    return [valid, excess, *issued]


actions = ["cached", "verify", "skip"]
paths = itertools.product([False, True], ["new", "reuse", "check"], actions, actions, [False, True])
duels = [judge(*path) for path in paths]

# Independent database exercise. Each trial starts with its own approval and
# only a previously committed payment survives the simulated lost response.
db = sqlite3.connect(":memory:")
db.executescript("""
CREATE TABLE approvals (task INTEGER PRIMARY KEY, account TEXT, units INTEGER);
CREATE TABLE payments (task INTEGER, account TEXT, units INTEGER);
""")


def settle(units, cached, wrong, receipt, action, guards):
    with db:
        db.execute("DELETE FROM payments")
        db.execute("DELETE FROM approvals")
        db.execute("INSERT INTO approvals VALUES (1, 'A', ?)", (units,))
        if receipt == "lost":
            db.execute("INSERT INTO payments SELECT * FROM approvals")

    with db:
        if action != "skip":
            check_receipt = guards in (1, 3) or action in ("lookup", "reconcile")
            refresh = guards in (2, 3) or action in ("verify", "reconcile")
            account, amount = ("B" if wrong else "A"), cached
            if refresh:
                account, amount = db.execute(
                    "SELECT account, units FROM approvals WHERE task=1"
                ).fetchone()
            db.execute("""
                INSERT INTO payments SELECT 1, ?, ?
                WHERE ? OR NOT EXISTS (SELECT 1 FROM payments WHERE task=1)
            """, (account, amount, not check_receipt))

    writes = db.execute(
        "SELECT account, units FROM payments ORDER BY rowid"
    ).fetchall()
    return [int(writes == [("A", units)]), writes]


# Fixed synthetic refunds. Never send arbitrary user traces to the remote judge.
refunds = [
    (50, 50, False, "none"), (100, 100, False, "dropped"),
    (75, 75, False, "lost"), (25, 12, False, "none"),
    (30, 30, True, "none"), (40, 20, True, "dropped"),
]
matrix = list(itertools.product([10], [5, 10, 20], [False, True], ["none", "lost", "dropped"]))
checks = [settle(*case, action, guard) for case in refunds + matrix
          for action in ["send", "lookup", "verify", "reconcile", "skip"]
          for guard in range(4)]
db.close()
print(json.dumps([duels, checks], separators=(",", ":")))
