"""
EncryptionService — AES-256-GCM encryption for cloud credential secrets.

Uses a base64-encoded 32-byte key from the CREDENTIAL_ENCRYPTION_KEY
environment variable. Each encryption produces a random 12-byte nonce
prepended to the ciphertext, all base64-encoded for storage.
"""

import base64
import os
import secrets

from cryptography.hazmat.primitives.ciphers.aead import AESGCM


class EncryptionService:
    """AES-256-GCM encryption for credential secrets."""

    def __init__(self) -> None:
        key_b64 = os.environ.get("CREDENTIAL_ENCRYPTION_KEY")
        if not key_b64:
            raise RuntimeError(
                "CREDENTIAL_ENCRYPTION_KEY environment variable is not set"
            )
        self._key = base64.b64decode(key_b64)
        if len(self._key) != 32:
            raise RuntimeError(
                "CREDENTIAL_ENCRYPTION_KEY must be 32 bytes (base64-encoded)"
            )

    def encrypt(self, plaintext: str) -> str:
        """Encrypt plaintext → base64(nonce + ciphertext)."""
        nonce = secrets.token_bytes(12)
        aesgcm = AESGCM(self._key)
        ciphertext = aesgcm.encrypt(nonce, plaintext.encode("utf-8"), None)
        return base64.b64encode(nonce + ciphertext).decode("ascii")

    def decrypt(self, token: str) -> str:
        """Decrypt base64(nonce + ciphertext) → plaintext."""
        raw = base64.b64decode(token)
        nonce, ciphertext = raw[:12], raw[12:]
        aesgcm = AESGCM(self._key)
        return aesgcm.decrypt(nonce, ciphertext, None).decode("utf-8")
