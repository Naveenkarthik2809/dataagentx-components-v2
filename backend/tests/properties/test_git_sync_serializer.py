"""
Property-based tests for Git Sync serialization (Properties 1-5).

Tests serializer behavior using Hypothesis to generate random entities.

**Validates: Requirements 2.2–2.8, 3.6**
"""

import uuid

import yaml
from hypothesis import given, settings, assume
from hypothesis import strategies as st

from app.services.git_sync.serializers.base import BaseSerializer
from app.services.git_sync.serializers import (
    PipelineSerializer,
    AgentSerializer,
    SemanticModelSerializer,
    DomainModelSerializer,
    PolicySerializer,
    ContractSerializer,
    ConnectionSerializer,
)


# ─── Strategies ───────────────────────────────────────────────────────────────

name_strategy = st.text(
    alphabet=st.characters(whitelist_categories=("L", "N", "Zs")),
    min_size=1,
    max_size=50,
).filter(lambda x: x.strip())

description_strategy = st.one_of(st.none(), st.text(min_size=0, max_size=200))

status_strategy = st.sampled_from(["active", "draft", "paused", "inactive"])

sql_code_strategy = st.text(
    alphabet=st.characters(whitelist_categories=("L", "N", "P", "Zs")),
    min_size=1,
    max_size=500,
).map(lambda x: f"SELECT {x}")

python_code_strategy = st.text(
    alphabet=st.characters(whitelist_categories=("L", "N", "P", "Zs")),
    min_size=1,
    max_size=500,
).map(lambda x: f"def transform():\n    return {repr(x)}")

pipeline_entity_strategy = st.fixed_dictionaries({
    "id": st.uuids(),
    "name": name_strategy,
    "description": description_strategy,
    "status": status_strategy,
    "environment": st.sampled_from(["DEV", "STAGING", "PROD"]),
    "pipeline_type": st.sampled_from(["orchestration", "transformation"]),
    "schedule": st.one_of(st.none(), st.just("0 2 * * *")),
    "drafts": st.just([]),
})

pipeline_with_code_strategy = st.fixed_dictionaries({
    "id": st.uuids(),
    "name": name_strategy,
    "description": description_strategy,
    "status": status_strategy,
    "environment": st.sampled_from(["DEV", "STAGING", "PROD"]),
    "pipeline_type": st.just("orchestration"),
    "schedule": st.none(),
    "drafts": st.just([{
        "nodes": [
            {"id": "node-1", "language": "sql", "code": "SELECT 1"},
            {"id": "node-2", "language": "python", "code": "x = 1"},
        ]
    }]),
})

agent_entity_strategy = st.fixed_dictionaries({
    "id": st.uuids(),
    "name": name_strategy,
    "description": description_strategy,
    "model_name": st.just("gpt-4"),
    "model_provider": st.just("openai"),
    "status": st.sampled_from(["active", "inactive"]),
    "config": st.just({}),
    "prompts": st.lists(
        st.fixed_dictionaries({"name": name_strategy, "content": st.text(min_size=1, max_size=100)}),
        min_size=0, max_size=3,
    ),
    "tools": st.just([]),
    "rag_contexts": st.just([]),
    "tool_ids": st.just([]),
    "prompt_ids": st.just([]),
})

# Entity with sensitive fields
entity_with_secrets_strategy = st.fixed_dictionaries({
    "id": st.uuids(),
    "name": name_strategy,
    "description": description_strategy,
    "status": st.just("active"),
    "scope": st.just("workspace"),
    "rules": st.just([]),
    # Sensitive fields that should be excluded — use distinct prefix to avoid
    # false positive matches with non-secret fields like name/status
    "api_key": st.text(min_size=5, max_size=50).map(lambda x: f"SECRET_API_{x}"),
    "auth_token": st.text(min_size=5, max_size=50).map(lambda x: f"SECRET_TOK_{x}"),
    "db_password": st.text(min_size=5, max_size=50).map(lambda x: f"SECRET_PWD_{x}"),
    "auth_config": st.just({"secret": "HIDDEN_AUTH_VALUE_XYZ"}),
    "some_secret": st.text(min_size=5, max_size=50).map(lambda x: f"SECRET_SEC_{x}"),
})


# ─── Property 1: Serialization produces valid output ─────────────────────────


class TestSerializationRoundTrip:
    """
    Property 1: Serialization Round-Trip

    For any valid Syncable_Entity, serializing it SHALL produce files containing
    the entity's non-secret fields.

    **Validates: Requirements 2.5, 3.6**
    """

    @given(entity=pipeline_entity_strategy)
    @settings(max_examples=100)
    def test_pipeline_serialization_preserves_name(self, entity):
        """Serialized pipeline YAML contains the original name."""
        serializer = PipelineSerializer()
        result = serializer.serialize(entity, path_prefix="")

        # Parse the metadata YAML
        metadata_file = next(f for f in result.files if f.extension == ".yaml")
        parsed = yaml.safe_load(metadata_file.content)

        assert parsed["name"] == entity["name"]
        assert parsed["kind"] == "pipeline"

    @given(entity=agent_entity_strategy)
    @settings(max_examples=100)
    def test_agent_serialization_preserves_name(self, entity):
        """Serialized agent YAML contains the original name."""
        serializer = AgentSerializer()
        result = serializer.serialize(entity, path_prefix="")

        metadata_file = next(f for f in result.files if f.extension == ".yaml")
        parsed = yaml.safe_load(metadata_file.content)

        assert parsed["name"] == entity["name"]
        assert parsed["kind"] == "agent"


# ─── Property 2: Sensitive Field Exclusion ────────────────────────────────────


class TestSensitiveFieldExclusion:
    """
    Property 2: Sensitive Field Exclusion

    For any entity containing sensitive fields, the serialized output SHALL NOT
    contain those field values.

    **Validates: Requirements 2.4, 2.8, 14.1, 14.7**
    """

    @given(entity=entity_with_secrets_strategy)
    @settings(max_examples=100)
    def test_sensitive_fields_excluded_from_output(self, entity):
        """Sensitive fields are not present in serialized YAML."""
        serializer = PolicySerializer()
        result = serializer.serialize(entity, path_prefix="")

        # Check all file contents for sensitive values
        for f in result.files:
            assert entity["api_key"] not in f.content
            assert entity["auth_token"] not in f.content
            assert entity["db_password"] not in f.content
            assert entity["some_secret"] not in f.content
            assert "HIDDEN_AUTH_VALUE_XYZ" not in f.content


# ─── Property 3: YAML Structural Validity ────────────────────────────────────


class TestYAMLValidity:
    """
    Property 3: YAML Structural Validity

    For any entity, the serialized YAML SHALL be parseable and contain a 'kind' field.

    **Validates: Requirements 2.2, 2.7**
    """

    @given(entity=pipeline_entity_strategy)
    @settings(max_examples=100)
    def test_serialized_yaml_is_parseable(self, entity):
        """Serialized output is valid YAML with 'kind' field."""
        serializer = PipelineSerializer()
        result = serializer.serialize(entity, path_prefix="")

        metadata_file = next(f for f in result.files if f.extension == ".yaml")
        parsed = yaml.safe_load(metadata_file.content)

        assert isinstance(parsed, dict)
        assert "kind" in parsed
        assert parsed["kind"] == "pipeline"


# ─── Property 4: File Organization Determinism ───────────────────────────────


class TestFileOrganization:
    """
    Property 4: File Organization Determinism

    For any entity with a given name, the file path SHALL be deterministic.

    **Validates: Requirements 2.3**
    """

    @given(entity=pipeline_entity_strategy)
    @settings(max_examples=100)
    def test_same_name_produces_same_path(self, entity):
        """Same entity name always produces the same file path."""
        serializer = PipelineSerializer()

        result1 = serializer.serialize(entity, path_prefix="dataagentx")
        result2 = serializer.serialize(entity, path_prefix="dataagentx")

        assert result1.files[0].relative_path == result2.files[0].relative_path
        assert "pipelines/" in result1.files[0].relative_path

    @given(entity=pipeline_entity_strategy)
    @settings(max_examples=100)
    def test_slug_is_valid(self, entity):
        """Entity slug is lowercase alphanumeric with hyphens, 1-128 chars."""
        serializer = PipelineSerializer()
        slug = serializer._slugify(entity["name"])

        assert len(slug) >= 1
        assert len(slug) <= 128
        assert all(c.isalnum() or c == "-" for c in slug)
        assert slug == slug.lower()


# ─── Property 5: Native Code File Separation ─────────────────────────────────


class TestCodeFileSeparation:
    """
    Property 5: Native Code File Separation

    For entities with native code, the code SHALL be stored in separate files.

    **Validates: Requirements 2.6**
    """

    @given(entity=pipeline_with_code_strategy)
    @settings(max_examples=50)
    def test_code_stored_in_separate_files(self, entity):
        """SQL and Python code stored as separate .sql/.py files."""
        serializer = PipelineSerializer()
        result = serializer.serialize(entity, path_prefix="")

        # Should have metadata.yaml + at least 2 code files
        extensions = [f.extension for f in result.files]
        assert ".yaml" in extensions

        # If entity has code nodes, there should be .sql and .py files
        if entity["drafts"] and entity["drafts"][0].get("nodes"):
            sql_files = [f for f in result.files if f.extension == ".sql"]
            py_files = [f for f in result.files if f.extension == ".py"]
            assert len(sql_files) >= 1
            assert len(py_files) >= 1
