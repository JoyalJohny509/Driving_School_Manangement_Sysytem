"""Standalone APScheduler worker (runs in its own container to prevent duplicate jobs)."""

from __future__ import annotations

import asyncio
import logging
import os
import signal
import sys
from zoneinfo import ZoneInfo

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.cron import CronTrigger
from sqlalchemy.ext.asyncio import async_sessionmaker

from app.jobs.reminders import (
    create_worker_engine,
    run_all_jobs,
    send_day_before_lesson_reminders,
    send_ll_expiry_warnings,
    send_ll_test_eligible_alerts,
    send_overdue_payment_reminders,
    send_vehicle_doc_expiry_alerts,
)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)
logger = logging.getLogger("firstgear.worker")
IST = ZoneInfo(os.getenv("TZ", "Asia/Kolkata"))


async def _run_job_safe(name: str, coro_fn, session_factory: async_sessionmaker) -> None:
    try:
        async with session_factory() as db:
            await coro_fn(db)
    except Exception:
        logger.exception("Scheduled job '%s' failed", name)


async def run_once() -> None:
    engine = create_worker_engine()
    try:
        results = await run_all_jobs(engine)
        logger.info("Worker run-once complete: %s", results)
    finally:
        await engine.dispose()


async def run_scheduler() -> None:
    engine = create_worker_engine()
    session_factory = async_sessionmaker(engine, expire_on_commit=False)

    scheduler = AsyncIOScheduler(timezone=IST)
    jobs = [
        ("vehicle_doc_expiry_alerts", "Vehicle doc expiry alerts (08:00 IST)", send_vehicle_doc_expiry_alerts, 8, 0),
        ("ll_test_eligible_alerts", "LL 30-day test eligible alerts (08:30 IST)", send_ll_test_eligible_alerts, 8, 30),
        ("ll_expiry_warnings", "LL 6-month expiry warnings (08:35 IST)", send_ll_expiry_warnings, 8, 35),
        ("overdue_payment_reminders", "Overdue payment reminders (10:00 IST)", send_overdue_payment_reminders, 10, 0),
        ("day_before_lesson_reminders", "Day-before lesson reminders (18:00 IST)", send_day_before_lesson_reminders, 18, 0),
    ]
    for job_id, name, fn, hour, minute in jobs:
        scheduler.add_job(
            _run_job_safe,
            trigger=CronTrigger(hour=hour, minute=minute, timezone=IST),
            args=[job_id, fn, session_factory],
            id=job_id,
            name=name,
            replace_existing=True,
            coalesce=True,
            misfire_grace_time=3600,
            max_instances=1,
        )

    stop_event = asyncio.Event()
    loop = asyncio.get_running_loop()
    for sig in (signal.SIGINT, signal.SIGTERM):
        try:
            loop.add_signal_handler(sig, stop_event.set)
        except NotImplementedError:
            signal.signal(sig, lambda *_: loop.call_soon_threadsafe(stop_event.set))

    scheduler.start()
    logger.info("APScheduler started (TZ=%s). Registered %d jobs:", IST, len(scheduler.get_jobs()))
    for job in scheduler.get_jobs():
        logger.info("  - %s | next_run=%s", job.id, job.next_run_time)

    try:
        await stop_event.wait()
    finally:
        scheduler.shutdown(wait=False)
        await engine.dispose()
        logger.info("Worker shut down cleanly.")


def main() -> None:
    if "--run-once" in sys.argv:
        asyncio.run(run_once())
    else:
        asyncio.run(run_scheduler())


if __name__ == "__main__":
    main()
