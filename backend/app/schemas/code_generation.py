"""
Code generation schemas — request/response for the template engine endpoint.
"""

from typing import Any, Literal

from pydantic import BaseModel, Field


class CodeGenerationRequest(BaseModel):
    """Input for generating code from a node configuration."""

    node_type: str
    node_label: str
    config: dict[str, Any] = Field(default_factory=dict)
    pipeline_variables: dict[str, str] = Field(default_factory=dict)


class LanguageMapResponse(BaseModel):
    """Generated code in all 5 supported languages."""

    sql: str
    python: str
    yaml: str
    json: str
    snowsql: str


class ParseBusinessRuleSQLRequest(BaseModel):
    """Input for parsing arbitrary SQL into a BusinessRulesConfig."""

    sql: str
    dialect: str = "postgres"


class ParseBusinessRuleSQLResponse(BaseModel):
    """Result of parsing SQL into BusinessRulesConfig."""

    status: Literal["ok", "partial", "unparseable"]
    config: dict[str, Any] = Field(default_factory=dict)
    parsed_count: int = 0
    warnings: list[str] = Field(default_factory=list)
    errors: list[str] = Field(default_factory=list)
