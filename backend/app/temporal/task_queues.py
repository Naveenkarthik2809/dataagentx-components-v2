"""Task queue constants for Temporal workers."""

# Pipeline extraction workflows (source → stage → load)
PIPELINE_EXTRACTION_QUEUE = "pipeline-extraction"

# Git sync workflows (auto-sync debounce → serialize → commit)
GIT_SYNC_QUEUE = "git-sync"
