"""Shared pytest fixtures.

The task brief references a `fresh_db` fixture from this conftest. On this
worktree's base commit the test suite is empty, so we provide a minimal
implementation here — the real one may arrive from a parallel agent and
can replace this without behaviour loss.
"""
from __future__ import annotations

import os
import tempfile
from pathlib import Path

import pytest


@pytest.fixture()
def fresh_db(monkeypatch: pytest.MonkeyPatch) -> Path:
    """Point VELLUM_DB_PATH at a brand-new sqlite file for this test.

    - Sets the env var BEFORE any vellum.* module resolves config.DB_PATH.
    - Reloads `vellum.config` / `vellum.db` so the new path actually takes
      effect even if a prior test already imported them.
    - Initializes the schema.
    """
    tmp_dir = Path(tempfile.mkdtemp(prefix="vellum_day3_"))
    db_path = tmp_dir / "vellum.db"
    monkeypatch.setenv("VELLUM_DB_PATH", str(db_path))

    # Reload config + db so config.DB_PATH picks up the new env var.
    import importlib
    import vellum.config as _config
    import vellum.db as _db

    importlib.reload(_config)
    importlib.reload(_db)
    _db.init_db()

    return db_path
