from django.apps import AppConfig


class EnginesConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "engines"

    def ready(self):
        """Register all engine providers with ProviderRegistry on app startup."""
        from core.providers.base import ProviderRegistry
        from engines.pandas_engine import PandasEngineProvider
        from engines.duckdb_engine import DuckDBEngineProvider
        from engines.polars_engine import PolarsEngineProvider
        from engines.spark_engine import SparkEngineProvider

        ProviderRegistry.register("runtime_engine", "pandas", PandasEngineProvider)
        ProviderRegistry.register("runtime_engine", "duckdb", DuckDBEngineProvider)
        ProviderRegistry.register("runtime_engine", "polars", PolarsEngineProvider)
        ProviderRegistry.register("runtime_engine", "spark", SparkEngineProvider)
