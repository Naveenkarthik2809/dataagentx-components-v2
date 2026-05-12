"""
Property-based tests for CredentialEncryptor.

Tests encryption round-trip and masking behavior using Hypothesis
to generate random config dictionaries with sensitive fields.

**Validates: Requirements 14.1, 14.4**
"""

from cryptography.fernet import Fernet
from hypothesis import given, settings, assume
from hypothesis import strategies as st

from app.services.runtimes.credential_encryptor import CredentialEncryptor


# ─── Strategies ───────────────────────────────────────────────────────────────

# Strategy for non-empty string values (valid credential values)
credential_value_strategy = st.text(
    alphabet=st.characters(
        whitelist_categories=("L", "N", "P", "S", "Z"),
        blacklist_characters="\x00",
    ),
    min_size=1,
    max_size=200,
)

# Strategy for non-sensitive field keys (avoid collisions with SENSITIVE_FIELDS)
SENSITIVE_FIELDS = {"password", "private_key", "token", "secret", "passphrase"}

non_sensitive_key_strategy = st.text(
    alphabet=st.characters(
        whitelist_categories=("L", "N"),
        blacklist_characters="\x00",
    ),
    min_size=1,
    max_size=30,
).filter(lambda x: x not in SENSITIVE_FIELDS)

# Strategy for config dictionaries containing a mix of sensitive and non-sensitive fields
sensitive_key_strategy = st.sampled_from(sorted(SENSITIVE_FIELDS))


config_strategy = st.fixed_dictionaries(
    {},
    optional={
        # Sensitive fields
        "password": credential_value_strategy,
        "private_key": credential_value_strategy,
        "token": credential_value_strategy,
        "secret": credential_value_strategy,
        "passphrase": credential_value_strategy,
        # Non-sensitive fields
        "account": credential_value_strategy,
        "user": credential_value_strategy,
        "warehouse": credential_value_strategy,
        "database": credential_value_strategy,
        "schema": credential_value_strategy,
        "role": credential_value_strategy,
    },
)


# Generate a valid Fernet key for testing
TEST_KEY = Fernet.generate_key().decode()


# ─── Property 12: Credential encryption round-trip ────────────────────────────


class TestCredentialEncryptionRoundTrip:
    """
    **Validates: Requirements 14.1**

    Property 12: For any system runtime config dictionary containing sensitive
    fields, encrypting the config and then decrypting it SHALL produce a
    dictionary with values identical to the original for all fields.
    """

    @given(config=config_strategy)
    @settings(max_examples=100)
    def test_encrypt_then_decrypt_is_identity(self, config):
        """
        For any config dict, encrypt_config followed by decrypt_config
        produces the original values for all fields.
        """
        assume(len(config) > 0)

        encryptor = CredentialEncryptor(TEST_KEY)

        # Keep a copy of the original values
        original = dict(config)

        # Encrypt in-place
        encrypted = encryptor.encrypt_config(config)

        # Verify sensitive fields were actually changed
        for key in SENSITIVE_FIELDS:
            if key in original:
                assert encrypted[key] != original[key], (
                    f"Sensitive field '{key}' was not encrypted"
                )

        # Decrypt
        decrypted = encryptor.decrypt_config(encrypted)

        # Verify round-trip produces identical values
        assert decrypted == original


# ─── Property 13: Credential masking ─────────────────────────────────────────


class TestCredentialMasking:
    """
    **Validates: Requirements 14.4**

    Property 13: For any system runtime config dictionary containing sensitive
    fields, masking SHALL replace each sensitive field value with `****` if the
    original value has 4 or fewer characters, or with the last 4 characters
    prefixed by asterisks if longer. Non-sensitive fields SHALL remain unchanged.
    """

    @given(config=config_strategy)
    @settings(max_examples=100)
    def test_masking_sensitive_fields(self, config):
        """
        For any config dict, mask_config replaces sensitive field values
        according to the masking rules while leaving non-sensitive fields unchanged.
        """
        assume(len(config) > 0)

        encryptor = CredentialEncryptor(TEST_KEY)

        # Keep a copy of the original values
        original = dict(config)

        # Mask
        masked = encryptor.mask_config(config)

        # Verify each field
        for key, value in original.items():
            if key in SENSITIVE_FIELDS and value is not None:
                if len(value) <= 4:
                    assert masked[key] == "****", (
                        f"Short sensitive field '{key}' (len={len(value)}) "
                        f"should be '****', got '{masked[key]}'"
                    )
                else:
                    expected = "****" + value[-4:]
                    assert masked[key] == expected, (
                        f"Long sensitive field '{key}' (len={len(value)}) "
                        f"should be '{expected}', got '{masked[key]}'"
                    )
            else:
                assert masked[key] == value, (
                    f"Non-sensitive field '{key}' should be unchanged, "
                    f"expected '{value}', got '{masked[key]}'"
                )

    @given(config=config_strategy)
    @settings(max_examples=100)
    def test_masking_does_not_modify_original(self, config):
        """
        mask_config returns a new dict and does not modify the original config.
        """
        assume(len(config) > 0)

        encryptor = CredentialEncryptor(TEST_KEY)

        original = dict(config)
        encryptor.mask_config(config)

        # Original config should be unchanged
        assert config == original
