from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.config.settings import settings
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


# Global exception handler — return envelope format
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
