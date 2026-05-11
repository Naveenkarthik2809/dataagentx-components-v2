"""
EncryptionServiceBase — abstract base class for encryption service implementations.

Defines the contract for encrypting and decrypting sensitive data.
Plug in / plug out.
"""

from abc import ABC, abstractmethod


class EncryptionServiceBase(ABC):
    """Abstract base for encryption service implementations. Plug in / plug out."""

    @abstractmethod
    def encrypt(self, plaintext: str) -> str:
        """Encrypt a plaintext string and return the ciphertext."""
        raise NotImplementedError

    @abstractmethod
    def decrypt(self, ciphertext: str) -> str:
        """Decrypt a ciphertext string and return the plaintext."""
        raise NotImplementedError
