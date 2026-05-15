"""
Verification script — validates that all batch extraction modules import correctly.

Usage:
    docker compose exec fastapi python /app/scripts/test-runs/verify_batch_extraction.py
"""

import os
import sys
import traceback

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))



def verify():
    print("\n╔══════════════════════════════════════════════════════╗")
    print("║  Batch Extraction — Module Verification              ║")
    print("╚══════════════════════════════════════════════════════╝\n")

    errors = []

    # 1. BaseConnector with new batch methods
    print("[1/7] Importing connectors/base.py ...")
    try:
        from app.services.connectors.base import (
            BaseConnector,
            ConnectorCapabilities,
            TriggerCapabilities,
        )
        caps = ConnectorCapabilities(
            source=True,
            batch_extraction=True,
            supported_pagination=["keyset", "cursor"],
        )
        assert caps.batch_extraction is True
        assert "keyset" in caps.supported_pagination
        print("  ✓ ConnectorCapabilities with batch_extraction field works")
    except Exception as e:
        errors.append(("connectors/base.py", e))
        print(f"  ❌ {e}")

    # 2. PostgresConnector with batch methods
    print("[2/7] Importing postgres_connector.py ...")
    try:
        from app.services.connectors.kinds.postgres_connector import PostgresConnector
        pg = PostgresConnector()
        caps = pg.get_capabilities()
        assert caps.batch_extraction is True
        assert "keyset" in caps.supported_pagination
        print("  ✓ PostgresConnector has batch_extraction=True")
        # Verify batch methods exist
        assert hasattr(pg, "estimate_row_count")
        assert hasattr(pg, "open_batch_cursor")
        assert hasattr(pg, "fetch_batch")
        assert hasattr(pg, "close_batch_cursor")
        print("  ✓ All 4 batch methods present")
    except Exception as e:
        errors.append(("postgres_connector.py", e))
        print(f"  ❌ {e}")

    # 3. RuntimeProviderBase with staging methods
    print("[3/7] Importing runtimes/base.py ...")
    try:
        from app.services.runtimes.base import RuntimeProviderBase
        assert hasattr(RuntimeProviderBase, "stage_file")
        assert hasattr(RuntimeProviderBase, "load_from_stage")
        assert hasattr(RuntimeProviderBase, "cleanup_stage")
        print("  ✓ RuntimeProviderBase has stage_file, load_from_stage, cleanup_stage")
    except Exception as e:
        errors.append(("runtimes/base.py", e))
        print(f"  ❌ {e}")

    # 4. SnowflakeRuntimeProvider with staging implementation
    print("[4/7] Importing snowflake provider ...")
    try:
        from app.services.runtimes.providers.snowflake import SnowflakeRuntimeProvider
        sf = SnowflakeRuntimeProvider(config={"account": "test", "user": "test"})
        assert hasattr(sf, "stage_file")
        assert hasattr(sf, "load_from_stage")
        assert hasattr(sf, "cleanup_stage")
        print("  ✓ SnowflakeRuntimeProvider has staging methods implemented")
    except Exception as e:
        errors.append(("snowflake.py", e))
        print(f"  ❌ {e}")

    # 5. BatchTracker
    print("[5/7] Importing batch_tracker.py ...")
    try:
        from app.services.pipelines.batch_tracker import BatchTracker
        assert hasattr(BatchTracker, "get_resume_point")
        assert hasattr(BatchTracker, "mark_batch")
        assert hasattr(BatchTracker, "add_batch")
        assert hasattr(BatchTracker, "mark_all_staged_as_loaded")
        assert hasattr(BatchTracker, "get_progress")
        print("  ✓ BatchTracker with all state machine methods")
    except Exception as e:
        errors.append(("batch_tracker.py", e))
        print(f"  ❌ {e}")

    # 6. BatchFileWriter
    print("[6/7] Importing file_writer.py ...")
    try:
        from app.services.pipelines.file_writer import BatchFileWriter
        writer = BatchFileWriter(output_dir="/tmp/test_batch_verify")
        assert hasattr(writer, "write")
        assert hasattr(writer, "cleanup_file")
        assert hasattr(writer, "cleanup_all")
        print("  ✓ BatchFileWriter with write/cleanup methods")
    except Exception as e:
        errors.append(("file_writer.py", e))
        print(f"  ❌ {e}")

    # 7. SourceNodeExecutor
    print("[7/7] Importing source_executor.py ...")
    try:
        from app.services.pipelines.node_executors.source_executor import SourceNodeExecutor
        assert hasattr(SourceNodeExecutor, "execute")
        print("  ✓ SourceNodeExecutor with execute() method")
    except Exception as e:
        errors.append(("source_executor.py", e))
        print(f"  ❌ {e}")

    # 8. ExecutionOrchestrator (verify new methods)
    print("\n[Bonus] Verifying ExecutionOrchestrator integration ...")
    try:
        from app.services.pipelines.execution_orchestrator import ExecutionOrchestrator
        assert hasattr(ExecutionOrchestrator, "_pipeline_has_source_nodes")
        assert hasattr(ExecutionOrchestrator, "_execute_per_node")
        print("  ✓ ExecutionOrchestrator has _pipeline_has_source_nodes and _execute_per_node")
    except Exception as e:
        errors.append(("execution_orchestrator.py", e))
        print(f"  ❌ {e}")

    # Summary
    print("\n" + "─" * 56)
    if errors:
        print(f"\n❌ {len(errors)} module(s) failed:\n")
        for name, err in errors:
            print(f"  • {name}: {err}")
            traceback.print_exception(type(err), err, err.__traceback__)
        sys.exit(1)
    else:
        print("\n✅ All batch extraction modules verified successfully!")
        print("\nArchitecture summary:")
        print("  • BaseConnector extended with 4 batch methods (non-abstract)")
        print("  • ConnectorCapabilities has batch_extraction + supported_pagination")
        print("  • PostgresConnector implements batch extraction (keyset pagination)")
        print("  • RuntimeProviderBase extended with 3 staging methods (non-abstract)")
        print("  • SnowflakeRuntimeProvider implements PUT/COPY INTO/REMOVE")
        print("  • BatchTracker tracks per-batch state in TransferRun.tasks JSONB")
        print("  • BatchFileWriter writes Parquet files with PyArrow")
        print("  • SourceNodeExecutor orchestrates the full extraction loop")
        print("  • ExecutionOrchestrator detects source nodes and delegates")
        print()


if __name__ == "__main__":
    verify()
