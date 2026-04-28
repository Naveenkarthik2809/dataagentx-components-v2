import base64
import hashlib

from cryptography.fernet import Fernet

from app.config.settings import settings


class FernetEncryption:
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

    @staticmethod
    def encrypt(plaintext: str) -> str:
        fernet = FernetEncryption._get_fernet()
        return fernet.encrypt(plaintext.encode()).decode()

    @staticmethod
    def decrypt(ciphertext: str) -> str:
        fernet = FernetEncryption._get_fernet()
        return fernet.decrypt(ciphertext.encode()).decode()
