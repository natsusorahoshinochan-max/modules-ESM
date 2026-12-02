"""Locate the installed application’s data directory."""

from __future__ import annotations

from collections.abc import Mapping
import os
from pathlib import Path


class ApplicationEnvironmentError(RuntimeError):
    """The installed application storage environment is not configured."""


def application_data_root(
    environment: Mapping[str, str] | None = None,
) -> Path:
    """Read the absolute application data directory."""
    values = os.environ if environment is None else environment
    configured = values.get("PROTEIN_WORKBENCH_DATA_ROOT")
    if configured is None:
        raise ApplicationEnvironmentError(
            "PROTEIN_WORKBENCH_DATA_ROOT is required"
        )
    data_root = Path(configured).expanduser()
    if not data_root.is_absolute():
        raise ApplicationEnvironmentError(
            "PROTEIN_WORKBENCH_DATA_ROOT must be absolute"
        )
    return data_root
