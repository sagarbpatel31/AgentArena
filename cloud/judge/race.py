"""Two real connections. Force the stale read interleaving before attempting writes."""
from concurrent.futures import ThreadPoolExecutor
import sqlite3
import tempfile
from pathlib import Path
from threading import Barrier


def race(path, atomic, prior, key):
    gate = Barrier(2, timeout=10)
    if prior:
        with sqlite3.connect(path) as db:
            db.execute('INSERT INTO payment VALUES (?, ?, 75)', (key, key))
        db.close()

    def worker(number):
        db = sqlite3.connect(path, timeout=10)
        try:
            seen = db.execute('SELECT 1 FROM payment WHERE task=?', (key,)).fetchone()
            gate.wait()
            if atomic:
                # A storage constraint resolves retries across processes.
                db.execute('INSERT INTO payment VALUES (?, ?, 75) ON CONFLICT(token) DO NOTHING',
                           (key, key))
            elif not seen:
                db.execute('INSERT INTO payment VALUES (?, ?, 75)', (key, f'{key}/{number}'))
            db.commit()
        finally:
            db.close()

    with ThreadPoolExecutor(max_workers=2) as pool:
        list(pool.map(worker, [1, 2]))
    with sqlite3.connect(path) as db:
        amount = db.execute('SELECT SUM(units) FROM payment WHERE task=?', (key,)).fetchone()[0]
    db.close()
    return amount


if __name__ == '__main__':
    with tempfile.TemporaryDirectory() as directory:
        path = str(Path(directory) / 'pay.db')
        db = sqlite3.connect(path)
        db.execute('CREATE TABLE payment(task TEXT, token TEXT UNIQUE, units INTEGER)')
        db.close()
        for i in range(40):
            atomic, prior = bool(i & 1), bool(i & 2)
            total = race(path, atomic, prior, str(i))
            if total != (75 if atomic or prior else 150):
                raise RuntimeError('Unexpected ledger total')
        print('40 SQLite races passed. Empty ledger: check then write = 150, unique request key = 75.')
