# core/observability/manager.py
from core.providers.base import ProviderRegistry
from core.observability.providers import MetricsProvider, LogProvider, TraceProvider


class ObservabilityManager:
    """Composite manager holding metrics, log, and trace providers."""

    def __init__(self, metrics: MetricsProvider, logs: LogProvider, traces: TraceProvider):
        self.metrics = metrics
        self.logs = logs
        self.traces = traces

    @classmethod
    def from_config(cls, config: dict) -> "ObservabilityManager":
        metrics = ProviderRegistry.resolve("metrics", config.get("metrics", {}))
        logs = ProviderRegistry.resolve("logs", config.get("logs", {}))
        traces = ProviderRegistry.resolve("traces", config.get("traces", {}))
        return cls(metrics, logs, traces)

    def health_check(self) -> dict[str, bool]:
        return {
            "metrics": self.metrics.health_check(),
            "logs": self.logs.health_check(),
            "traces": self.traces.health_check(),
        }
