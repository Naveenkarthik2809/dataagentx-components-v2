# Agents URL patterns
from django.urls import path

from agents.views import AgentRunView

urlpatterns = [
    path("agents/run", AgentRunView.as_view(), name="agent-run"),
]
