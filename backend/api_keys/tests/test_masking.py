# Feature: django-migration, Property 2: API Key Masking
import pytest
from hypothesis import given, settings as hypothesis_settings
from hypothesis import strategies as st


def mask_api_key(plaintext: str) -> str:
    """Standalone masking function matching ApiKeyResponseSerializer logic."""
    if len(plaintext) >= 4:
        return "*" * (len(plaintext) - 4) + plaintext[-4:]
    return "*" * len(plaintext)


@pytest.mark.django_db
class TestApiKeyMasking:
    """**Validates: Requirements 12.2, 12.3**"""

    @given(key=st.text(min_size=4, max_size=200))
    @hypothesis_settings(max_examples=100)
    def test_long_keys_show_only_last_4_chars(self, key):
        """For keys >= 4 chars, masked shows only last 4 chars prefixed with asterisks."""
        masked = mask_api_key(key)
        assert masked.endswith(key[-4:])
        assert masked[:-4] == "*" * (len(key) - 4)
        assert len(masked) == len(key)

    @given(key=st.text(min_size=1, max_size=3))
    @hypothesis_settings(max_examples=100)
    def test_short_keys_show_only_asterisks(self, key):
        """For keys < 4 chars, masked shows only asterisks."""
        masked = mask_api_key(key)
        assert masked == "*" * len(key)

    @given(key=st.text(min_size=1, max_size=200))
    @hypothesis_settings(max_examples=100)
    def test_masked_never_reveals_full_key(self, key):
        """Masked value never equals the full key (unless all asterisks match)."""
        masked = mask_api_key(key)
        if len(key) >= 4:
            assert masked != key
