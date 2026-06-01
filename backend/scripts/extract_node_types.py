"""Extract all node_type values from node-type-definitions.json"""
import json
import os

seed_file = os.path.join(os.path.dirname(__file__), "..", "seed_data", "node-type-definitions.json")
with open(seed_file, "r") as f:
    data = json.load(f)

print(f"Total node types: {len(data)}")
for d in data:
    print(d["node_type"])
