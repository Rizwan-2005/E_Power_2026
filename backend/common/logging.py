"""Structured JSON log formatter with basic sensitive-key redaction."""
import json
import logging
from datetime import datetime, timezone

REDACTED_KEYS = {"password", "secret", "token", "authorization", "key_secret", "webhook_secret"}


class JsonFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        log_entry = {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
        }
        if record.exc_info:
            log_entry["exception"] = self.formatException(record.exc_info)
        for key, value in record.__dict__.items():
            if key.lower() in REDACTED_KEYS:
                log_entry[key] = "[REDACTED]"
        return json.dumps(log_entry)
