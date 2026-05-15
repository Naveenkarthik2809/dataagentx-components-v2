"""
Fernet encryption implementation.

Moved from the original flat services/encryption.py.
"""

import base64
import hashlib

from cryptography.fernet import Fernet

from app.config.settings import settings
from ..base import EncryptionServiceBase
from ..factory import register_encryption_service


@register_encryption_service("fernet")
class FernetEncryption(EncryptionServiceBase):
    """Fernet-based symmetric encryption for API key storage."""

    @staticmethod
    def _get_fernet() -> Fernet:
        encryption_key = settings.encryption_key
        if not encryption_key:
            raise RuntimeError(
                "ENCRYPTION_KEY is not configured. "
                "Set the ENCRYPTION_KEY environment variable."
            )
        derived = hashlib.sha256(encryption_key.encode()).digest()
        fernet_key = base64.urlsafe_b64encode(derived)
        return Fernet(fernet_key)

    def encrypt(self, plaintext: str) -> str:
        fernet = self._get_fernet()
        return fernet.encrypt(plaintext.encode()).decode()

    def decrypt(self, ciphertext: str) -> str:
        fernet = self._get_fernet()
        return fernet.decrypt(ciphertext.encode()).decode()
