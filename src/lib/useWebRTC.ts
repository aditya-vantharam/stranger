import { useCallback, useEffect, useRef, useState } from 'react';
import type { Socket } from 'socket.io-client';
import type { ChatMode } from '../../shared/types';
import { api } from './api';

export type RtcStatus =
  | 'idle'
  | 'requesting-media'
  | 'waiting-peer'
  | 'connecting'
  | 'connected'
  | 'failed'
  | 'permission-denied'
  | 'no-device';

interface UseWebRTCOptions {
  socket: Socket | null;
  roomId: string | null;
  mode: ChatMode;
  initiator: boolean;
  enabled: boolean;
}

function measureAudioLevel(stream: MediaStream): {
  getLevel: () => number;
  cleanup: () => void;
} {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      return { getLevel: () => 0, cleanup: () => undefined };
    }
    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => undefined);
    }
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    const source = ctx.createMediaStreamSource(stream);
    source.connect(analyser);
    const data = new Uint8Array(analyser.frequencyBinCount);

    return {
      getLevel: () => {
        analyser.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i += 1) {
          sum += data[i];
        }
        return Math.min(1, sum / (data.length * 140));
      },
      cleanup: () => {
        source.disconnect();
        analyser.disconnect();
        void ctx.close().catch(() => undefined);
      },
    };
  } catch {
    return { getLevel: () => 0, cleanup: () => undefined };
  }
}

export function useWebRTC({ socket, roomId, mode, initiator, enabled }: UseWebRTCOptions) {
  const [status, setStatus] = useState<RtcStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [micEnabled, setMicEnabled] = useState(true);
  const [camEnabled, setCamEnabled] = useState(mode === 'video');
  const [hasTurnServer, setHasTurnServer] = useState(false);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [localLevel, setLocalLevel] = useState(0);
  const [remoteLevel, setRemoteLevel] = useState(0);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const pendingCandidatesRef = useRef<RTCIceCandidateInit[]>([]);
  const offerSentRef = useRef(false);
  const peerReadyRef = useRef(false);
  const localMeterRef = useRef<{ getLevel: () => number; cleanup: () => void } | null>(null);
  const remoteMeterRef = useRef<{ getLevel: () => number; cleanup: () => void } | null>(null);

  const cleanup = useCallback(() => {
    offerSentRef.current = false;
    peerReadyRef.current = false;
    pendingCandidatesRef.current = [];

    if (localMeterRef.current) {
      localMeterRef.current.cleanup();
      localMeterRef.current = null;
    }
    if (remoteMeterRef.current) {
      remoteMeterRef.current.cleanup();
      remoteMeterRef.current = null;
    }
    if (pcRef.current) {
      pcRef.current.onicecandidate = null;
      pcRef.current.ontrack = null;
      pcRef.current.onconnectionstatechange = null;
      pcRef.current.close();
      pcRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    if (remoteStreamRef.current) {
      remoteStreamRef.current.getTracks().forEach((t) => t.stop());
      remoteStreamRef.current = null;
    }
    setLocalStream(null);
    setRemoteStream(null);
    setLocalLevel(0);
    setRemoteLevel(0);
    setStatus('idle');
    setError(null);
  }, []);

  // Poll real audio energy for voice/video speaking indicators
  useEffect(() => {
    if (!enabled || (mode !== 'voice' && mode !== 'video')) return;
    const timer = window.setInterval(() => {
      if (localMeterRef.current) {
        setLocalLevel(localMeterRef.current.getLevel());
      }
      if (remoteMeterRef.current) {
        setRemoteLevel(remoteMeterRef.current.getLevel());
      }
    }, 90);
    return () => window.clearInterval(timer);
  }, [enabled, mode]);

  useEffect(() => {
    if (!enabled || !socket || !roomId || mode === 'text') {
      cleanup();
      return;
    }

    let cancelled = false;

    const flushCandidates = async (pc: RTCPeerConnection) => {
      if (!pc.remoteDescription) return;
      const queued = pendingCandidatesRef.current.splice(0);
      for (const cand of queued) {
        try {
          await pc.addIceCandidate(new RTCIceCandidate(cand));
        } catch {
          // Ignore stale ICE candidates
        }
      }
    };

    const maybeCreateOffer = async () => {
      const pc = pcRef.current;
      if (!pc || !initiator || offerSentRef.current || !peerReadyRef.current) return;
      offerSentRef.current = true;
      setStatus('connecting');
      try {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        socket.emit('webrtc:offer', { roomId, sdp: offer });
      } catch {
        offerSentRef.current = false;
        setStatus('failed');
        setError('Could not initiate the WebRTC call offer.');
      }
    };

    const start = async () => {
      setStatus('requesting-media');
      setError(null);
      setMicEnabled(true);
      setCamEnabled(mode === 'video');

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setStatus('no-device');
        setError('Your browser does not support camera or microphone access.');
        return;
      }

      let rtcConfig = {
        iceServers: [{ urls: ['stun:stun.l.google.com:19302'] }] as RTCIceServer[],
        hasTurnServer: false,
      };
      try {
        rtcConfig = await api.getRtcConfig();
      } catch {
        // Fallback to default STUN server
      }
      if (cancelled) return;
      setHasTurnServer(rtcConfig.hasTurnServer);

      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
          video:
            mode === 'video'
              ? {
                  facingMode: 'user',
                  width: { ideal: 1280 },
                  height: { ideal: 720 },
                }
              : false,
        });
      } catch (err) {
        if (cancelled) return;
        const name = err instanceof Error ? err.name : '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setStatus('permission-denied');
          setError(
            mode === 'video'
              ? 'Camera or microphone permission was denied. Enable access in your browser settings to start video chat.'
              : 'Microphone permission was denied. Enable access in your browser settings to start voice chat.'
          );
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          setStatus('no-device');
          setError(
            mode === 'video'
              ? 'No camera or microphone was detected on this device.'
              : 'No microphone was detected on this device.'
          );
        } else {
          setStatus('failed');
          setError('Unable to access media devices. Close other apps using your mic or camera and retry.');
        }
        return;
      }

      if (cancelled) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      localStreamRef.current = stream;
      setLocalStream(stream);
      if (stream.getAudioTracks().length > 0) {
        localMeterRef.current = measureAudioLevel(stream);
      }

      let pc: RTCPeerConnection;
      try {
        pc = new RTCPeerConnection({ iceServers: rtcConfig.iceServers });
      } catch {
        try {
          pc = new RTCPeerConnection({
            iceServers: [{ urls: ['stun:stun.l.google.com:19302'] }],
          });
        } catch {
          setStatus('failed');
          setError(
            'Could not initialize a peer-to-peer connection in this browser. Try refreshing or switching to Text Chat.'
          );
          return;
        }
      }
      pcRef.current = pc;

      let connectTimeout: number | null = window.setTimeout(() => {
        if (cancelled) return;
        if (pc.connectionState !== 'connected' && pc.iceConnectionState !== 'connected') {
          setStatus('failed');
          setError(
            'We could not establish a direct peer-to-peer connection. Your network or firewall may be blocking direct calls, or your stranger may not have granted media access. You can keep chatting by text or skip to the next stranger.'
          );
        }
      }, 22_000);

      const clearConnectTimeout = () => {
        if (connectTimeout !== null) {
          window.clearTimeout(connectTimeout);
          connectTimeout = null;
        }
      };

      stream.getTracks().forEach((track) => {
        pc.addTrack(track, stream);
      });

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          socket.emit('webrtc:ice-candidate', {
            roomId,
            candidate: event.candidate.toJSON(),
          });
        }
      };

      pc.ontrack = (event) => {
        const incoming = event.streams[0] ?? new MediaStream([event.track]);
        remoteStreamRef.current = incoming;
        setRemoteStream(incoming);
        if (remoteMeterRef.current) remoteMeterRef.current.cleanup();
        if (incoming.getAudioTracks().length > 0) {
          remoteMeterRef.current = measureAudioLevel(incoming);
        }
      };

      const handleFailure = () => {
        clearConnectTimeout();
        setStatus('failed');
        setError(
          'A direct peer-to-peer connection could not be established on this network. You can continue using text chat or tap Next to connect with someone else.'
        );
      };

      pc.onconnectionstatechange = () => {
        if (cancelled) return;
        const state = pc.connectionState;
        if (state === 'connected') {
          clearConnectTimeout();
          setStatus('connected');
          setError(null);
        } else if (state === 'connecting' || state === 'new') {
          setStatus('connecting');
        } else if (state === 'failed') {
          handleFailure();
        } else if (state === 'disconnected') {
          setStatus('connecting');
        }
      };

      pc.oniceconnectionstatechange = () => {
        if (cancelled) return;
        const iceState = pc.iceConnectionState;
        if (iceState === 'connected' || iceState === 'completed') {
          clearConnectTimeout();
          setStatus('connected');
          setError(null);
        } else if (iceState === 'failed') {
          handleFailure();
        }
      };

      setStatus('waiting-peer');
      socket.emit('webrtc:ready', { roomId });
      await maybeCreateOffer();

      return clearConnectTimeout;
    };

    const handleReady = (payload: { roomId?: string }) => {
      if (payload?.roomId !== roomId) return;
      peerReadyRef.current = true;
      void maybeCreateOffer();
    };

    const handleOffer = async (payload: {
      roomId?: string;
      sdp?: RTCSessionDescriptionInit;
    }) => {
      if (payload?.roomId !== roomId || !payload.sdp) return;
      const pc = pcRef.current;
      if (!pc) return;
      setStatus('connecting');
      try {
        await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
        await flushCandidates(pc);
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit('webrtc:answer', { roomId, sdp: answer });
      } catch {
        setStatus('failed');
        setError('Could not negotiate WebRTC connection answer.');
      }
    };

    const handleAnswer = async (payload: {
      roomId?: string;
      sdp?: RTCSessionDescriptionInit;
    }) => {
      if (payload?.roomId !== roomId || !payload.sdp) return;
      const pc = pcRef.current;
      if (!pc) return;
      try {
        await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
        await flushCandidates(pc);
      } catch {
        setStatus('failed');
        setError('Could not finalize WebRTC peer handshake.');
      }
    };

    const handleCandidate = async (payload: {
      roomId?: string;
      candidate?: RTCIceCandidateInit;
    }) => {
      if (payload?.roomId !== roomId || !payload.candidate) return;
      const pc = pcRef.current;
      if (!pc || !pc.remoteDescription) {
        pendingCandidatesRef.current.push(payload.candidate);
        return;
      }
      try {
        await pc.addIceCandidate(new RTCIceCandidate(payload.candidate));
      } catch {
        // Ignore stale candidates
      }
    };

    socket.on('webrtc:ready', handleReady);
    socket.on('webrtc:offer', handleOffer);
    socket.on('webrtc:answer', handleAnswer);
    socket.on('webrtc:ice-candidate', handleCandidate);

    let clearTimer: (() => void) | undefined;
    void start().then((fn) => {
      if (typeof fn === 'function') {
        if (cancelled) {
          fn();
        } else {
          clearTimer = fn;
        }
      }
    });

    return () => {
      cancelled = true;
      clearTimer?.();
      socket.off('webrtc:ready', handleReady);
      socket.off('webrtc:offer', handleOffer);
      socket.off('webrtc:answer', handleAnswer);
      socket.off('webrtc:ice-candidate', handleCandidate);
      cleanup();
    };
  }, [cleanup, enabled, initiator, mode, roomId, socket]);

  const toggleMic = useCallback(() => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const tracks = stream.getAudioTracks();
    const nextState = !micEnabled;
    tracks.forEach((t) => {
      t.enabled = nextState;
    });
    setMicEnabled(nextState);
  }, [micEnabled]);

  const toggleCam = useCallback(() => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const tracks = stream.getVideoTracks();
    if (tracks.length === 0) return;
    const nextState = !camEnabled;
    tracks.forEach((t) => {
      t.enabled = nextState;
    });
    setCamEnabled(nextState);
  }, [camEnabled]);

  return {
    status,
    error,
    micEnabled,
    camEnabled,
    hasTurnServer,
    localStream,
    remoteStream,
    localLevel,
    remoteLevel,
    toggleMic,
    toggleCam,
    stopMedia: cleanup,
  };
}
