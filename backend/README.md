# Mind Mirror backend

FastAPI service for visible Gemini text replies, Gemini Live voice streaming,
mood-signal fusion, and serving the production React build.

## Start

```bash
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
python main.py
```

Add a real `GOOGLE_API_KEY` to `.env` before testing AI replies. The UI will show
`SETUP NEEDED` if the backend is reachable but AI credentials are missing.

Open `http://localhost:8080`. `GET /health` reports backend health, model names,
and whether AI credentials are configured; it never returns a credential value.

## WebSocket protocol

Connect to `ws://localhost:8080/ws/session/<user-id>`.

Client to server:

- Binary: signed 16-bit mono PCM microphone audio at 16 kHz.
- Typed turn: `{"type":"user_text","text":"..."}`.
- Metadata: JSON containing optional `vision`, `audio`, `language`, `biometric`,
  `mood_history`, or `memory` fields.

Server to client:

- Binary: signed 16-bit mono PCM response audio at 24 kHz.
- `session_status`: backend and AI configuration state.
- `voice_status`: Gemini Live readiness or error.
- `assistant_status`, `assistant_text`, `assistant_text_delta`,
  `assistant_turn_complete`, or `assistant_error`.
- `mood_update`: real pipeline score, band, and concern flag.

Raw camera frames are rejected. Browser vision sends only coarse metadata.

## Security

- Keep `GOOGLE_API_KEY` server-side.
- `.env` and service-account JSON files must stay uncommitted.
- Set a specific `ALLOWED_ORIGINS` value in deployment.
- Use HTTPS/WSS in production.
- Do not log message content or credentials in production.

## Runtime models

Defaults:

- Text: `gemini-3.5-flash`
- Live voice: `gemini-3.1-flash-live-preview`
- Voice: `Aoede`

Override them with `MINDMIRROR_TEXT_MODEL`, `MINDMIRROR_LIVE_MODEL`, and
`MINDMIRROR_VOICE`.
