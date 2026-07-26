import { useCallback, useEffect, useRef, useState } from 'react';
import type { FaceLandmarker } from '@mediapipe/tasks-vision';

const CONSENT_KEY = 'mindmirror:camera-consent:v1';
const DETECTION_INTERVAL_MS = 800;
const METADATA_INTERVAL_MS = 3000;

export type VisionModelStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface LocalVisionResult {
  facial_emotion: 'happy' | 'neutral' | 'sad' | 'angry' | 'surprised' | 'tired';
  confidence: number;
  engagement_level: 'low' | 'medium' | 'high';
  energy_level: 'low' | 'medium' | 'high';
  posture: 'unclear';
  eye_contact: 'toward_camera' | 'away' | 'unclear';
  visual_notes: string;
  source: 'on_device';
  approximate: true;
}

interface UseLocalVisionOptions {
  sendMetadata: (payload: Record<string, unknown>) => boolean;
}

export function useLocalVision({ sendMetadata }: UseLocalVisionOptions) {
  const [cameraOn, setCameraOn] = useState(false);
  const [consentOpen, setConsentOpen] = useState(false);
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const [visionResult, setVisionResult] = useState<LocalVisionResult | null>(null);
  const [faceDetected, setFaceDetected] = useState(false);
  const [modelStatus, setModelStatus] = useState<VisionModelStatus>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const streamRef = useRef<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const landmarkerRef = useRef<FaceLandmarker | null>(null);
  const detectorTimerRef = useRef<number | null>(null);
  const detectionBusyRef = useRef(false);
  const lastMetadataAtRef = useRef(0);
  const stopCameraRef = useRef<() => void>(() => {});

  const stopCamera = useCallback(() => {
    if (detectorTimerRef.current) window.clearInterval(detectorTimerRef.current);
    detectorTimerRef.current = null;
    detectionBusyRef.current = false;
    streamRef.current?.getTracks().forEach(track => track.stop());
    if (videoRef.current) videoRef.current.srcObject = null;
    streamRef.current = null;
    videoRef.current = null;
    setCameraStream(null);
    setCameraOn(false);
    setFaceDetected(false);
    setVisionResult(null);
  }, []);
  stopCameraRef.current = stopCamera;

  const ensureModel = useCallback(async () => {
    if (landmarkerRef.current) return landmarkerRef.current;
    setModelStatus('loading');
    const { FaceLandmarker, FilesetResolver } = await import('@mediapipe/tasks-vision');
    const fileset = await FilesetResolver.forVisionTasks('/models/wasm');
    const options = {
      runningMode: 'VIDEO' as const,
      numFaces: 1,
      outputFaceBlendshapes: true,
      minFaceDetectionConfidence: 0.55,
      minFacePresenceConfidence: 0.55,
      minTrackingConfidence: 0.55,
    };
    let landmarker: FaceLandmarker;
    try {
      landmarker = await FaceLandmarker.createFromOptions(fileset, {
        ...options,
        baseOptions: { modelAssetPath: '/models/face_landmarker.task', delegate: 'GPU' },
      });
    } catch {
      // Some browsers or virtualized recruiter-demo environments lack WebGL.
      landmarker = await FaceLandmarker.createFromOptions(fileset, {
        ...options,
        baseOptions: { modelAssetPath: '/models/face_landmarker.task', delegate: 'CPU' },
      });
    }
    landmarkerRef.current = landmarker;
    setModelStatus('ready');
    return landmarker;
  }, []);

  const analyzeFrame = useCallback(async () => {
    const video = videoRef.current;
    const landmarker = landmarkerRef.current;
    if (
      !video ||
      !landmarker ||
      document.hidden ||
      detectionBusyRef.current ||
      video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA
    ) return;

    detectionBusyRef.current = true;
    try {
      const output = landmarker.detectForVideo(video, performance.now());
      const categories = output.faceBlendshapes[0]?.categories;
      if (!categories?.length) {
        setFaceDetected(false);
        setVisionResult(null);
        return;
      }

      setFaceDetected(true);
      const scores = new Map(categories.map(item => [item.categoryName, item.score]));
      const score = (name: string) => scores.get(name) ?? 0;
      const average = (...values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

      const cueScores = {
        happy: average(score('mouthSmileLeft'), score('mouthSmileRight'), score('cheekSquintLeft'), score('cheekSquintRight')),
        surprised: average(score('jawOpen'), score('eyeWideLeft'), score('eyeWideRight'), score('browInnerUp')),
        angry: average(score('browDownLeft'), score('browDownRight'), score('mouthPressLeft'), score('mouthPressRight')),
        sad: average(score('mouthFrownLeft'), score('mouthFrownRight'), score('browInnerUp')),
        tired: average(score('eyeBlinkLeft'), score('eyeBlinkRight')),
      };
      const strongest = Object.entries(cueScores).sort((a, b) => b[1] - a[1])[0] as
        [Exclude<LocalVisionResult['facial_emotion'], 'neutral'>, number];
      const emotion = strongest[1] >= 0.38 ? strongest[0] : 'neutral';
      const confidence = emotion === 'neutral'
        ? Math.min(0.85, Math.max(0.4, 1 - strongest[1]))
        : Math.min(0.9, strongest[1]);

      const lookingAway = Math.max(
        score('eyeLookOutLeft'), score('eyeLookOutRight'),
        score('eyeLookInLeft'), score('eyeLookInRight'),
        score('eyeLookUpLeft'), score('eyeLookUpRight'),
        score('eyeLookDownLeft'), score('eyeLookDownRight'),
      );
      const engagement = lookingAway > 0.55 ? 'low' : lookingAway > 0.3 ? 'medium' : 'high';
      const energy = cueScores.tired > 0.55 ? 'low'
        : Math.max(cueScores.happy, cueScores.surprised) > 0.62 ? 'high'
          : 'medium';
      const result: LocalVisionResult = {
        facial_emotion: emotion,
        confidence,
        engagement_level: engagement,
        energy_level: energy,
        posture: 'unclear',
        eye_contact: lookingAway > 0.45 ? 'away' : 'toward_camera',
        visual_notes: 'Approximate on-device cue from facial movement; no image was uploaded.',
        source: 'on_device',
        approximate: true,
      };
      setVisionResult(result);

      const now = Date.now();
      if (now - lastMetadataAtRef.current >= METADATA_INTERVAL_MS) {
        if (sendMetadata({ vision: result, inject_context: true })) {
          lastMetadataAtRef.current = now;
        }
      }
    } catch {
      setErrorMessage('Local visual analysis paused because this frame could not be processed.');
    } finally {
      detectionBusyRef.current = false;
    }
  }, [sendMetadata]);

  const startCamera = useCallback(async () => {
    if (streamRef.current) return;
    setErrorMessage(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      stream.getVideoTracks()[0]?.addEventListener('ended', () => stopCameraRef.current(), { once: true });

      const video = document.createElement('video');
      video.srcObject = stream;
      video.muted = true;
      video.playsInline = true;
      await video.play();
      streamRef.current = stream;
      videoRef.current = video;
      setCameraStream(stream);
      setCameraOn(true);

      await ensureModel();
      if (streamRef.current !== stream) return;
      await analyzeFrame();
      if (streamRef.current !== stream) return;
      detectorTimerRef.current = window.setInterval(analyzeFrame, DETECTION_INTERVAL_MS);
    } catch (error) {
      stopCameraRef.current();
      setModelStatus('error');
      setErrorMessage(error instanceof DOMException && error.name === 'NotAllowedError'
        ? 'Camera permission was not granted.'
        : 'The local vision model or camera could not be started.');
    }
  }, [analyzeFrame, ensureModel]);

  const requestCamera = useCallback(() => {
    if (cameraOn) {
      stopCamera();
    } else if (sessionStorage.getItem(CONSENT_KEY) === 'accepted') {
      void startCamera();
    } else {
      setConsentOpen(true);
    }
  }, [cameraOn, startCamera, stopCamera]);

  const acceptConsent = useCallback(() => {
    sessionStorage.setItem(CONSENT_KEY, 'accepted');
    setConsentOpen(false);
    void startCamera();
  }, [startCamera]);

  const declineConsent = useCallback(() => setConsentOpen(false), []);

  useEffect(() => {
    const handlePageHide = () => stopCameraRef.current();
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      window.removeEventListener('pagehide', handlePageHide);
      stopCameraRef.current();
      landmarkerRef.current?.close();
      landmarkerRef.current = null;
    };
  }, []);

  return {
    cameraOn,
    cameraStream,
    visionResult,
    faceDetected,
    modelStatus,
    consentOpen,
    errorMessage,
    requestCamera,
    acceptConsent,
    declineConsent,
    stopCamera,
  };
}
