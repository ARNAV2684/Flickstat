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

        # Windows consoles default to cp1252, which cannot encode the box
        # characters the pipeline banners are drawn with. Every banner line
        # then raises UnicodeEncodeError inside logging and prints a ~20-line
        # traceback INSTEAD of the message — roughly 80 lines of noise per
        # run, which is how a real failure gets missed.
        #
        # errors="replace" rather than dropping the box characters: the
        # message still gets through, and any stray glyph degrades to "?"
        # instead of taking the log line with it.
        try:
            sys.stdout.reconfigure(encoding="utf-8", errors="replace")
        except (AttributeError, OSError):
            pass  # not a real stream (pytest capture, pipe on old Python)

        handler = logging.StreamHandler(sys.stdout)
        handler.setLevel(logging.INFO)

        formatter = logging.Formatter(
            fmt="%(asctime)s | %(name)-28s | %(levelname)-7s | %(message)s",
            datefmt="%Y-%m-%d %H:%M:%S",
        )
        handler.setFormatter(formatter)
        logger.addHandler(handler)

    return logger
