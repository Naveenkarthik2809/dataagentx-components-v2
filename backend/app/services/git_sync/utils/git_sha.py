"""
Git SHA utility — compute Git blob SHA-1 for content comparison.

Git computes blob SHA as: SHA1("blob {size}\0{content}")
This allows comparing local file content against remote tree SHAs
without fetching the actual remote file content.
"""

import hashlib


def compute_git_blob_sha(content: str) -> str:
    """Compute the Git blob SHA-1 for a given file content string.

    Git's blob hash format: SHA1(b"blob {byte_length}\\x00{content_bytes}")

    Args:
        content: The file content as a string.

    Returns:
        40-character hex SHA-1 hash matching what Git stores in the tree.
    """
    content_bytes = content.encode("utf-8")
    header = f"blob {len(content_bytes)}\x00".encode("utf-8")
    return hashlib.sha1(header + content_bytes).hexdigest()
