"""
ErrorClassifier — maps runtime exceptions to error categories.

Classifies errors as 'transient', 'permanent', or 'timeout' based on
Snowflake error codes extracted from the exception. Unrecognized error
codes default to 'transient' to allow retry attempts.
"""

import re


class ErrorClassifier:
    """Maps runtime exceptions to error categories."""

    TRANSIENT_CODES = {"000625", "000606", "002043"}  # warehouse suspended, etc.
    PERMANENT_CODES = {"002003", "001003", "002014"}  # syntax, permission, not found
    TIMEOUT_CODES = {"000604"}  # query timeout

    def classify(self, error: Exception) -> str:
        """Classify an error as 'transient', 'permanent', or 'timeout'.

        Extracts the error code from the exception and maps it to a category.
        Defaults to 'transient' for unrecognized codes.

        Args:
            error: The exception to classify.

        Returns:
            One of 'transient', 'permanent', or 'timeout'.
        """
        code = self._extract_error_code(error)

        if code in self.PERMANENT_CODES:
            return "permanent"
        if code in self.TIMEOUT_CODES:
            return "timeout"
        # Default to transient (covers known transient codes and unrecognized codes)
        return "transient"

    def _extract_error_code(self, error: Exception) -> str:
        """Extract a Snowflake-style error code from an exception.

        Looks for a numeric 'errno' attribute first (common in Snowflake SDK errors),
        then falls back to parsing the error message string for a 6-digit code pattern.

        Args:
            error: The exception to extract the code from.

        Returns:
            A zero-padded 6-digit error code string, or empty string if not found.
        """
        # Check for errno attribute (Snowflake connector errors)
        errno = getattr(error, "errno", None)
        if errno is not None:
            try:
                return str(int(errno)).zfill(6)
            except (ValueError, TypeError):
                pass

        # Check for msg attribute with embedded code (Snowflake errors often have this)
        msg = getattr(error, "msg", None) or str(error)

        # Look for 6-digit numeric code pattern in the message
        match = re.search(r"\b(\d{6})\b", msg)
        if match:
            return match.group(1)

        return ""
