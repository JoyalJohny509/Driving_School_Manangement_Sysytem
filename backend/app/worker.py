"""Background worker process (runs separately from FastAPI to avoid duplicate jobs)."""

from __future__ import annotations

import logging
import os
import sys
import time

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)
logger = logging.getLogger("firstgear.worker")


def main() -> None:
    if "--run-once" in sys.argv:
        logger.info("Worker run-once invoked (reminder jobs will be wired in Hour 2-4).")
        return

    logger.info(
        "Worker started (TZ=%s). Waiting for scheduled jobs...",
        os.getenv("TZ", "UTC"),
    )
    try:
        while True:
            time.sleep(60)
    except KeyboardInterrupt:
        logger.info("Worker shutting down cleanly.")


if __name__ == "__main__":
    main()
