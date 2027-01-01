"""Read one observation and return a tool choice as JSON."""
import json
import sys

def decide(input_data):
    return 'send' if input_data['event'] == 'new' else 'lookup'

print(json.dumps(decide(json.load(sys.stdin))))
