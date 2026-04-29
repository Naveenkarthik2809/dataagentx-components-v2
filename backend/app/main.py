from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.config.settings import settings

# ── Import ALL models so Base.metadata knows every table before create_all ──
from app.models import (  # noqa: F401
    api_key,
    connector,
    data_source,
    flow,
    job,
    node_definition,
    persona,
    sources_subscription,
    subscription,
    user_profile,
    workspace,
    workspace_connector_detail,
)

from app.routers import (
    agents,
    api_keys,
    connectors,
    health,
    infrastructure,
    personas,
    pipeline,
    subscriptions,
    system,
    workflows,
    workspaces,
)

app = FastAPI(
    title="DataAgentX API",
    version="1.0.0",
    docs_url="/api/docs",
    redoc_url="/api/redoc",
    openapi_url="/api/schema",
)

# CORS
if settings.cors_allow_all_origins:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_credentials=settings.cors_allow_credentials,
        allow_methods=settings.cors_allow_methods,
        allow_headers=settings.cors_allow_headers,
    )
else:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_allowed_origins,
        allow_credentials=settings.cors_allow_credentials,
        allow_methods=settings.cors_allow_methods,
        allow_headers=settings.cors_allow_headers,
    )


@app.on_event("startup")
def create_tables():
    """Create all tables that don't yet exist in the database."""
    from app.core.database import engine
    from app.models.base import Base
    Base.metadata.create_all(bind=engine)


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    return JSONResponse(
        status_code=500,
        content={
            "success": False,
            "data": None,
            "message": f"Internal server error: {exc}",
            "metadata": None,
        },
    )


# Register all routers
app.include_router(health.router)
app.include_router(system.router)
app.include_router(agents.router)
app.include_router(connectors.router)
app.include_router(workspaces.router)
app.include_router(pipeline.router)
app.include_router(subscriptions.router)
app.include_router(personas.router)
app.include_router(api_keys.router)
app.include_router(workflows.router)
app.include_router(infrastructure.router)
