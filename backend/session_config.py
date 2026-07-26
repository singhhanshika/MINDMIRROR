"""
session_config.py
==================
Session and state management for Mind Mirror.

Two backends:
  MINDMIRROR_ENV=development (default) → in-memory session store.
      No database, no GCP setup required. Perfect for "clone and run".
  MINDMIRROR_ENV=production            → VertexAiSessionService + VertexAiMemoryBankService,
      falling back to the in-memory store if the ADK/Vertex packages aren't
      installed or fail to initialise, so the app never hard-crashes on boot.

State key scopes:
  user:       Persists across ALL sessions for that user (in-memory: process lifetime)
  (no prefix) Current session only
  temp:       Single invocation only — never persisted

CRITICAL RULE: All state mutations MUST go through update_state_safely().
               Direct session.state["key"] = value is forbidden.
"""

import os
import copy
import logging
import threading
from typing import Any, Dict, Optional

logger = logging.getLogger("MindMirror.SessionConfig")
logger.setLevel(logging.INFO)

# ---------------------------------------------------------------------------
# Environment detection
# ---------------------------------------------------------------------------
ENV = os.getenv("MINDMIRROR_ENV", "development")  # "production" or "development"
PROJECT_ID = os.getenv("GOOGLE_CLOUD_PROJECT", "mindmirror-project")
LOCATION = os.getenv("GOOGLE_CLOUD_LOCATION", "us-central1")
APP_NAME = os.getenv("MINDMIRROR_APP_NAME", "mindmirror")

# ---------------------------------------------------------------------------
# Default session state
# ---------------------------------------------------------------------------
DEFAULT_STATE: Dict[str, Any] = {
    # Session-scoped (no prefix)
    "mood_score": 5.0,
    "mood_band": "Neutral / Mixed",
    "crisis_flag": False,
    "crisis_severity": None,
    "turn_count": 0,
    "last_detected_emotion": "neutral",
    "audio_baseline_established": False,
    "bravery_prompt_last_triggered": None,
    "dialectical_used_this_turn": False,
    "dominant_theme": "",

    # User-scoped (user: prefix) — default seeds for new users
    "user:sessions_count": 0,
    "user:relationship_depth": "new",
    "user:coping_strategies": [],
    "user:recurring_triggers": [],
    "user:mood_baseline": 5.0,
    "user:memory_enabled": True,
}


# ---------------------------------------------------------------------------
# Minimal local session object (duck-types the bits of google.adk Session we use)
# ---------------------------------------------------------------------------
class _LocalSession:
    def __init__(self, app_name: str, user_id: str, session_id: str, state: Dict[str, Any]):
        self.app_name = app_name
        self.user_id = user_id
        self.session_id = session_id
        self.state = state


class _InMemorySessionService:
    """
    Thread-safe, dependency-free session store.
    Used automatically whenever ADK/Vertex AI isn't available or configured —
    which by default is every local/dev run. State lives for the life of the
    Python process (i.e. resets on server restart).
    """

    def __init__(self):
        self._sessions: Dict[str, _LocalSession] = {}
        self._lock = threading.Lock()

    def get_session(self, app_name: str, user_id: str, session_id: str) -> Optional[_LocalSession]:
        with self._lock:
            return self._sessions.get(session_id)

    def create_session(
        self, app_name: str, user_id: str, session_id: str, state: Dict[str, Any]
    ) -> _LocalSession:
        with self._lock:
            session = _LocalSession(app_name, user_id, session_id, copy.deepcopy(state))
            self._sessions[session_id] = session
            return session

    def update_session_state(
        self, app_name: str, session_id: str, state_delta: Dict[str, Any]
    ) -> None:
        with self._lock:
            session = self._sessions.get(session_id)
            if session is None:
                # Defensive: state update arrived before session creation.
                session = _LocalSession(app_name, "", session_id, copy.deepcopy(DEFAULT_STATE))
                self._sessions[session_id] = session
            session.state.update(state_delta)


# ---------------------------------------------------------------------------
# Lazy session/memory service initialisation
# ---------------------------------------------------------------------------
_session_service = None
_memory_service = None


def _get_session_service():
    """Returns the appropriate session service (singleton)."""
    global _session_service
    if _session_service is not None:
        return _session_service

    if ENV == "production":
        try:
            from google.adk.sessions import VertexAiSessionService
            _session_service = VertexAiSessionService(project=PROJECT_ID, location=LOCATION)
            logger.info("VertexAiSessionService initialised (production).")
            return _session_service
        except Exception as e:
            logger.warning(
                f"VertexAiSessionService unavailable ({e}). "
                "Falling back to in-memory session store — state will NOT persist "
                "across server restarts."
            )

    _session_service = _InMemorySessionService()
    logger.info("In-memory session store initialised (development/local).")
    return _session_service


def _get_memory_service():
    """Returns the Vertex AI Memory Bank service (singleton), or None if unavailable."""
    global _memory_service
    if _memory_service is not None or ENV != "production":
        return _memory_service

    try:
        from google.adk.memory import VertexAiMemoryBankService
        _memory_service = VertexAiMemoryBankService(project=PROJECT_ID, location=LOCATION)
        logger.info("VertexAiMemoryBankService initialised.")
    except Exception as e:
        logger.info(f"VertexAiMemoryBankService unavailable ({e}). Memory extraction disabled.")
        _memory_service = None

    return _memory_service


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------

def get_or_create_session(session_id: str, user_id: str) -> Any:
    """Retrieves an existing session, or creates a new one with DEFAULT_STATE."""
    service = _get_session_service()

    try:
        session = service.get_session(app_name=APP_NAME, user_id=user_id, session_id=session_id)
        if session is not None:
            return session
    except Exception as e:
        logger.warning(f"Could not retrieve session {session_id}: {e}. Creating new one.")

    session = service.create_session(
        app_name=APP_NAME, user_id=user_id, session_id=session_id, state=DEFAULT_STATE.copy()
    )
    logger.info(f"Created new session {session_id} for user {user_id}.")
    return session


def update_state_safely(session_id: str, state_delta: Dict[str, Any]) -> None:
    """
    Persists partial state changes. This is the ONLY approved way to update
    session state — never mutate session.state["key"] directly.

    temp: keys are logged only, never persisted.
    """
    temp_keys = {k: v for k, v in state_delta.items() if k.startswith("temp:")}
    persistent_delta = {k: v for k, v in state_delta.items() if not k.startswith("temp:")}

    if temp_keys:
        logger.debug(f"[TEMP — not persisted] {list(temp_keys.keys())}")

    if not persistent_delta:
        return

    service = _get_session_service()
    try:
        service.update_session_state(
            app_name=APP_NAME, session_id=session_id, state_delta=persistent_delta
        )
        logger.debug(f"State delta persisted for session {session_id}: {list(persistent_delta.keys())}")
    except Exception as e:
        logger.warning(f"update_state_safely failed for session {session_id}: {e}")


def save_memory_on_session_close(session_id: str) -> None:
    """Extracts key facts from the completed session into long-term memory (production only)."""
    memory_service = _get_memory_service()
    if memory_service is None:
        logger.debug(f"Memory service unavailable — skipping memory extraction for {session_id}.")
        return

    try:
        memory_service.add_session_to_memory(app_name=APP_NAME, session_id=session_id)
        logger.info(f"Memory extraction complete for session {session_id}.")
    except Exception as e:
        logger.error(f"Memory extraction failed for session {session_id}: {e}")


def get_state_value(session_id: str, user_id: str, key: str, default: Any = None) -> Any:
    """Helper to read a single state key for a session."""
    session = get_or_create_session(session_id, user_id)
    if session and hasattr(session, "state"):
        return session.state.get(key, default)
    return default


def increment_turn_count(session_id: str, user_id: str = "") -> int:
    """Safely increments and returns the new turn_count for the current session."""
    session = get_or_create_session(session_id, user_id)
    current = session.state.get("turn_count", 0) if session and hasattr(session, "state") else 0
    new_count = current + 1
    update_state_safely(session_id, {"turn_count": new_count})
    return new_count
