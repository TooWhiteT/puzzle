"""Independent, hand-derived M2 tray traces. No TS/Kotlin runtime imports or outputs."""
import argparse
import copy
import hashlib
import json
from pathlib import Path
import core_v1_reference as v1

OUTPUT = Path(__file__).resolve().parents[3] / 'protocol/fixtures/core-v2/golden.json'


def digest(domain, value):
    return hashlib.sha256((f'puzzle:{domain}:v2\n' + v1.jcs(value)).encode()).hexdigest()


def build():
    old = v1.build()
    definition = old['definition']  # Immutable hand-labelled v1 geometry, not a second generator.
    config = {**old['config'], 'protocolVersion': 2, 'hashVersion': 'jcs-sha256-v2'}
    w = definition['logicalWidth']
    board = v1.bounds(0, 0, w, w)
    expanded = v1.bounds(-w // 4, 0, w, w)
    singles = [v1.group(i, [i], 0) for i in range(1, 5)]
    initial_tray = [3, 1, 4, 2]

    def delta(groups, tray, removed=(), workspace=board, complete=False):
        return dict(upsertGroups=groups, removedGroupIds=list(removed), workspace=workspace,
                    status='COMPLETED' if complete else 'ACTIVE', tray=tray)

    def place(i, x=0, y=0):
        return dict(type='PLACE_FROM_TRAY', pieceId=i, targetOffset=v1.point(x, y))

    def entry(seq, command, forward, inverse):
        return dict(sequence=seq, command=command, forwardPatch=forward, inversePatch=inverse)

    e1 = entry(1, place(1), delta([singles[0]], [3, 4, 2]), delta([singles[0]], initial_tray))
    e2 = entry(2, place(2, 60, 80), delta([v1.group(1, [1, 2], 0)], [3, 4], [2]), delta(singles[:2], [3, 4, 2]))
    e4 = entry(4, dict(type='RETURN_TO_TRAY', pieceId=1), delta([singles[0]], [3, 4, 2, 1]), delta([singles[0]], [3, 4, 2]))
    e7 = entry(7, place(1, -500), delta([v1.group(1, [1], -500)], [3, 4, 2], workspace=expanded), delta([singles[0]], initial_tray))
    e8 = entry(8, place(2, -440, 80), delta([v1.group(1, [1, 2], -500)], [3, 4], [2], expanded), delta([v1.group(1, [1], -500), singles[1]], [3, 4, 2], workspace=expanded))
    e9 = entry(9, place(3, -500), delta([v1.group(1, [1, 2, 3], -500)], [4], [3], expanded), delta([v1.group(1, [1, 2], -500), singles[2]], [3, 4], workspace=expanded))
    e10 = entry(10, place(4, -500), delta([v1.group(1, [1, 2, 3, 4], -500)], [], [4], expanded, True), delta([v1.group(1, [1, 2, 3], -500), singles[3]], [4], workspace=expanded))
    rows = [
        (None, singles, initial_tray, [], (0, 0, 0), board),
        (e1['command'], singles, [3, 4, 2], [e1], (1, 0, 0), board),
        (e2['command'], [v1.group(1, [1, 2], 0), *singles[2:]], [3, 4], [e1, e2], (2, 0, 1), board),
        ({'type': 'UNDO'}, singles, [3, 4, 2], [e1], (2, 1, 1), board),
        (e4['command'], singles, [3, 4, 2, 1], [e1, e4], (3, 1, 1), board),
        ({'type': 'UNDO'}, singles, [3, 4, 2], [e1], (3, 2, 1), board),
        ({'type': 'UNDO'}, singles, initial_tray, [], (3, 3, 1), board),
        (e7['command'], [v1.group(1, [1], -500), *singles[1:]], [3, 4, 2], [e7], (4, 3, 1), expanded),
        (e8['command'], [v1.group(1, [1, 2], -500), *singles[2:]], [3, 4], [e7, e8], (5, 3, 2), expanded),
        (e9['command'], [v1.group(1, [1, 2, 3], -500), singles[3]], [4], [e7, e8, e9], (6, 3, 3), expanded),
        (e10['command'], [v1.group(1, [1, 2, 3, 4], -500)], [], [e7, e8, e9, e10], (7, 3, 4), expanded),
    ]
    trace = []
    for seq, (command, groups, tray, history, stats, workspace) in enumerate(rows):
        state = dict(revision=str(seq), sequence=seq, status='COMPLETED' if seq == 10 else 'ACTIVE',
                     groups=groups, tray=tray, workspace=workspace, randomState=None)
        payload = dict(protocolVersion=2, snapshotVersion=2, hashVersion='jcs-sha256-v2',
                       definitionHash=definition['definitionHash'], configHash=digest('config', config),
                       state=state, historyHash=digest('history', history))
        snapshot = dict(**payload, history=history, statistics=dict(zip(('moves', 'undos', 'merges'), stats)), stateHash=digest('state', payload))
        frame = dict(command=command, status='APPLIED' if command else None, snapshot=copy.deepcopy(snapshot))
        trace.append(frame)
        extra = {0: (dict(type='RETURN_TO_TRAY', pieceId=1), 'NO_OP', None),
                 1: (place(1), 'REJECTED', 'PIECE_NOT_IN_TRAY'),
                 2: (dict(type='RETURN_TO_TRAY', pieceId=1), 'REJECTED', 'ONLY_SINGLE_PIECE'),
                 10: ({'type': 'UNDO'}, 'REJECTED', 'GAME_COMPLETED')}.get(seq)
        if extra:
            trace.append(dict(command=extra[0], status=extra[1], code=extra[2], snapshot=copy.deepcopy(snapshot)))
    expected = dict(configHash=digest('config', config), definitionHash=definition['definitionHash'],
                    snapshots=[dict(stateHash=f['snapshot']['stateHash'], historyHash=f['snapshot']['historyHash'],
                                    progress=dict(numerator=4-len(f['snapshot']['state']['groups']), denominator=3,
                                                  basisPoints=(4-len(f['snapshot']['state']['groups']))*10000//3,
                                                  completed=f['snapshot']['state']['status']=='COMPLETED')) for f in trace])
    return dict(fixtureVersion=2, provenance='Independent Python oracle, hand-derived tray order/atomic merge/undo outcomes; no TS or Kotlin output',
                config=config, definition=definition, initial=dict(offsets=[dict(pieceId=i, offset=v1.point(0, 0)) for i in range(1, 5)], workspace=board, tray=initial_tray), trace=trace, expected=expected)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--write', action='store_true')
    args = parser.parse_args()
    result = build()
    if args.write:
        OUTPUT.parent.mkdir(parents=True, exist_ok=True)
        OUTPUT.write_text(json.dumps(result, ensure_ascii=False, indent=2)+'\n')
        print('Wrote independent v2 tray expectations; review before committing.')
    else:
        assert json.loads(OUTPUT.read_text()) == result, 'Committed v2 expectations differ'
        print('Independent v2 tray expectations verified (Python only).')
