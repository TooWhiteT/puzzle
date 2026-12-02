#!/usr/bin/env python3
"""Create ignored local development credentials without printing or replacing them."""
import os
from pathlib import Path
import secrets

directory = Path(__file__).resolve().parent.parent / "deploy" / "secrets"
directory.mkdir(parents=True, exist_ok=True)
for name in ("postgres_password", "redis_password"):
    path = directory / name
    try:
        descriptor = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    except FileExistsError:
        continue
    with os.fdopen(descriptor, "w") as output:
        output.write(secrets.token_urlsafe(32))
print("Development secret files are ready (values are not displayed).")
