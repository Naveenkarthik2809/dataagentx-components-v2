import pytest
from unittest.mock import patch

from hypothesis import given, settings as hypothesis_settings
from hypothesis import strategies as st

from api_keys.encryption import FernetEncryption


@pytest.fixture(autouse=True)
def set_encryption_key(settings):
    """Ensure ENCRYPTION_KEY is set for all tests."""
    settings.ENCRYPTION_KEY = "test-secret-key-for-unit-tests"


class TestFernetEncryption:
    def test_encrypt_returns_string(self):
        result = FernetEncryption.encrypt("my-api-key")
        assert isinstance(result, str)

    def test_decrypt_returns_original(self):
        original = "sk-abc123xyz"
        encrypted = FernetEncryption.encrypt(original)
        decrypted = FernetEncryption.decrypt(encrypted)
        assert decrypted == original

    def test_encrypt_produces_different_ciphertext_than_plaintext(self):
        plaintext = "my-secret-key"
        encrypted = FernetEncryption.encrypt(plaintext)
        assert encrypted != plaintext

    def test_missing_encryption_key_raises_runtime_error(self, settings):
        settings.ENCRYPTION_KEY = ""
        with pytest.raises(RuntimeError, match="ENCRYPTION_KEY is not configured"):
            FernetEncryption.encrypt("test")

    def test_missing_encryption_key_on_decrypt_raises_runtime_error(self, settings):
        settings.ENCRYPTION_KEY = ""
        with pytest.raises(RuntimeError, match="ENCRYPTION_KEY is not configured"):
            FernetEncryption.decrypt("some-ciphertext")

    def test_different_keys_produce_different_ciphertexts(self, settings):
        settings.ENCRYPTION_KEY = "key-one"
        enc1 = FernetEncryption.encrypt("test")

        settings.ENCRYPTION_KEY = "key-two"
        enc2 = FernetEncryption.encrypt("test")

        assert enc1 != enc2

    def test_wrong_key_cannot_decrypt(self, settings):
        settings.ENCRYPTION_KEY = "correct-key"
        encrypted = FernetEncryption.encrypt("secret")

        settings.ENCRYPTION_KEY = "wrong-key"
        with pytest.raises(Exception):
            FernetEncryption.decrypt(encrypted)


# Feature: django-migration, Property 1: Fernet Encryption Round-Trip
@pytest.mark.django_db
class TestFernetEncryptionRoundTrip:
    """**Validates: Requirements 12.7**"""

    @given(plaintext=st.text(min_size=1))
    @hypothesis_settings(max_examples=100)
    def test_encrypt_decrypt_round_trip(self, plaintext, settings):
        """Property 1: For any non-empty string, decrypt(encrypt(s)) == s."""
        settings.ENCRYPTION_KEY = "test-encryption-key-for-property-tests"
        ciphertext = FernetEncryption.encrypt(plaintext)
        decrypted = FernetEncryption.decrypt(ciphertext)
        assert decrypted == plaintext
