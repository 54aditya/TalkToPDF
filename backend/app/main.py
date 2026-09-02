import contextlib
from typing import AsyncIterator
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.core.config import settings
from app.core.logging import setup_logging, logger
from app.database.connection import db_manager
from app.middleware.error_handler import register_error_handlers
from app.api.router import api_router


@contextlib.asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    """Manages application startup and shutdown lifespans."""
    setup_logging()
    logger.info("Initializing application startup sequence...")
    try:
        await db_manager.connect()
    except Exception as e:
        logger.error(f"Startup sequence failed during database connection: {e}")
        raise e

    logger.info("Startup sequence complete. Server is ready.")
    yield

    logger.info("Initializing application shutdown sequence...")
    await db_manager.disconnect()
    logger.info("Shutdown sequence complete.")

# FastAPI server setup

app = FastAPI(
    title=settings.PROJECT_NAME,
    openapi_url=f"{settings.API_V1_STR}/openapi.json",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

register_error_handlers(app)

app.include_router(api_router, prefix=settings.API_V1_STR)


@app.get("/")
async def root():
    return {
        "message": f"Welcome to the {settings.PROJECT_NAME} API. For documentation, visit /docs"
    }
