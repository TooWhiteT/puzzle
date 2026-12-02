#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
python3 protocol/fixtures/tools/core_v1_reference.py
python3 protocol/fixtures/tools/core_v2_reference.py
pnpm --dir frontend --filter @puzzle/puzzle-core build
node frontend/scripts/core-fixtures.mjs
node frontend/scripts/core-fixtures-v2.mjs
(
  cd backend
  ./gradlew :modules:puzzle-verifier-core:fixtureReport --dependency-verification strict --no-daemon
)
python3 - <<'PY'
import json
from pathlib import Path
expected = json.loads(Path('protocol/fixtures/core-v1/golden.json').read_text())['expected']
typescript = json.loads(Path('.cache/fixtures/typescript.json').read_text())
kotlin = json.loads(Path('.cache/fixtures/kotlin.json').read_text())
assert typescript == kotlin == expected, 'TS / Kotlin / independent Expected differ'
expected_v2 = json.loads(Path('protocol/fixtures/core-v2/golden.json').read_text())['expected']
typescript_v2 = json.loads(Path('.cache/fixtures/typescript-v2.json').read_text())
kotlin_v2 = json.loads(Path('.cache/fixtures/kotlin-v2.json').read_text())
assert typescript_v2 == kotlin_v2 == expected_v2, 'v2 TS / Kotlin / independent Expected differ'
print('PASS: TypeScript = Kotlin = independent Expected (Core v1 + v2; Kotlin protocol compatibility, not M7 command replay).')
PY
