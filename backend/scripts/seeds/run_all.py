"""
Run all seed scripts — single command to populate catalog data.

All catalog data (connectors, node types, config schemas, code templates)
is now served from in-code factory registries. No seeds required.

System runtimes are created by admins via the API.

Usage:
    docker compose exec fastapi python /app/scripts/seeds/run_all.py
"""

import sys


def main():
    print("\n╔══════════════════════════════════════════════════════╗")
    print("║  DataAgentX — No Seeds Required                      ║")
    print("╚══════════════════════════════════════════════════════╝\n")
    print("All catalog data is now served from factory registries:")
    print("  • Connectors      → app.services.connectors.factory")
    print("  • Node Types       → app.services.pipelines.components.factory")
    print("  • Config Schemas   → app.services.pipelines.components.factory")
    print("  • Code Templates   → app.services.pipelines.components.factory")
    print()
    print("System runtimes are created via the API by admins.")
    print()
    print("✅ Nothing to seed.\n")


if __name__ == "__main__":
    main()
