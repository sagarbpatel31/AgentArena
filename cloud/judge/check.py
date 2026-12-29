"""Independent ledger for every allowed single-player path, in fixed order."""
import itertools
import json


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
print(json.dumps([judge(*path) for path in paths]))
