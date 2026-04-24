# Feature: django-migration, Property 6: Persona Cache Consistency
import uuid
import pytest
from hypothesis import given, settings as hypothesis_settings
from hypothesis import strategies as st
from hypothesis.stateful import RuleBasedStateMachine, rule, initialize

from personas.cache import PersonaCache
from personas.models import Persona


@pytest.mark.django_db(transaction=True)
class TestPersonaCacheConsistency:
    """**Validates: Requirements 10.1, 10.2, 10.3, 10.4, 10.7**"""

    def test_cache_reflects_create(self):
        """After create + invalidate, cache contains the new persona."""
        PersonaCache.invalidate()
        persona = Persona.objects.create(
            slug="test-slug",
            name="Test",
            model="gpt-4",
            created_by=uuid.uuid4(),
        )
        PersonaCache.invalidate()
        cached = PersonaCache.get(persona.id)
        assert cached is not None
        assert cached.name == "Test"

    def test_cache_reflects_update(self):
        """After update + invalidate, cache reflects updated fields."""
        PersonaCache.invalidate()
        persona = Persona.objects.create(
            slug="update-slug",
            name="Before",
            model="gpt-4",
            created_by=uuid.uuid4(),
        )
        PersonaCache.invalidate()
        persona.name = "After"
        persona.save()
        PersonaCache.invalidate()
        cached = PersonaCache.get(persona.id)
        assert cached is not None
        assert cached.name == "After"

    def test_cache_reflects_delete(self):
        """After delete + invalidate, cache no longer contains the persona."""
        PersonaCache.invalidate()
        persona = Persona.objects.create(
            slug="delete-slug",
            name="ToDelete",
            model="gpt-4",
            created_by=uuid.uuid4(),
        )
        PersonaCache.invalidate()
        persona.delete()
        PersonaCache.invalidate()
        cached = PersonaCache.get(persona.id)
        assert cached is None

    @given(names=st.lists(st.text(min_size=1, max_size=50), min_size=1, max_size=10))
    @hypothesis_settings(max_examples=50)
    def test_cache_count_matches_db_after_creates(self, names):
        """Property: after N creates + invalidate, cache length == DB count."""
        PersonaCache.invalidate()
        # Clean up any existing test personas
        Persona.objects.filter(slug__startswith="prop-test-").delete()
        PersonaCache.invalidate()

        for i, name in enumerate(names):
            Persona.objects.create(
                slug=f"prop-test-{uuid.uuid4().hex[:8]}",
                name=name,
                model="gpt-4",
                created_by=uuid.uuid4(),
            )

        PersonaCache.invalidate()
        cached_all = PersonaCache.get_all()
        db_count = Persona.objects.filter(is_active=True).count()
        assert len(cached_all) == db_count
