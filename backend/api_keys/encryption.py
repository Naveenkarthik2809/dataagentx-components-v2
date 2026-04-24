import base64
import hashlib

from cryptography.fernet import Fernet
from django.conf import settings


class FernetEncryption:
    """Fernet-based symmetric encryption for API key storage."""

    @staticmethod
    def _get_fernet() -> Fernet:
        """Derive a Fernet key from the ENCRYPTION_KEY env var."""
        encryption_key = settings.ENCRYPTION_KEY
        if not encryption_key:
            raise RuntimeError(
                "ENCRYPTION_KEY is not configured. "
                "Set the ENCRYPTION_KEY environment variable."
            )
        # Derive a 32-byte key using SHA-256 and base64-encode for Fernet
        derived = hashlib.sha256(encryption_key.encode()).digest()
        fernet_key = base64.urlsafe_b64encode(derived)
        return Fernet(fernet_key)

    @staticmethod
    def encrypt(plaintext: str) -> str:
        """Encrypt a plaintext string and return the ciphertext as a string."""
        fernet = FernetEncryption._get_fernet()
        return fernet.encrypt(plaintext.encode()).decode()

    @staticmethod
    def decrypt(ciphertext: str) -> str:
        """Decrypt a ciphertext string and return the original plaintext."""
        fernet = FernetEncryption._get_fernet()
        return fernet.decrypt(ciphertext.encode()).decode()
