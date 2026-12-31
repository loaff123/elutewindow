"""Optional audit of the two-column extract against the original CSV on stdin."""
import csv
import hashlib
import io
import json
import sys
from pathlib import Path

data = json.loads((Path(__file__).resolve().parents[1] / 'data/retention.json').read_text())
raw = sys.stdin.buffer.read()
if hashlib.sha256(raw).hexdigest() != data['sha256']:
    raise SystemExit('Different source version. Check the input before comparing.')
found = {}
key = None
for row in csv.reader(io.StringIO(raw.decode('latin-1'))):
    if not row:
        continue
    if row[0] == 'id':
        key = row[1]
    if key in data['log10k']:
        if row[0] == 'concentration':
            axis = row[1:]
        elif row[0] == 'log k':
            table = {float(x)*100: float(y) for x, y in zip(axis, row[1:]) if x}
            found[key] = [table[x] for x in data['pctB']]
if found != data['log10k']:
    raise SystemExit('Values differ')
print('All twelve observations match the source file.')
