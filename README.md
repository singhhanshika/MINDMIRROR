# 🪞 Mind Mirror Live- https://mindmirror-lk17.onrender.com

## Multimodal AI Mental-Wellness Companion

**Hackathon theme:** Break the Traditional Text Box · Understand Beyond Words

> A private, real-time companion that can listen, respond, and—with explicit
> consent—use approximate on-device visual cues to adapt the conversation.

Mind Mirror combines a React experience, a FastAPI orchestration backend, Gemini
text generation, Gemini Live voice streaming, and browser-based MediaPipe vision.
It is designed as a supportive reflection tool—not a therapist, diagnostic system,
or replacement for professional care.

---

## Why Mind Mirror?

Traditional chatbots usually understand only the words entered into a text box.
Human communication includes more context: pauses, vocal energy, facial movement,
and changes over time.

Mind Mirror explores that broader interaction model through:

- 👁️ **Optional visual cues** — coarse facial-movement estimates processed locally
  in the browser.
- 🎙️ **Live voice** — microphone audio streamed through the backend to Gemini Live.
- 💬 **Visible text conversation** — typed messages receive readable AI responses,
  not audio-only output.
- 📊 **Mood reflection** — confidence-aware fusion of available language, audio,
  and visual metadata.
- 🧠 **Session context** — the current conversation, service state, and local mood
  readings are available across functional workspace views.

The interface never invents a mood score when no real reading exists.

---

## Demo Flow

```text
User opens Mind Mirror
        │
        ├── Backend status is checked and displayed honestly
        │
        ├── User types a message
        │       └── FastAPI → Gemini text model → visible reply
        │
        ├── User enables the microphone
        │       └── PCM audio → WebSocket → Gemini Live → spoken reply
        │                                      └── output transcription → UI
        │
        └── User optionally enables the camera
                └── explicit consent → MediaPipe in browser
                        └── coarse metadata only → mood fusion
```

Camera and microphone access are never activated silently. The camera remains
optional, has a persistent on/off state, and can be stopped at any time.

---

## What Works Today

### 🎯 Real-Time Multimodal Interaction

- Typed chat through the FastAPI backend and Gemini text generation.
- Bidirectional 16-bit PCM voice streaming over WebSocket.
- Gemini Live audio playback at 24 kHz.
- Output-audio transcription rendered in the conversation panel.
- Optional MediaPipe Face Landmarker analysis in the browser.
- Approximate mood fusion using:
  - Language signal: **50%**
  - Audio signal: **35%**
  - Confidence-damped visual signal: **15%**

Visual cues deliberately have the lowest authority and cannot independently trigger
a crisis conclusion.

### 🔐 Privacy-Preserving Camera Pipeline

- Consent is requested before browser camera permission.
- MediaPipe model and WASM assets are bundled with the application.
- Raw video frames never reach FastAPI or Gemini.
- Facial landmarks and blendshape arrays are not uploaded or stored.
- Only coarse fields such as `facial_emotion`, `confidence`,
  `engagement_level`, and `energy_level` may cross the WebSocket.
- The backend explicitly rejects `vision_frame` messages.

### 🎙️ Honest Voice and Service State

The interface distinguishes:

- Browser-to-backend connection
- Missing server-side AI credentials
- Text generation activity
- Gemini Live readiness
- AI service errors
- Microphone capture state
- Audio playback state

A WebSocket opening by itself does not cause the UI to claim that AI is live.

### 📊 Functional Workspace

The navigation is connected to real views:

| View | Current behavior |
|---|---|
| Dashboard | Displays backend, text AI, voice AI, and latest mood state |
| Live Session | Voice, text, camera consent, transcript, and recommendations |
| Mood History | Charts real mood updates stored in this browser |
| Insights | Computes simple trends only when enough readings exist |
| Resources | Explains reflection, professional-support, and emergency boundaries |
| Memory | Shows the current in-browser conversation |
| Settings | Explains data handling and clears local mood history |

The UI does not use demo weather, fixed mood scores, invented stress percentages,
or fake “all agents active” indicators.

The right panel also includes an animated **12-agent architecture blueprint** for
portfolio storytelling. It is explicitly labeled as a design view: fused
capabilities and roadmap agents are visually distinct, while actual backend,
text, voice, and vision health remains in the separate Runtime Status panel.

### 🛡️ Safety-Aware Response Design

- Responses are instructed to validate before reframing.
- The companion does not diagnose or use clinical labels.
- Explicit self-harm phrases receive the highest-priority crisis flag.
- Acute-distress calibration suppresses tasks and aggressive reframing.
- The product encourages real human or professional support when appropriate.

The current language check is a conservative prototype signal—not a comprehensive
clinical safety system and not an emergency service.

---

## Runtime Architecture

```text
┌──────────────────────────────────────────────────────────────┐
│                         Browser                              │
│  React UI · Transcript · Local mood history · MediaPipe     │
│                                                              │
│  Camera frames ──► on-device inference ──► coarse metadata  │
│  Mic PCM / text / metadata ───────────────► WebSocket       │
└──────────────────────────────┬───────────────────────────────┘
                               │
                               ▼
┌──────────────────────────────────────────────────────────────┐
│                    FastAPI Backend                           │
│                                                              │
│  Session status      Typed-message worker     Event stream   │
│  Mood fusion         Crisis-language rules    Static UI      │
│            └──────── MindMirrorOrchestrator ────────┐        │
└──────────────────────────────┬───────────────────────┼────────┘
                               │                       │
                               ▼                       ▼
                    Gemini text generation      Gemini Live voice
```

The backend serves the production React bundle from `backend/client`, so local and
container deployments can run as one service and one origin.

---

## The 12-Agent Design Blueprint

The repository includes `root_agent.yaml` and prompt specifications for a larger
Google ADK architecture:

| # | Agent | Intended responsibility | Runtime status |
|---:|---|---|---|
| 01 | Vision Agent | Facial emotion, posture, and gaze cues | Fused on-device implementation |
| 02 | Audio Agent | Vocal tone, pacing, and energy | Live audio + lightweight energy cue |
| 03 | Language Agent | Sentiment and crisis language | Fused deterministic signal |
| 04 | Context Sentinel | Cross-session memory retrieval | Specification only |
| 05 | Mood Tracker | Mood score and history | Fused score + browser-local history |
| 06 | Pattern Detection | Longitudinal pattern discovery | Specification only |
| 07 | Dialectical Agent | Carefully bounded reframing | Encoded in system instruction |
| 08 | Planner Agent | Mood-calibrated coping ideas | Encoded in system instruction |
| 09 | Search Agent | Evidence-based resource retrieval | Specification only |
| 10 | Extractor Agent | Research distillation | Specification only |
| 11 | Synthesizer Agent | Unified response construction | Fused into Gemini response |
| 12 | Emergency Trigger | Highest-priority concern detection | Fused rule-based prototype |

The running project intentionally uses one low-latency fused pipeline instead of
pretending to perform twelve separate model calls per turn. The agent files are a
clear roadmap for a future Google ADK deployment.

---

## Tech Stack

### Frontend

```text
React 18
TypeScript
Vite 5
Tailwind CSS
Framer Motion
Lucide React
MediaPipe Tasks Vision
Web Audio API
WebSocket API
```

### Backend

```text
Python 3.12
FastAPI
Uvicorn
Google Gen AI SDK
Async WebSocket queues
In-memory development session service
```

### Default AI Models

```text
Text conversation    gemini-3.5-flash
Live voice           gemini-3.1-flash-live-preview
Voice                Aoede
```

Model names are environment-overridable, so a model update does not require a
frontend rebuild.

### Deployment

```text
Docker
Cloud Run / Render / Railway-compatible container
Optional Vercel static frontend with a separately deployed backend
```

---

## Project Structure

```text
MindMirror/
├── Dockerfile
├── .dockerignore
├── README.md
│
├── frontend/
│   ├── public/models/
│   │   ├── face_landmarker.task
│   │   └── wasm/
│   ├── src/
│   │   ├── components/
│   │   │   ├── CenterPanel.tsx
│   │   │   ├── LeftNav.tsx
│   │   │   ├── RightPanel.tsx
│   │   │   └── WorkspaceView.tsx
│   │   └── lib/
│   │       ├── LiveAgentContext.tsx
│   │       ├── useLiveAgent.ts
│   │       └── useLocalVision.ts
│   └── package.json
│
└── backend/
    ├── main.py
    ├── orchestrator.py
    ├── session_config.py
    ├── requirements.txt
    ├── .env.example
    ├── client/                  # production frontend build
    ├── SKILLS.agents/           # 12-agent design specifications
    └── *_agent/root_agent.yaml  # agent configuration blueprints
```

---

## Getting Started

### Prerequisites

- Python 3.12+
- A Gemini API key from Google AI Studio
- Node.js 20+ only when modifying the frontend
- A modern browser with WebSocket, microphone, and WebAssembly support

### 1. Configure the Backend

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
```

Edit `backend/.env`:

```dotenv
GOOGLE_API_KEY=your_real_key
MINDMIRROR_ENV=development
PORT=8080
ALLOWED_ORIGINS=*

MINDMIRROR_LIVE_MODEL=gemini-3.1-flash-live-preview
MINDMIRROR_TEXT_MODEL=gemini-3.5-flash
MINDMIRROR_VOICE=Aoede
```

Keep the API key server-side. Never add it to `frontend/.env`, never prefix it
with `VITE_`, and never commit a real `.env` file.

### 2. Run the Complete Application

The production frontend is already included in `backend/client`.

```powershell
python main.py
```

Open:

```text
http://localhost:8080
```

Check runtime configuration:

```text
http://localhost:8080/health
```

The health response reports model names and whether AI credentials are configured,
but never returns the credential itself.

### 3. Frontend Development

Run the backend, then open a second terminal:

```powershell
cd frontend
npm install
npm run dev
```

`frontend/.env` may contain the public WebSocket origin:

```dotenv
VITE_WS_URL=ws://localhost:8080
```

---

## WebSocket Protocol

Connect to:

```text
ws://localhost:8080/ws/session/{user_id}
```

### Client → Server

```text
Binary frame                         16-bit mono PCM microphone audio at 16 kHz
{"type":"user_text","text":"..."}    Typed conversational turn
{"vision":{...}}                     On-device coarse visual metadata
{"audio":{...}}                      Lightweight audio metadata
```

### Server → Client

```text
Binary frame                         16-bit mono PCM response audio at 24 kHz
session_status                       Backend and credential state
voice_status                         Gemini Live readiness or failure
assistant_status                     Text response progress
assistant_text                       Complete typed reply
assistant_text_delta                 Live output-transcription fragment
assistant_turn_complete              End of a spoken response
mood_update                          Score, band, and concern flag
assistant_error / protocol_error     Visible failure information
```

---

## Mood Fusion

```text
language score × 0.50
audio score    × 0.35
visual score   × 0.15
               ─────
fused mood signal, clamped to 0–10
```

Visual confidence damps the visual value toward neutral. Optional biometric and
historical-trend modifiers are applied only when their corresponding metadata exists.

Response bands:

| Score | Band | Response direction |
|---:|---|---|
| `< 3.0` | Acute Distress | Presence-first, minimal demands |
| `3.0–4.9` | Struggling | Warm validation and one small anchor |
| `5.0–6.9` | Neutral / Mixed | Grounded exploration |
| `7.0–8.4` | Positive | Reinforce progress |
| `8.5–10` | Flourishing | Celebrate and build momentum |

These are product-calibration bands, not medical measurements.

---

## Ethical Design Principles

1. **Consent before sensing** — camera use is explicit and reversible.
2. **No silent capture** — the interface always exposes camera and microphone state.
3. **Local vision by default** — raw facial imagery does not leave the browser.
4. **Approximation, not diagnosis** — mood and emotion cues may be wrong.
5. **Validate before reframing** — support should not dismiss difficult feelings.
6. **Safety over engagement** — the system must not manufacture dependency.
7. **Honest system status** — unavailable AI is shown as unavailable.
8. **User-controlled local data** — browser mood history can be cleared in Settings.

If someone may be in immediate danger, this prototype is not sufficient: contact
local emergency services or a trusted nearby person.

---

## Deployment

The included multi-stage `Dockerfile`:

1. Installs and builds the React frontend.
2. Installs the Python backend.
3. Copies the frontend build into `backend/client`.
4. Starts FastAPI on the platform-provided port.

Deploy from the repository root. Configure secrets in the hosting platform:

```dotenv
GOOGLE_API_KEY=...
MINDMIRROR_ENV=production
ALLOWED_ORIGINS=https://your-domain.example
MINDMIRROR_LIVE_MODEL=gemini-3.1-flash-live-preview
MINDMIRROR_TEXT_MODEL=gemini-3.5-flash
```

Use HTTPS/WSS in production. Do not upload `.env` files or service-account JSON.

---

## Current Limitations and Roadmap

- Gemini Live is a preview service and may require future model-name updates.
- The language sentiment cue uses a small explainable prototype vocabulary.
- Audio metadata is intentionally lightweight; dedicated prosody analysis is future work.
- Mood history is browser-local rather than account-synchronized.
- The 12 ADK agents, persistent memory, evidence search, Cloud SQL tracking, and
  longitudinal pattern detection remain architecture specifications—not runtime claims.
- Production crisis handling requires professional review, localization, monitoring,
  escalation design, and substantially broader testing.

---

## Built for Human-Centered AI

Emotional support has always been more than words. It can be present in a pause,
a change in voice, or the way someone looks away.

Mind Mirror explores how AI can notice more while collecting less: listening in real
time, keeping camera analysis on-device, exposing uncertainty, and making every
sensitive capability optional.
