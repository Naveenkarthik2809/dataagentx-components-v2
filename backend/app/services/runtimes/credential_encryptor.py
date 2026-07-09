"""
CredentialEncryptor — encrypts, decrypts, and masks sensitive fields in runtime configs.

Uses Fernet symmetric encryption to protect credential values at rest.
Sensitive fields are identified by key name and processed accordingly.
"""

from cryptography.fernet import Fernet


class CredentialEncryptor:
    """Encrypts/decrypts sensitive fields in runtime configs."""

    SENSITIVE_FIELDS = {"password", "private_key", "token", "secret", "passphrase"}

    def __init__(self, encryption_key: str):
        self._fernet = Fernet(encryption_key.encode())

    def encrypt_config(self, config: dict) -> dict:
        """Encrypt sensitive fields in-place and return the config."""
        for key in config:
            if key in self.SENSITIVE_FIELDS and config[key] is not None:
                plaintext = config[key]
                config[key] = self._fernet.encrypt(plaintext.encode()).decode()
        return config

    def decrypt_config(self, config: dict) -> dict:
        """Decrypt sensitive fields and return the config."""
        for key in config:
            if key in self.SENSITIVE_FIELDS and config[key] is not None:
                ciphertext = config[key]
                config[key] = self._fernet.decrypt(ciphertext.encode()).decode()
        return config

    def mask_config(self, config: dict) -> dict:
        """Mask sensitive fields for API responses.

        Values with 4 or fewer characters are replaced with '****'.
        Values with more than 4 characters show '****' followed by the last 4 characters.
        Non-sensitive fields remain unchanged.
        """
        masked = {}
        for key, value in config.items():
            if key in self.SENSITIVE_FIELDS and value is not None:
                if len(value) <= 4:
                    masked[key] = "****"
                else:
                    masked[key] = "****" + value[-4:]
            else:
                masked[key] = value
        return masked
