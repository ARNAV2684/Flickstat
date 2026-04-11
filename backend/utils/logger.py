"""
Lens Data Platform — Logger
=============================
Centralized logging setup.
All modules use: from utils.logger import get_logger
"""

import logging
import sys


def get_logger(name: str) -> logging.Logger:
    """Create a logger with consistent formatting.

    Usage:
        from utils.logger import get_logger
        logger = get_logger(__name__)
        logger.info("Starting scrape...")
    """
    logger = logging.getLogger(name)

    if not logger.handlers:
        logger.setLevel(logging.INFO)

        handler = logging.StreamHandler(sys.stdout)
        handler.setLevel(logging.INFO)

        formatter = logging.Formatter(
            fmt="%(asctime)s | %(name)-28s | %(levelname)-7s | %(message)s",
            datefmt="%Y-%m-%d %H:%M:%S",
        )
        handler.setFormatter(formatter)
        logger.addHandler(handler)

    return logger
