"""
Unit tests for the EncryptionService (AES-256-GCM).
"""

import base64
import os
import secrets

import pytest


@pytest.fixture(autouse=True)
def set_encryption_key(monkeypatch):
    """Set a valid 32-byte base64-encoded key for tests."""
    key = secrets.token_bytes(32)
    monkeypatch.setenv("CREDENTIAL_ENCRYPTION_KEY", base64.b64encode(key).decode())


def test_encrypt_decrypt_round_trip():
    """encrypt then decrypt returns original plaintext."""
    from app.services.encryption_service import EncryptionService

    svc = EncryptionService()
    plaintext = "my-super-secret-access-key-12345"
    token = svc.encrypt(plaintext)
    assert svc.decrypt(token) == plaintext


def test_encrypt_produces_base64_string():
    """encrypt returns a valid base64-encoded string."""
    from app.services.encryption_service import EncryptionService

    svc = EncryptionService()
    token = svc.encrypt("hello")
    # Should not raise
    raw = base64.b64decode(token)
    # nonce (12) + ciphertext (at least len(plaintext) + 16 tag)
    assert len(raw) >= 12 + 5 + 16


def test_encrypt_produces_unique_tokens():
    """Each call to encrypt produces a different token (random nonce)."""
    from app.services.encryption_service import EncryptionService

    svc = EncryptionService()
    t1 = svc.encrypt("same-input")
    t2 = svc.encrypt("same-input")
    assert t1 != t2


def test_decrypt_with_wrong_key_fails(monkeypatch):
    """Decrypting with a different key raises an error."""
    from app.services.encryption_service import EncryptionService

    svc = EncryptionService()
    token = svc.encrypt("secret")

    # Change the key
    new_key = secrets.token_bytes(32)
    monkeypatch.setenv("CREDENTIAL_ENCRYPTION_KEY", base64.b64encode(new_key).decode())
    svc2 = EncryptionService()

    with pytest.raises(Exception):
        svc2.decrypt(token)


def test_missing_env_var_raises(monkeypatch):
    """RuntimeError raised when CREDENTIAL_ENCRYPTION_KEY is not set."""
    monkeypatch.delenv("CREDENTIAL_ENCRYPTION_KEY", raising=False)

    from app.services.encryption_service import EncryptionService

    with pytest.raises(RuntimeError, match="not set"):
        EncryptionService()


def test_invalid_key_length_raises(monkeypatch):
    """RuntimeError raised when key is not 32 bytes."""
    bad_key = base64.b64encode(b"short-key").decode()
    monkeypatch.setenv("CREDENTIAL_ENCRYPTION_KEY", bad_key)

    from app.services.encryption_service import EncryptionService

    with pytest.raises(RuntimeError, match="32 bytes"):
        EncryptionService()


def test_empty_string_encrypt_decrypt():
    """Empty string can be encrypted and decrypted."""
    from app.services.encryption_service import EncryptionService

    svc = EncryptionService()
    token = svc.encrypt("")
    assert svc.decrypt(token) == ""


def test_unicode_encrypt_decrypt():
    """Unicode strings are handled correctly."""
    from app.services.encryption_service import EncryptionService

    svc = EncryptionService()
    plaintext = "日本語テスト 🔐 émojis"
    token = svc.encrypt(plaintext)
    assert svc.decrypt(token) == plaintext
