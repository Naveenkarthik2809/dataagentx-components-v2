import uuid
from datetime import datetime

from sqlalchemy import Column, DateTime, ForeignKey, Index, Integer, Interval, Text, UniqueConstraint
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.sql.expression import text as sa_text

from app.models.base import Base


class Job(Base):
    __tablename__ = "jobs"
    __table_args__ = (
        Index("idx_jobs_status", "status"),
        Index("idx_jobs_flow", "flow_id"),
        Index("idx_jobs_workspace", "workspace_id"),
        Index("idx_jobs_ingestion_consumes", sa_text("(ingestion_config->'consumes')"), postgresql_using="gin"),
    )

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), ForeignKey("user_profiles.id", ondelete="CASCADE"), nullable=False)
    workspace_id = Column(UUID(as_uuid=True), ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    name = Column(Text, nullable=False)
    type = Column(Text, nullable=False)           # etl | elt | ingestion | automation_job
    flow_id = Column(Text, nullable=True)         # logical grouping, not FK
    source_id = Column(UUID(as_uuid=True), ForeignKey("data_sources.id", ondelete="SET NULL"), nullable=True)
    destination_id = Column(UUID(as_uuid=True), ForeignKey("data_sources.id", ondelete="SET NULL"), nullable=True)
    source_config = Column(JSONB, nullable=True)
    destination_config = Column(JSONB, nullable=True)
    ingestion_config = Column(JSONB, nullable=False, default=dict)
    config = Column(JSONB, nullable=True)
    dag_path = Column(Text, nullable=False)
    schedule = Column(Text, nullable=True)        # cron expression or 'manual'
    status = Column(Text, nullable=False, default="inactive")   # inactive | active | paused
    last_run_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow, onupdate=datetime.utcnow)

    logs = relationship("JobLog", back_populates="job", cascade="all, delete-orphan")


from sqlalchemy.orm import relationship  # noqa: E402


class JobLog(Base):
    """Immutable append-only audit log of job executions."""
    __tablename__ = "job_logs"
    __table_args__ = (
        UniqueConstraint("job_id", "event_id", name="uq_job_logs_job_event",
                         postgresql_where="event_id IS NOT NULL"),
        Index("idx_job_logs_job_id", "job_id"),
        Index("idx_job_logs_started_at", "started_at"),
        Index("idx_job_logs_status", "status"),
        Index("idx_job_logs_dag_id", "dag_id"),
        Index("idx_job_logs_task_id", "task_id"),
        Index("idx_job_logs_airflow_run_id", "airflow_run_id"),
        Index("idx_job_logs_airflow_status", "airflow_status"),
    )

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    job_id = Column(UUID(as_uuid=True), ForeignKey("jobs.id", ondelete="CASCADE"), nullable=False)
    run_id = Column(UUID(as_uuid=True), nullable=False, default=uuid.uuid4)
    event_id = Column(UUID(as_uuid=True), nullable=True)
    status = Column(Text, nullable=False)         # running | succeeded | failed | skipped
    dag_id = Column(Text, nullable=True)
    task_id = Column(Text, nullable=True)
    airflow_run_id = Column(Text, nullable=True)
    try_number = Column(Integer, nullable=True)
    airflow_status = Column(Text, nullable=True)  # success | failed | running | queued | retry | ...
    message = Column(Text, nullable=True)
    error_code = Column(Text, nullable=True)
    error = Column(JSONB, nullable=True)
    run_as = Column(Text, nullable=True)          # user email or 'system'
    records_processed = Column(Integer, nullable=True)
    started_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    finished_at = Column(DateTime(timezone=True), nullable=True)
    details = Column(JSONB, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)

    job = relationship("Job", back_populates="logs")
