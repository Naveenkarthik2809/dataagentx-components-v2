"""
Data migration script: code → config.

Queries pipeline_components records with non-empty code fields,
uses the component factory's code_to_config() to extract config,
merges with existing config (existing takes priority), and clears
the code field.

This migration is idempotent — re-running it on already-migrated
records is safe (they'll have empty code fields and be skipped).

Usage:
    python -m app.services.pipelines.components.migrate_code_to_config
"""

from __future__ import annotations

import logging
import sys

from sqlalchemy.orm import Session

logger = logging.getLogger(__name__)


def migrate_code_to_config(db: Session, dry_run: bool = False) -> dict:
    """
    Migrate pipeline_components records from code to config.

    Args:
        db: Active database session.
        dry_run: If True, don't commit changes — just report what would happen.

    Returns:
        Dict with migration statistics.
    """
    from app.models.pipeline_components import PipelineComponent
    from app.services.pipelines.components import build_component

    stats = {
        "total_records": 0,
        "migrated": 0,
        "skipped_no_code": 0,
        "skipped_unknown_type": 0,
        "errors": 0,
        "error_details": [],
    }

    # Query all records with non-empty code
    records = (
        db.query(PipelineComponent)
        .filter(
            PipelineComponent.code.isnot(None),
            PipelineComponent.code != "",
            PipelineComponent.deleted_at.is_(None),
        )
        .all()
    )

    stats["total_records"] = len(records)
    logger.info("Found %d records with code to migrate", len(records))

    for record in records:
        node_type = record.node_type or ""
        language = record.language or "sql"

        if not record.code or not record.code.strip():
            stats["skipped_no_code"] += 1
            continue

        # Try to resolve the component
        try:
            component = build_component(node_type)
        except ValueError:
            stats["skipped_unknown_type"] += 1
            logger.warning(
                "Skipping record %s (node_id=%s): unknown node_type '%s'",
                record.id, record.node_id, node_type,
            )
            continue

        # Extract config from code
        try:
            extracted_config = component.code_to_config(record.code, language)
        except Exception as e:
            stats["errors"] += 1
            stats["error_details"].append({
                "record_id": str(record.id),
                "node_id": record.node_id,
                "node_type": node_type,
                "error": str(e),
            })
            logger.error(
                "Failed to extract config from code for record %s (node_id=%s, type=%s): %s",
                record.id, record.node_id, node_type, e,
            )
            continue

        # Merge: existing config takes priority over extracted config
        existing_config = record.config or {}
        merged_config = {**extracted_config, **existing_config}

        if not dry_run:
            record.config = merged_config
            record.code = None  # Clear the code field
            db.add(record)

        stats["migrated"] += 1
        logger.info(
            "Migrated record %s (node_id=%s, type=%s): extracted %d config keys",
            record.id, record.node_id, node_type, len(extracted_config),
        )

    if not dry_run:
        db.commit()
        logger.info("Migration committed: %d records migrated", stats["migrated"])
    else:
        logger.info("DRY RUN: %d records would be migrated", stats["migrated"])

    return stats


if __name__ == "__main__":
    from app.core.database import SessionLocal

    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")

    is_dry_run = "--dry-run" in sys.argv
    if is_dry_run:
        logger.info("Running in DRY RUN mode (no changes will be committed)")

    db = SessionLocal()
    try:
        result = migrate_code_to_config(db, dry_run=is_dry_run)
        print(f"\nMigration Results:")
        print(f"  Total records:       {result['total_records']}")
        print(f"  Migrated:            {result['migrated']}")
        print(f"  Skipped (no code):   {result['skipped_no_code']}")
        print(f"  Skipped (unknown):   {result['skipped_unknown_type']}")
        print(f"  Errors:              {result['errors']}")
        if result["error_details"]:
            print(f"\n  Error details:")
            for err in result["error_details"]:
                print(f"    - {err['node_id']} ({err['node_type']}): {err['error']}")
    finally:
        db.close()
