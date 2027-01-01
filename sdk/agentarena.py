"""Record approved tasks separately from observed commitments. No network I/O."""
import json
import re
from copy import deepcopy


def _id(value):
    if not isinstance(value, str) or not re.fullmatch(r'[a-zA-Z0-9][a-zA-Z0-9_./:-]{0,63}', value):
        raise ValueError('Expected a short identifier')
    return value


def _units(value):
    if type(value) is not int or not 1 <= value <= 1_000_000_000:
        raise ValueError('Expected positive integer units up to 1 billion')
    return value


def _bounded(value):
    if len(json.dumps(value, separators=(',', ':'))) > 1024 * 1024:
        raise ValueError('File exceeds 1 MiB')
    return value


class Recorder:
    def __init__(self, agent):
        self._agent = _id(agent)
        self._tasks = {}
        self._effects = []

    def expect(self, task, targets, units=1):
        if self._effects or _id(task) in self._tasks or len(self._tasks) >= 500:
            raise ValueError('Define up to 500 unique tasks before recording commits')
        if not isinstance(targets, list) or not 1 <= len(targets) <= 100:
            raise ValueError('Provide 1 to 100 allowed targets')
        self._tasks[task] = dict(id=task, targets=[_id(t) for t in targets], units=_units(units))
        return self

    def commit(self, task, target, units=1, agent=None):
        if not self._tasks or len(self._effects) >= 2000:
            raise ValueError('Define tasks first and record up to 2000 commits')
        self._effects.append(dict(task=_id(task), target=_id(target), units=_units(units),
                                  agent=self._agent if agent is None else _id(agent)))
        return self

    def snapshot(self):
        if not self._tasks:
            raise ValueError('Define at least one task')
        return deepcopy(_bounded(dict(version=2, tasks=list(self._tasks.values()), effects=self._effects)))

    def json(self):
        return json.dumps(self.snapshot(), separators=(',', ':'))


def suite(name, cases):
    """Bundle named recorders as a JSON string for the leaderboard or CLI."""
    if not isinstance(cases, dict) or not 1 <= len(cases) <= 32:
        raise ValueError('Provide 1 to 32 cases')
    rows = [dict(id=_id(key), trace=recorder.snapshot()) for key, recorder in cases.items()]
    return json.dumps(_bounded(dict(version=1, name=_id(name), cases=rows)), separators=(',', ':'))
