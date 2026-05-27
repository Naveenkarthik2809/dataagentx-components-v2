"""
Language Executor Registry — factory pattern for multi-language code execution.

Each language executor knows HOW to run code in a specific language.
Runtime providers know WHERE to run it (Snowflake, Databricks, etc.)
They compose via the provider interface.

Usage:
    from app.pipeline.language_executors import get_language_executor

    executor = get_language_executor("python_snowpark")
    result = executor.execute(code, runtime_provider, context)

Registration:
    @register_language_executor("my_language")
    class MyExecutor(BaseLanguageExecutor):
        languages = ["my_language", "my_alias"]
        ...
"""
from __future__ import annotations

from abc import ABC, abstractmethod
from typing import Any


class BaseLanguageExecutor(ABC):
    """
    Base class for language-specific code execution.

    Subclasses implement execute() for their language and register
    via the @register_language_executor decorator.
    """

    # Which language identifiers this executor handles (primary + aliases)
    languages: list[str] = []

    @abstractmethod
    def execute(
        self,
        code: str,
        runtime_provider: Any,
        context: dict[str, Any],
    ) -> dict[str, Any]:
        """
        Execute code in this language on the given runtime.

        Args:
            code: The user's code string.
            runtime_provider: The active runtime provider instance (session already created).
            context: Execution context dict with keys:
                - node_id: str — unique node identifier
                - node_name: str — human-readable node name
                - source_table: str — upstream table reference (may be empty)
                - target_table: str — where to write results (may be empty)
                - write_mode: str — "overwrite" | "append"
                - variables: dict — pipeline variables
                - is_dry_run: bool — whether this is a dry run
                - output_var: str — variable name to capture from locals
                - post_processing: dict — scalar/grid variable definitions

        Returns:
            dict with at minimum:
                - status: "success" | "failed"
                - node_id: str
            Optional keys depending on language:
                - query_ids: dict (SQL)
                - rows_written: int (DataFrame writes)
                - output: Any (sandboxed Python)
                - variable_results: dict (post-processing)
                - error: str (on failure)
        """
        ...

    def validate(self, code: str) -> dict[str, Any]:
        """
        Optional: validate code without executing (syntax check).

        Returns:
            dict with: valid (bool), error (str, optional)
        """
        return {"valid": True}


# ── Registry ─────────────────────────────────────────────────────────────────

LANGUAGE_EXECUTOR_REGISTRY: dict[str, type[BaseLanguageExecutor]] = {}


def register_language_executor(*languages: str):
    """
    Decorator for auto-registration of language executors.

    Usage:
        @register_language_executor("sql", "snowsql")
        class SqlExecutor(BaseLanguageExecutor):
            ...
    """
    def wrapper(cls: type[BaseLanguageExecutor]):
        for lang in languages:
            LANGUAGE_EXECUTOR_REGISTRY[lang] = cls
        # Also register any additional aliases from cls.languages
        for lang in getattr(cls, "languages", []):
            if lang not in LANGUAGE_EXECUTOR_REGISTRY:
                LANGUAGE_EXECUTOR_REGISTRY[lang] = cls
        return cls
    return wrapper


def get_language_executor(language: str) -> BaseLanguageExecutor:
    """
    Factory — instantiate the appropriate executor for a language.

    Args:
        language: Language identifier (e.g., "sql", "python_snowpark", "java")

    Returns:
        An instance of the registered executor class.

    Raises:
        ValueError: If no executor is registered for the given language.
    """
    cls = LANGUAGE_EXECUTOR_REGISTRY.get(language)
    if not cls:
        known = ", ".join(sorted(LANGUAGE_EXECUTOR_REGISTRY.keys())) or "None registered"
        raise ValueError(
            f"Language executor for '{language}' not registered. Known: {known}"
        )
    return cls()


def list_supported_languages() -> list[str]:
    """Return all registered language identifiers."""
    return sorted(LANGUAGE_EXECUTOR_REGISTRY.keys())


# Import executor modules to trigger registration
from app.pipeline.language_executors.sql_executor import *  # noqa: F401, F403, E402
from app.pipeline.language_executors.dataframe_python_executor import *  # noqa: F401, F403, E402
from app.pipeline.language_executors.sandboxed_python_executor import *  # noqa: F401, F403, E402
from app.pipeline.language_executors.jvm_executor import *  # noqa: F401, F403, E402
