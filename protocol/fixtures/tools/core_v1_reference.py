"""Independent M1 reference vectors. Uses Python integers/json/hashlib, never TS/Kotlin output.

The four-piece topology and command outcomes below are hand-derived. Default mode
checks committed expectations; --write is an explicit review-time operation only.
"""

import argparse
import copy
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
OUTPUT = ROOT / "protocol/fixtures/core-v1/golden.json"


def jcs(value):
    if isinstance(value, dict):
        keys = sorted(value, key=lambda s: s.encode("utf-16-be"))
        return "{" + ",".join(jcs(k) + ":" + jcs(value[k]) for k in keys) + "}"
    if isinstance(value, list):
        return "[" + ",".join(map(jcs, value)) + "]"
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"))


def digest(domain, value):
    return hashlib.sha256((f"puzzle:{domain}:v1\n" + jcs(value)).encode()).hexdigest()


def point(x, y):
    return {"x": x, "y": y}


def bounds(x0, y0, x1, y1):
    return dict(zip(("minX", "minY", "maxX", "maxY"), (x0, y0, x1, y1)))


def group(identifier, members, x, y=0):
    return {"id": identifier, "pieceIds": members, "offset": point(x, y), "anchored": False}


def build():
    seed = "00000001000000020000000300000004"
    config = {
        "protocolVersion": 1, "generatorVersion": "square-grid-v1",
        "prngVersion": "xoshiro128ss-v1", "hashVersion": "jcs-sha256-v1",
        "imageId": "独立参考/🧩", "imageVersion": "1", "cutStrategy": "square",
        "playMode": "free", "ruleMode": "casual", "targetPieceCount": 4,
        "rotationEnabled": False, "maxUndoSteps": 50, "snapDistanceFp": 100,
        "cutSeed": seed, "scatterSeed": seed,
    }
    # Hand-labelled 2x2 square: horizontal edges 1..6, vertical edges 7..12.
    unit = 524288
    endpoints = [
        (0, 0, 1, 0, 1, None), (1, 0, 2, 0, 2, None),
        (0, 1, 1, 1, 1, 3), (1, 1, 2, 1, 2, 4),
        (0, 2, 1, 2, 3, None), (1, 2, 2, 2, 4, None),
        (0, 0, 0, 1, 1, None), (1, 0, 1, 1, 1, 2),
        (2, 0, 2, 1, 2, None), (0, 1, 0, 2, 3, None),
        (1, 1, 1, 2, 3, 4), (2, 1, 2, 2, 4, None),
    ]
    edges = [dict(id=i, pieceA=a, pieceB=b, kind="line",
                  start=point(x0 * unit, y0 * unit), end=point(x1 * unit, y1 * unit))
             for i, (x0, y0, x1, y1, a, b) in enumerate(endpoints, 1)]
    cells = [(0, 0, [1, 8, 3, 7], [2, 3]), (1, 0, [2, 9, 4, 8], [1, 4]),
             (0, 1, [3, 11, 5, 10], [1, 4]), (1, 1, [4, 12, 6, 11], [2, 3])]
    pieces = [dict(id=i, origin=point(x * unit, y * unit),
                   localBounds=bounds(0, 0, unit, unit), area2=str(2 * unit * unit),
                   boundary=[dict(edgeId=e, reversed=j >= 2) for j, e in enumerate(path)],
                   neighborIds=neighbors, isBorderPiece=True)
              for i, (x, y, path, neighbors) in enumerate(cells, 1)]
    definition = dict(protocolVersion=1, generatorVersion="square-grid-v1",
                      hashVersion="jcs-sha256-v1", logicalWidth=2 * unit, logicalHeight=2 * unit,
                      targetPieceCount=4, actualPieceCount=4, rows=2, columns=2,
                      pieces=pieces, sharedEdges=edges)
    definition["definitionHash"] = digest("definition", definition)
    workspace = bounds(-7 * unit, -7 * unit, 9 * unit, 9 * unit)
    initial_groups = [group(1, [1], 1000), group(2, [2], 0), group(3, [3], 5000), group(4, [4], 9000)]

    def delta(groups, removed=(), complete=False):
        return dict(upsertGroups=groups, removedGroupIds=list(removed), workspace=workspace,
                    status="COMPLETED" if complete else "ACTIVE")

    def entry(seq, gid, x, y, forward, inverse):
        return dict(sequence=seq, command=dict(type="MOVE_GROUP", groupId=gid, targetOffset=point(x, y)),
                    forwardPatch=forward, inversePatch=inverse)

    e1 = entry(1, 1, 60, 80, delta([group(1, [1, 2], 0)], [2]), delta(initial_groups[:2]))
    e2 = entry(2, 3, 3, 4, delta([group(1, [1, 2, 3], 0)], [3]),
               delta([group(1, [1, 2], 0), initial_groups[2]]))
    e4 = entry(4, 3, 20000, 0, delta([group(3, [3], 20000)]), delta([initial_groups[2]]))
    e6 = entry(6, 4, 0, 0, delta([group(1, [1, 2, 4], 0)], [4]),
               delta([group(1, [1, 2], 0), initial_groups[3]]))
    e7 = entry(7, 3, 0, 0, delta([group(1, [1, 2, 3, 4], 0)], [3], True),
               delta([group(1, [1, 2, 4], 0), initial_groups[2]]))
    after1 = [group(1, [1, 2], 0), *initial_groups[2:]]
    rows = [
        (None, initial_groups, [], (0, 0, 0)),
        (e1["command"], after1, [e1], (1, 0, 1)),
        (e2["command"], [group(1, [1, 2, 3], 0), initial_groups[3]], [e1, e2], (2, 0, 2)),
        ({"type": "UNDO"}, after1, [e1], (2, 1, 2)),
        (e4["command"], [*after1[:1], group(3, [3], 20000), initial_groups[3]], [e1, e4], (3, 1, 2)),
        ({"type": "UNDO"}, after1, [e1], (3, 2, 2)),
        (e6["command"], [group(1, [1, 2, 4], 0), initial_groups[2]], [e1, e6], (4, 2, 3)),
        (e7["command"], [group(1, [1, 2, 3, 4], 0)], [e1, e6, e7], (5, 2, 4)),
    ]
    snapshots = []
    for seq, (command, groups, history, stats) in enumerate(rows):
        state = dict(revision=str(seq), sequence=seq, status="COMPLETED" if seq == 7 else "ACTIVE",
                     groups=groups, tray=[], workspace=workspace, randomState=None)
        payload = dict(protocolVersion=1, snapshotVersion=1, hashVersion="jcs-sha256-v1",
                       definitionHash=definition["definitionHash"], configHash=digest("config", config),
                       state=state, historyHash=digest("history", history))
        snapshot = dict(**payload, history=history, statistics=dict(zip(("moves", "undos", "merges"), stats)),
                        stateHash=digest("state", payload))
        snapshots.append(dict(command=command, snapshot=copy.deepcopy(snapshot)))

    # Reference xoshiro128** uses unbounded Python ints and an explicit mask.
    mask = (1 << 32) - 1
    def rotate(x, k):
        return ((x << k) | (x >> (32 - k))) & mask
    states = [1, 2, 3, 4]
    outputs = []
    for _ in range(16):
        outputs.append((rotate((states[1] * 5) & mask, 7) * 9) & mask)
        temporary = (states[1] << 9) & mask
        states[2] ^= states[0]
        states[3] ^= states[1]
        states[1] ^= states[2]
        states[0] ^= states[3]
        states[2] ^= temporary
        states[3] = rotate(states[3], 11)
    random_case = dict(seed=seed, outputs=outputs, finalState="".join(f"{x:08x}" for x in states))
    rounding = []
    for numerator, denominator in [(1, 2), (-1, 2), (5, 2), (-5, 2), (7, 3), (-7, 3),
                                   (0, 7), (9007199254740991, 17), (-9007199254740991, 17)]:
        value = (2 * abs(numerator) + denominator) // (2 * denominator)
        rounding.append(dict(numerator=str(numerator), denominator=str(denominator), expected=str(-value if numerator < 0 else value)))
    canonical_cases = []
    for raw in ['{"z":1,"a":-0,"דּ":2,"😀":3,"€":"汉字\\n"}',
                '{"array":[true,false,null,"\\b\\t\\n\\f\\r\\\"\\\\","🧩"],"n":1000}',
                '{"x":10e-1,"y":1.000,"z":0e100}', '{}', '[]']:
        value = json.loads(raw, parse_float=lambda n: int(__import__("decimal").Decimal(n)))
        canonical_cases.append(dict(inputJson=raw, expected=dict(canonical=jcs(value), hash=digest("state", value))))
    for raw in ['{"a":1,"a":2}', '{"x":1.00000000000000001}', '{"x":9007199254740993}',
                '[1,]', '{"x":NaN}', 'true false', '"\\ud800"']:
        canonical_cases.append(dict(inputJson=raw, expected=dict(rejected=True)))
    progress = lambda s: dict(numerator=4-len(s["state"]["groups"]), denominator=3,
                             basisPoints=(4-len(s["state"]["groups"])) * 10000 // 3,
                             completed=s["state"]["status"] == "COMPLETED")
    expected = dict(rounding=[c["expected"] for c in rounding], random=[dict(outputs=outputs, finalState=random_case["finalState"])],
                    canonical=[c["expected"] for c in canonical_cases], configHash=digest("config", config),
                    definitionHash=definition["definitionHash"],
                    snapshots=[dict(stateHash=f["snapshot"]["stateHash"], historyHash=f["snapshot"]["historyHash"],
                                    progress=progress(f["snapshot"])) for f in snapshots])
    return dict(fixtureVersion=1, provenance="Python integer/json/hashlib oracle; hand-derived 2x2 command outcomes; never generated from a runtime under test",
                config=config, definition=definition,
                initial=dict(offsets=[dict(pieceId=g["id"], offset=g["offset"]) for g in initial_groups], workspace=workspace),
                rounding=rounding, random=[random_case], canonical=canonical_cases, trace=snapshots, expected=expected)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--write", action="store_true")
    args = parser.parse_args()
    generated = build()
    if args.write:
        OUTPUT.parent.mkdir(parents=True, exist_ok=True)
        OUTPUT.write_text(json.dumps(generated, ensure_ascii=False, indent=2) + "\n")
        print("Wrote independent core-v1 expectations; review changes before committing.")
    else:
        assert json.loads(OUTPUT.read_text()) == generated, "Committed Golden expectations differ from independent oracle"
        print("Independent core-v1 expectations verified (Python; no TS/Kotlin imports).")
