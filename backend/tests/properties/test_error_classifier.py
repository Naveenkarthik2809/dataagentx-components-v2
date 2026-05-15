"""
Property-based tests for ErrorClassifier.

Tests error classification completeness using Hypothesis to generate
random exceptions with various error codes and verify correct categorization.

**Validates: Requirements 17.1, 17.8, 17.10**
"""

from hypothesis import given, settings
from hypothesis import strategies as st

from app.services.runtimes.error_classifier import ErrorClassifier


# ─── Strategies ───────────────────────────────────────────────────────────────

TRANSIENT_CODES = {"000625", "000606", "002043"}
PERMANENT_CODES = {"002003", "001003", "002014"}
TIMEOUT_CODES = {"000604"}
ALL_KNOWN_CODES = TRANSIENT_CODES | PERMANENT_CODES | TIMEOUT_CODES

# Strategy for transient error codes
transient_code_strategy = st.sampled_from(sorted(TRANSIENT_CODES))

# Strategy for permanent error codes
permanent_code_strategy = st.sampled_from(sorted(PERMANENT_CODES))

# Strategy for timeout error codes
timeout_code_strategy = st.sampled_from(sorted(TIMEOUT_CODES))

# Strategy for unrecognized 6-digit codes (not in any known set)
unrecognized_code_strategy = st.text(
    alphabet="0123456789",
    min_size=6,
    max_size=6,
).filter(lambda c: c not in ALL_KNOWN_CODES)

# Strategy for arbitrary exceptions (no recognizable code)
arbitrary_message_strategy = st.text(
    alphabet=st.characters(
        whitelist_categories=("L", "P", "Z"),
        blacklist_characters="\x00",
    ),
    min_size=0,
    max_size=100,
).filter(lambda m: not any(c in m for c in ALL_KNOWN_CODES))


# ─── Helper to create exceptions with errno ──────────────────────────────────


class SnowflakeStyleError(Exception):
    """Simulates a Snowflake SDK error with an errno attribute."""

    def __init__(self, errno: int, msg: str = ""):
        self.errno = errno
        self.msg = msg
        super().__init__(msg or f"Error {errno}")


class MessageOnlyError(Exception):
    """An exception with an error code embedded in the message."""

    def __init__(self, code: str, msg: str = ""):
        full_msg = msg or f"Snowflake error {code}: something went wrong"
        super().__init__(full_msg)


# ─── Property 4: Error classification completeness ───────────────────────────


class TestErrorClassificationCompleteness:
    """
    **Validates: Requirements 17.1, 17.8, 17.10**

    Property 4: For any exception passed to classify, the return value SHALL
    always be one of exactly three strings: transient, permanent, or timeout.
    Furthermore, for any Snowflake error code in the known transient set the
    result SHALL be transient, for any code in the known permanent set the
    result SHALL be permanent, for any code in the timeout set the result SHALL
    be timeout, and for any unrecognized error code the result SHALL default
    to transient.
    """

    @given(code=transient_code_strategy)
    @settings(max_examples=100)
    def test_transient_codes_classify_as_transient(self, code):
        """Known transient error codes are classified as 'transient'."""
        classifier = ErrorClassifier()
        error = SnowflakeStyleError(errno=int(code))
        result = classifier.classify(error)
        assert result == "transient", (
            f"Code {code} should be 'transient', got '{result}'"
        )

    @given(code=permanent_code_strategy)
    @settings(max_examples=100)
    def test_permanent_codes_classify_as_permanent(self, code):
        """Known permanent error codes are classified as 'permanent'."""
        classifier = ErrorClassifier()
        error = SnowflakeStyleError(errno=int(code))
        result = classifier.classify(error)
        assert result == "permanent", (
            f"Code {code} should be 'permanent', got '{result}'"
        )

    @given(code=timeout_code_strategy)
    @settings(max_examples=100)
    def test_timeout_codes_classify_as_timeout(self, code):
        """Known timeout error codes are classified as 'timeout'."""
        classifier = ErrorClassifier()
        error = SnowflakeStyleError(errno=int(code))
        result = classifier.classify(error)
        assert result == "timeout", (
            f"Code {code} should be 'timeout', got '{result}'"
        )

    @given(code=unrecognized_code_strategy)
    @settings(max_examples=100)
    def test_unrecognized_codes_default_to_transient(self, code):
        """Unrecognized error codes default to 'transient'."""
        classifier = ErrorClassifier()
        error = SnowflakeStyleError(errno=int(code))
        result = classifier.classify(error)
        assert result == "transient", (
            f"Unrecognized code {code} should default to 'transient', got '{result}'"
        )

    @given(msg=arbitrary_message_strategy)
    @settings(max_examples=100)
    def test_no_code_defaults_to_transient(self, msg):
        """Exceptions with no recognizable code default to 'transient'."""
        classifier = ErrorClassifier()
        error = Exception(msg)
        result = classifier.classify(error)
        assert result == "transient", (
            f"Exception with no code should default to 'transient', got '{result}'"
        )

    @given(code=st.sampled_from(sorted(ALL_KNOWN_CODES)))
    @settings(max_examples=100)
    def test_result_always_in_valid_set(self, code):
        """The classify method always returns one of the three valid categories."""
        classifier = ErrorClassifier()
        error = SnowflakeStyleError(errno=int(code))
        result = classifier.classify(error)
        assert result in {"transient", "permanent", "timeout"}, (
            f"Result '{result}' is not a valid error category"
        )

    @given(code=transient_code_strategy)
    @settings(max_examples=100)
    def test_transient_codes_via_message(self, code):
        """Transient codes embedded in message are classified as 'transient'."""
        classifier = ErrorClassifier()
        error = MessageOnlyError(code=code)
        result = classifier.classify(error)
        assert result == "transient", (
            f"Code {code} in message should be 'transient', got '{result}'"
        )

    @given(code=permanent_code_strategy)
    @settings(max_examples=100)
    def test_permanent_codes_via_message(self, code):
        """Permanent codes embedded in message are classified as 'permanent'."""
        classifier = ErrorClassifier()
        error = MessageOnlyError(code=code)
        result = classifier.classify(error)
        assert result == "permanent", (
            f"Code {code} in message should be 'permanent', got '{result}'"
        )

    @given(code=timeout_code_strategy)
    @settings(max_examples=100)
    def test_timeout_codes_via_message(self, code):
        """Timeout codes embedded in message are classified as 'timeout'."""
        classifier = ErrorClassifier()
        error = MessageOnlyError(code=code)
        result = classifier.classify(error)
        assert result == "timeout", (
            f"Code {code} in message should be 'timeout', got '{result}'"
        )
