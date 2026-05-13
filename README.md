# DataAgentX

## FastAPI Migration

All migration commands run inside the Docker container.

### Install Alembic (one-time)

```bash
docker compose exec fastapi pip install alembic
```

### Run existing migrations

```bash
docker compose exec fastapi alembic upgrade head
```

### Generate a new migration after model changes

```bash
docker compose exec fastapi alembic revision --autogenerate -m "describe_your_change"
```

### Apply the new migration

```bash
docker compose exec fastapi alembic upgrade head
```

### Check current migration state

```bash
docker compose exec fastapi alembic current
```

### Downgrade (rollback last migration)

```bash
docker compose exec fastapi alembic downgrade -1
```

### Reset all migrations (start fresh)

```bash
docker compose exec fastapi alembic downgrade base
docker compose exec fastapi alembic upgrade head
```

### Preview SQL without executing

```bash
docker compose exec fastapi alembic upgrade head --sql
```

### Rebuild container if code changes aren't reflected

```bash
docker compose up --build fastapi
```

docker compose exec fastapi alembic upgrade head

docker compose exec fastapi python -m app.create_tables

docker compose exec postgres psql -U dataagentx -d dataagentx -c "CREATE SCHEMA IF NOT EXISTS public;"

docker compose exec fastapi python scripts/seed_connectors.py