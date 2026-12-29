"""Idempotency-key conventions shared across the API.

- XP awards: key = stable activity_id (entity-scoped, e.g. 'dsa:problem-solved:{id}').
- Sync operations: client-generated opId, unique per player.
- Events: client event id + (type, source_activity_id) source key.
- Migration: client batchId, unique per player.
These map to DB unique constraints, so retries are safe even after crashes."""
from __future__ import annotations


def award_key(activity_id: str) -> str:
    return activity_id


def reversal_key(transaction_id: str) -> str:
    return f"reversal:{transaction_id}"


def event_source_key(event_type: str, source_activity_id: str) -> str:
    return f"{event_type}:{source_activity_id}"
