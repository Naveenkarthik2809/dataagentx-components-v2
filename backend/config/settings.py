# config/settings.py
"""Django settings for DataAgentX project."""
import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent

# --- Security ---
SECRET_KEY = os.environ.get(
    "DJANGO_SECRET_KEY",
    "django-insecure-dev-key-change-in-production",
)
DEBUG = os.environ.get("DJANGO_DEBUG", "True").lower() == "true"
ALLOWED_HOSTS = [
    h.strip()
    for h in os.environ.get("DJANGO_ALLOWED_HOSTS", "*").split(",")
    if h.strip()
]

# --- Installed Apps ---
INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "rest_framework",
    "corsheaders",
    "drf_spectacular",
    "core",
    "workspaces",
    "data",
    "pipelines",
    "models_app",
    "agents",
    "ai_models",
    "reports",
    "rules",
    "operations",
    "connectors",
    "pipeline",
    "system",
    "subscriptions",
    "personas",
    "api_keys",
    "workflows",
    "kafka_consumer",
    "temporal_worker",
    "engines",
    "infrastructure",
]

# --- Middleware ---
MIDDLEWARE = [
    "corsheaders.middleware.CorsMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "core.middleware.auth.AuthenticationMiddleware",
]

ROOT_URLCONF = "config.urls"
WSGI_APPLICATION = "config.wsgi.application"

# --- Templates ---
TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.debug",
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

# --- Database ---
DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.postgresql",
        "NAME": os.environ.get("DB_NAME", "dataagentx"),
        "USER": os.environ.get("DB_USER", "dataagentx"),
        "PASSWORD": os.environ.get("DB_PASSWORD", "dataagentx"),
        "HOST": os.environ.get("DB_HOST", "postgres"),
        "PORT": os.environ.get("DB_PORT", "5432"),
    }
}

# --- Auth Password Validators (empty for POC) ---
AUTH_PASSWORD_VALIDATORS = []

# --- Static Files ---
STATIC_URL = "static/"

# --- Default Auto Field ---
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

# --- Django REST Framework ---
REST_FRAMEWORK = {
    "DEFAULT_RENDERER_CLASSES": [
        "core.api.response.EnvelopeRenderer",
    ],
    "DEFAULT_VERSIONING_CLASS": "rest_framework.versioning.URLPathVersioning",
    "DEFAULT_VERSION": "v1",
    "ALLOWED_VERSIONS": ["v1"],
    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",
    "EXCEPTION_HANDLER": "core.api.exceptions.custom_exception_handler",
}

# --- CORS ---
CORS_ALLOW_ALL_ORIGINS = (
    os.environ.get("CORS_ALLOW_ALL_ORIGINS", "True").lower() == "true"
)
CORS_ALLOWED_ORIGINS = [
    o.strip()
    for o in os.environ.get("CORS_ALLOWED_ORIGINS", "").split(",")
    if o.strip()
]
CORS_ALLOW_CREDENTIALS = True
CORS_ALLOW_METHODS = [
    m.strip()
    for m in os.environ.get(
        "CORS_ALLOW_METHODS", "GET,POST,PUT,PATCH,DELETE,OPTIONS"
    ).split(",")
]
CORS_ALLOW_HEADERS = [
    h.strip()
    for h in os.environ.get(
        "CORS_ALLOW_HEADERS",
        "accept,authorization,content-type,x-requested-with,x-workspace-id",
    ).split(",")
]
CORS_PREFLIGHT_MAX_AGE = int(os.environ.get("CORS_PREFLIGHT_MAX_AGE", "86400"))

# --- drf-spectacular ---
SPECTACULAR_SETTINGS = {
    "TITLE": "DataAgentX API",
    "VERSION": "1.0.0",
    "SERVE_INCLUDE_SCHEMA": False,
    "COMPONENT_SPLIT_REQUEST": True,
    "SCHEMA_PATH_PREFIX": "/api/v1/",
}

# --- Provider Configuration ---
PROVIDER_CONFIG = {
    "auth": {
        "provider": os.environ.get("AUTH_PROVIDER", "keycloak"),
        "keycloak": {
            "server_url": os.environ.get(
                "KEYCLOAK_SERVER_URL", "http://keycloak:8080"
            ),
            "realm": os.environ.get("KEYCLOAK_REALM", "dataagentx"),
            "client_id": os.environ.get("KEYCLOAK_CLIENT_ID", "dataagentx-backend"),
            "client_secret": os.environ.get("KEYCLOAK_CLIENT_SECRET", ""),
        },
    },
    "storage": {
        "provider": os.environ.get("STORAGE_PROVIDER", "minio"),
        "minio": {
            "endpoint": os.environ.get("MINIO_ENDPOINT", "minio:9000"),
            "access_key": os.environ.get("MINIO_ACCESS_KEY", "minioadmin"),
            "secret_key": os.environ.get("MINIO_SECRET_KEY", "minioadmin"),
            "secure": False,
        },
    },
    "config": {
        "provider": os.environ.get("CONFIG_PROVIDER", "etcd"),
        "etcd": {
            "host": os.environ.get("ETCD_HOST", "etcd"),
            "port": int(os.environ.get("ETCD_PORT", "2379")),
        },
    },
    "workflow": {
        "provider": os.environ.get("WORKFLOW_PROVIDER", "temporal"),
        "temporal": {
            "host": os.environ.get("TEMPORAL_HOST", "temporal"),
            "port": int(os.environ.get("TEMPORAL_PORT", "7233")),
            "namespace": os.environ.get("TEMPORAL_NAMESPACE", "dataagentx"),
        },
    },
    "observability": {
        "metrics": {
            "provider": os.environ.get("METRICS_PROVIDER", "prometheus"),
            "prometheus": {
                "pushgateway_url": os.environ.get(
                    "PROMETHEUS_PUSHGATEWAY_URL", "http://prometheus:9091"
                ),
            },
        },
        "logs": {
            "provider": os.environ.get("LOGS_PROVIDER", "loki"),
            "loki": {
                "url": os.environ.get("LOKI_URL", "http://loki:3100"),
            },
        },
        "traces": {
            "provider": os.environ.get("TRACES_PROVIDER", "tempo"),
            "tempo": {
                "endpoint": os.environ.get("TEMPO_ENDPOINT", "http://tempo:4317"),
            },
        },
    },
    "compute": {
        "provider": os.environ.get("COMPUTE_PROVIDER", "local_docker"),
        "local_docker": {
            "docker_host": os.environ.get(
                "DOCKER_HOST", "unix:///var/run/docker.sock"
            ),
        },
    },
    "runtime_engine": {
        "provider": os.environ.get("RUNTIME_ENGINE_PROVIDER", "polars"),
    },
    "kafka": {
        "bootstrap_servers": os.environ.get("KAFKA_BOOTSTRAP_SERVERS", "kafka:9092"),
        "consumer_group": os.environ.get("KAFKA_CONSUMER_GROUP", "dataagentx-cdc"),
    },
    "llm": {
        "openai": {
            "base_url": os.environ.get("LLM_OPENAI_BASE_URL", "https://api.openai.com/v1"),
        },
        "anthropic": {
            "base_url": os.environ.get("LLM_ANTHROPIC_BASE_URL", "https://api.anthropic.com"),
        },
        "google": {
            "base_url": os.environ.get("LLM_GOOGLE_BASE_URL", "https://generativelanguage.googleapis.com"),
        },
    },
}

# --- Celery ---
CELERY_BROKER_URL = os.environ.get("CELERY_BROKER_URL", "redis://redis:6379/0")
CELERY_RESULT_BACKEND = os.environ.get("CELERY_RESULT_BACKEND", "redis://redis:6379/0")
CELERY_ACCEPT_CONTENT = ["json"]
CELERY_TASK_SERIALIZER = "json"
CELERY_RESULT_SERIALIZER = "json"
CELERY_BEAT_SCHEDULE = {}

# --- Encryption ---
ENCRYPTION_KEY = os.environ.get("ENCRYPTION_KEY", "")

# --- Infrastructure (deferred) ---
TERRAFORM_WORKING_DIR = os.environ.get("TERRAFORM_WORKING_DIR", "/tmp/terraform")
DO_SPACES_KEY = os.environ.get("DO_SPACES_KEY", "")
DO_SPACES_SECRET = os.environ.get("DO_SPACES_SECRET", "")
DO_SPACES_REGION = os.environ.get("DO_SPACES_REGION", "blr1")

# --- Startup Validation ---
from django.core.exceptions import ImproperlyConfigured  # noqa: E402

if not DEBUG and not ENCRYPTION_KEY:
    raise ImproperlyConfigured(
        "ENCRYPTION_KEY environment variable is required in non-debug mode."
    )
