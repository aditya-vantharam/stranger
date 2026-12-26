import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { Socket } from 'socket.io-client';
import {
  ArrowLeft,
  Ban,
  Flag,
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  PhoneOff,
  Send,
  SkipForward,
  Smile,
  Video,
  VideoOff,
  AlertTriangle,
  SlidersHorizontal,
} from 'lucide-react';
import type {
  ChatMessagePayload,
  ChatMode,
  MatchFoundPayload,
  MatchPreferences,
  MatchStatus,
} from '../../shared/types';
import { useWebRTC } from '../lib/useWebRTC';

const QUICK_EMOJIS = [
  '👋', '😊', '😂', '🎉', '🔥', '❤️', '👍', '🙌',
  '🤔', '😎', '🌟', '🎵', '🎮', '☕', '🌍', '✨',
  '😮', '😢', '🙏', '💯',
];

interface ChatRoomProps {
  socket: Socket | null;
  socketConnected: boolean;
  mode: ChatMode;
  preferences: MatchPreferences;
  status: MatchStatus;
  match: MatchFoundPayload | null;
  endReason: string | null;
  messages: ChatMessagePayload[];
  partnerTyping: boolean;
  onBackHome: () => void;
  onOpenPreferences: () => void;
  onSendMessage: (text: string) => Promise<boolean>;
  onTypingChange: (isTyping: boolean) => void;
  onNext: () => void;
  onEndChat: () => void;
  onRetryMatch: () => void;
  onCancelQueue: () => void;
  onOpenReport: () => void;
  onBlock: () => void;
  onlineCount: number | null;
}

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function ChatRoom({
  socket,
  socketConnected,
  mode,
  preferences,
  status,
  match,
  endReason,
  messages,
  partnerTyping,
  onBackHome,
  onOpenPreferences,
  onSendMessage,
  onTypingChange,
  onNext,
  onEndChat,
  onRetryMatch,
  onCancelQueue,
  onOpenReport,
  onBlock,
  onlineCount,
}: ChatRoomProps) {
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [showEmoji, setShowEmoji] = useState(false);
  const [showCompanionChat, setShowCompanionChat] = useState(mode === 'text');
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const typingTimeoutRef = useRef<number | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);

  const rtcEnabled = status === 'matched' && Boolean(match?.roomId) && mode !== 'text';
  const rtc = useWebRTC({
    socket,
    roomId: match?.roomId ?? null,
    mode,
    initiator: Boolean(match?.initiator),
    enabled: rtcEnabled,
  });

  useEffect(() => {
    setShowCompanionChat(mode === 'text');
  }, [mode]);

  useEffect(() => {
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = rtc.localStream;
    }
  }, [rtc.localStream]);

  useEffect(() => {
    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = rtc.remoteStream;
    }
    if (remoteAudioRef.current) {
      remoteAudioRef.current.srcObject = rtc.remoteStream;
    }
  }, [rtc.remoteStream]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, partnerTyping]);

  useEffect(() => {
    return () => {
      if (typingTimeoutRef.current) window.clearTimeout(typingTimeoutRef.current);
    };
  }, []);

  const handleDraftChange = (val: string) => {
    setDraft(val);
    if (status !== 'matched') return;
    onTypingChange(val.trim().length > 0);
    if (typingTimeoutRef.current) window.clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = window.setTimeout(() => {
      onTypingChange(false);
    }, 1800);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!draft.trim() || sending || status !== 'matched') return;
    const text = draft;
    setSending(true);
    setShowEmoji(false);
    onTypingChange(false);
    const ok = await onSendMessage(text);
    if (ok) setDraft('');
    setSending(false);
  };

  const statusHeadline =
    !socketConnected
      ? 'Reconnecting...'
      : status === 'queued'
        ? 'Finding someone...'
        : status === 'matched'
          ? 'Stranger connected!'
          : status === 'ended'
            ? endReason ?? 'Conversation ended'
            : 'Ready to connect';

  const rtcBadgeLabel =
    rtc.status === 'requesting-media'
      ? 'Requesting device access...'
      : rtc.status === 'waiting-peer'
        ? 'Waiting for stranger media...'
        : rtc.status === 'connecting'
          ? 'Establishing peer connection...'
          : rtc.status === 'connected'
            ? 'Peer connection active'
            : rtc.status === 'permission-denied'
              ? 'Permission denied'
              : rtc.status === 'no-device'
                ? 'Device not found'
                : rtc.status === 'failed'
                  ? 'Connection failed'
                  : 'Standby';

  const ModeIcon = mode === 'video' ? Video : mode === 'voice' ? Mic : MessageSquare;

  return (
    <div className="flex h-[calc(100vh-4rem)] flex-col bg-[#070B16]">
      {/* Hidden audio sink for voice-only mode */}
      {mode === 'voice' && <audio ref={remoteAudioRef} autoPlay playsInline />}

      {/* Sub-header room bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 bg-[#0A0F20] px-4 py-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Home
          </button>

          <div className="min-w-0">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <ModeIcon className="h-4 w-4 shrink-0 text-violet-300" />
              <span className="truncate">{statusHeadline}</span>
            </div>
            <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-400">
              <span className="capitalize">{mode} chat</span>
              <span aria-hidden="true">·</span>
              <span>{preferences.language || 'Worldwide'}</span>
              {match?.sharedInterests && match.sharedInterests.length > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-violet-300">
                    Shared: {match.sharedInterests.join(', ')}
                  </span>
                </>
              )}
              {!socketConnected && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-amber-300">Offline — retrying</span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {mode !== 'text' && (
            <button
              type="button"
              onClick={() => setShowCompanionChat((prev) => !prev)}
              className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
            >
              <MessageSquare className="h-3.5 w-3.5" />
              {showCompanionChat ? 'Hide Chat' : 'Chat'}
            </button>
          )}

          <button
            type="button"
            onClick={onOpenPreferences}
            className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white"
            title="Change preferences"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Preferences</span>
          </button>

          {status === 'matched' && (
            <>
              <button
                type="button"
                onClick={onOpenReport}
                className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-rose-500/50 hover:bg-rose-950/40 hover:text-rose-200"
                title="Report stranger"
              >
                <Flag className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Report</span>
              </button>
              <button
                type="button"
                onClick={onBlock}
                className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-rose-500/50 hover:bg-rose-950/40 hover:text-rose-200"
                title="Block stranger"
              >
                <Ban className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Block</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Media stage for Voice / Video */}
        {mode !== 'text' && (
          <div className="relative flex min-w-0 flex-1 flex-col bg-[#050812]">
            {status === 'queued' && (
              <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
                <Loader2 className="h-10 w-10 animate-spin text-violet-400" />
                <h2 className="mt-5 text-xl font-bold text-white">Finding someone...</h2>
                <p className="mt-2 max-w-md text-sm text-slate-400">
                  Waiting for another real user to join the {mode} chat queue.
                  {onlineCount !== null && onlineCount <= 1
                    ? ' Tip: open a second browser tab or window to test live matching immediately.'
                    : ''}
                </p>
                <button
                  type="button"
                  onClick={onCancelQueue}
                  className="mt-6 cursor-pointer rounded-xl border border-slate-700 px-5 py-2.5 text-sm font-medium text-slate-300 hover:bg-slate-800 hover:text-white"
                >
                  Cancel Search
                </button>
              </div>
            )}

            {status === 'ended' && (
              <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
                <PhoneOff className="h-10 w-10 text-slate-500" />
                <h2 className="mt-4 text-xl font-bold text-white">
                  {endReason ?? 'Conversation ended'}
                </h2>
                <p className="mt-2 max-w-md text-sm text-slate-400">
                  Your media tracks have stopped and temporary messages were cleared.
                </p>
                <div className="mt-6 flex flex-wrap justify-center gap-3">
                  <button
                    type="button"
                    onClick={onRetryMatch}
                    className="cursor-pointer rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-6 py-2.5 text-sm font-semibold text-white hover:from-violet-500 hover:to-indigo-500"
                  >
                    Find Another Stranger
                  </button>
                  <button
                    type="button"
                    onClick={onBackHome}
                    className="cursor-pointer rounded-xl border border-slate-700 px-5 py-2.5 text-sm font-medium text-slate-300 hover:bg-slate-800 hover:text-white"
                  >
                    Back Home
                  </button>
                </div>
              </div>
            )}

            {status === 'matched' && mode === 'video' && (
              <div className="relative flex-1 overflow-hidden p-3 sm:p-5">
                <div className="relative h-full w-full overflow-hidden rounded-2xl border border-slate-800 bg-[#0b1020]">
                  <video
                    ref={remoteVideoRef}
                    autoPlay
                    playsInline
                    className={`h-full w-full object-cover transition-opacity duration-200 ${
                      rtc.status === 'connected' && rtc.remoteStream ? 'opacity-100' : 'opacity-0'
                    }`}
                  />

                  {/* Honest state overlay until WebRTC peer connection actually connects */}
                  {!(rtc.status === 'connected' && rtc.remoteStream) && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
                      {rtc.error ? (
                        <>
                          <AlertTriangle className="h-10 w-10 text-amber-400" />
                          <p className="mt-3 text-base font-semibold text-white">
                            {rtcBadgeLabel}
                          </p>
                          <p className="mt-2 max-w-md text-sm text-slate-300">{rtc.error}</p>
                          <div className="mt-5 flex flex-wrap justify-center gap-2.5">
                            <button
                              type="button"
                              onClick={() => setShowCompanionChat(true)}
                              className="cursor-pointer rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-medium text-slate-100 hover:bg-slate-800"
                            >
                              Open Text Chat
                            </button>
                            <button
                              type="button"
                              onClick={onNext}
                              className="cursor-pointer rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:from-violet-500 hover:to-indigo-500"
                            >
                              Try Next Stranger
                            </button>
                          </div>
                        </>
                      ) : (
                        <>
                          <Loader2 className="h-9 w-9 animate-spin text-violet-400" />
                          <p className="mt-3 text-base font-semibold text-white">
                            {rtcBadgeLabel}
                          </p>
                          <p className="mt-1.5 max-w-sm text-xs text-slate-400">
                            Video is only shown once the direct peer-to-peer WebRTC link is established.
                          </p>
                        </>
                      )}
                    </div>
                  )}

                  {/* Scrim status label */}
                  <div className="pointer-events-none absolute top-4 left-4 rounded-lg bg-black/60 px-3 py-1.5 text-xs font-medium text-slate-100 backdrop-blur-sm">
                    {rtcBadgeLabel}
                  </div>

                  {/* Local preview picture-in-picture */}
                  <div className="absolute right-4 bottom-4 h-32 w-44 overflow-hidden rounded-xl border border-slate-700/80 bg-slate-950 shadow-xl sm:h-40 sm:w-56">
                    <video
                      ref={localVideoRef}
                      autoPlay
                      muted
                      playsInline
                      className={`h-full w-full -scale-x-100 object-cover ${
                        rtc.localStream && rtc.camEnabled ? 'opacity-100' : 'opacity-0'
                      }`}
                    />
                    {(!rtc.localStream || !rtc.camEnabled) && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center text-xs text-slate-400">
                        <VideoOff className="h-5 w-5" />
                        <span className="mt-1">
                          {rtc.localStream ? 'Camera off' : 'No camera feed'}
                        </span>
                      </div>
                    )}
                    <span className="absolute bottom-2 left-2 rounded bg-black/65 px-1.5 py-0.5 text-[10px] font-medium text-slate-200">
                      You
                    </span>
                  </div>
                </div>
              </div>
            )}

            {status === 'matched' && mode === 'voice' && (
              <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
                <div className="flex w-full max-w-md flex-col items-center gap-8 sm:flex-row sm:justify-center">
                  {/* Remote audio indicator driven by real AnalyserNode energy */}
                  <div className="flex flex-col items-center">
                    <div
                      className="flex h-24 w-24 items-center justify-center rounded-full border border-violet-500/40 bg-violet-600/15 transition-transform duration-100"
                      style={{
                        transform: `scale(${1 + rtc.remoteLevel * 0.22})`,
                      }}
                    >
                      <Mic className="h-8 w-8 text-violet-300" />
                    </div>
                    <span className="mt-3 text-sm font-semibold text-white">Stranger</span>
                    <span className="mt-0.5 text-xs text-slate-400">{rtcBadgeLabel}</span>
                  </div>

                  {/* Local audio indicator */}
                  <div className="flex flex-col items-center">
                    <div
                      className={`flex h-20 w-20 items-center justify-center rounded-full border transition-transform duration-100 ${
                        rtc.micEnabled
                          ? 'border-indigo-500/40 bg-indigo-600/15'
                          : 'border-rose-500/40 bg-rose-950/30'
                      }`}
                      style={{
                        transform: rtc.micEnabled
                          ? `scale(${1 + rtc.localLevel * 0.22})`
                          : 'scale(1)',
                      }}
                    >
                      {rtc.micEnabled ? (
                        <Mic className="h-7 w-7 text-indigo-300" />
                      ) : (
                        <MicOff className="h-7 w-7 text-rose-300" />
                      )}
                    </div>
                    <span className="mt-3 text-sm font-semibold text-white">You</span>
                    <span className="mt-0.5 text-xs text-slate-400">
                      {rtc.micEnabled ? 'Microphone on' : 'Muted'}
                    </span>
                  </div>
                </div>

                {rtc.error && (
                  <div className="mt-6 max-w-md rounded-xl border border-amber-500/35 bg-amber-950/25 px-4 py-3 text-xs text-amber-200">
                    <p>{rtc.error}</p>
                    <button
                      type="button"
                      onClick={() => setShowCompanionChat(true)}
                      className="mt-3 cursor-pointer rounded-lg border border-amber-400/40 bg-amber-950/50 px-3 py-1.5 text-xs font-medium text-amber-100 hover:bg-amber-900/50"
                    >
                      Open Text Chat
                    </button>
                  </div>
                )}

                <p className="mt-6 max-w-sm text-xs text-slate-500">
                  Audio travels directly peer-to-peer via WebRTC and is never recorded.
                </p>
              </div>
            )}

            {/* Media Control Dock */}
            {status === 'matched' && (
              <div className="flex flex-wrap items-center justify-center gap-3 border-t border-slate-800/80 bg-[#0A0F20] px-4 py-3.5">
                <button
                  type="button"
                  onClick={rtc.toggleMic}
                  disabled={!rtc.localStream}
                  className={`inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium transition-colors disabled:opacity-40 ${
                    rtc.micEnabled
                      ? 'border border-slate-700 bg-slate-800/80 text-white hover:bg-slate-700'
                      : 'bg-rose-600 text-white hover:bg-rose-500'
                  }`}
                >
                  {rtc.micEnabled ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
                  {rtc.micEnabled ? 'Mute' : 'Unmute'}
                </button>

                {mode === 'video' && (
                  <button
                    type="button"
                    onClick={rtc.toggleCam}
                    disabled={!rtc.localStream}
                    className={`inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium transition-colors disabled:opacity-40 ${
                      rtc.camEnabled
                        ? 'border border-slate-700 bg-slate-800/80 text-white hover:bg-slate-700'
                        : 'bg-rose-600 text-white hover:bg-rose-500'
                    }`}
                  >
                    {rtc.camEnabled ? (
                      <Video className="h-4 w-4" />
                    ) : (
                      <VideoOff className="h-4 w-4" />
                    )}
                    {rtc.camEnabled ? 'Camera Off' : 'Camera On'}
                  </button>
                )}

                <button
                  type="button"
                  onClick={onNext}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:from-violet-500 hover:to-indigo-500"
                >
                  <SkipForward className="h-4 w-4" />
                  Next
                </button>

                <button
                  type="button"
                  onClick={onEndChat}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-950/40 px-4 py-2.5 text-sm font-medium text-rose-200 hover:bg-rose-900/50"
                >
                  <PhoneOff className="h-4 w-4" />
                  End Call
                </button>
              </div>
            )}
          </div>
        )}

        {/* Text Chat Column (Full-width in Text mode, toggleable drawer in Voice/Video) */}
        {(mode === 'text' || showCompanionChat) && (
          <div
            className={`flex min-h-0 flex-col bg-[#070B16] ${
              mode === 'text'
                ? 'mx-auto w-full max-w-4xl flex-1'
                : 'w-full border-l border-slate-800/80 sm:w-80 lg:w-96'
            }`}
          >
            {/* Message stream */}
            <div className="flex-1 space-y-3 overflow-y-auto px-4 py-5 sm:px-6">
              {status === 'queued' && mode === 'text' && (
                <div className="flex h-full flex-col items-center justify-center text-center">
                  <Loader2 className="h-10 w-10 animate-spin text-violet-400" />
                  <h2 className="mt-5 text-xl font-bold text-white">Finding someone...</h2>
                  <p className="mt-2 max-w-md text-sm text-slate-400">
                    You are in the live matchmaking queue for{' '}
                    <span className="text-slate-200">{preferences.language}</span>.
                    {onlineCount !== null && onlineCount <= 1
                      ? ' Tip: open a second browser tab or window to test live matching with yourself.'
                      : ''}
                  </p>
                  <button
                    type="button"
                    onClick={onCancelQueue}
                    className="mt-6 cursor-pointer rounded-xl border border-slate-700 px-5 py-2.5 text-sm font-medium text-slate-300 hover:bg-slate-800 hover:text-white"
                  >
                    Cancel Search
                  </button>
                </div>
              )}

              {status === 'ended' && mode === 'text' && (
                <div className="flex h-full flex-col items-center justify-center text-center">
                  <MessageSquare className="h-10 w-10 text-slate-600" />
                  <h2 className="mt-4 text-xl font-bold text-white">
                    {endReason ?? 'Conversation ended'}
                  </h2>
                  <p className="mt-2 max-w-md text-sm text-slate-400">
                    Temporary messages from this session have been cleared automatically.
                  </p>
                  <div className="mt-6 flex flex-wrap justify-center gap-3">
                    <button
                      type="button"
                      onClick={onRetryMatch}
                      className="cursor-pointer rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-6 py-2.5 text-sm font-semibold text-white hover:from-violet-500 hover:to-indigo-500"
                    >
                      Find Another Stranger
                    </button>
                    <button
                      type="button"
                      onClick={onBackHome}
                      className="cursor-pointer rounded-xl border border-slate-700 px-5 py-2.5 text-sm font-medium text-slate-300 hover:bg-slate-800 hover:text-white"
                    >
                      Back Home
                    </button>
                  </div>
                </div>
              )}

              {status === 'matched' && (
                <div className="mb-4 border-b border-slate-800/70 pb-3 text-center text-xs text-slate-400">
                  Stranger connected! Say hello. Remember not to share personal information.
                </div>
              )}

              {status === 'matched' && messages.length === 0 && mode !== 'text' && (
                <p className="pt-8 text-center text-xs text-slate-500">
                  No messages yet. Type below to chat alongside your call.
                </p>
              )}

              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${msg.isSelf ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[82%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed break-words ${
                      msg.isSelf
                        ? 'rounded-br-sm bg-gradient-to-r from-violet-600 to-indigo-600 text-white'
                        : 'rounded-bl-sm border border-slate-800 bg-slate-900/90 text-slate-100'
                    }`}
                  >
                    {msg.text}
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 px-1 text-[11px] tabular-nums text-slate-500">
                    <span>{msg.isSelf ? 'You' : 'Stranger'}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatTime(msg.timestamp)}</span>
                    {msg.moderated && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-amber-400">Filtered</span>
                      </>
                    )}
                  </div>
                </div>
              ))}

              {partnerTyping && status === 'matched' && (
                <div className="text-xs italic text-violet-300">Stranger is typing...</div>
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Composer */}
            <div className="relative border-t border-slate-800/80 bg-[#0A0F20] px-4 py-3 sm:px-5">
              {showEmoji && (
                <div className="sc-panel-solid absolute right-4 bottom-full mb-2 grid grid-cols-5 gap-1 rounded-xl border border-slate-700 p-2 shadow-2xl">
                  {QUICK_EMOJIS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => handleDraftChange(draft + emoji)}
                      className="cursor-pointer rounded-lg p-1.5 text-lg transition-colors hover:bg-slate-800"
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              )}

              <form onSubmit={handleSubmit} className="flex items-center gap-2">
                {mode === 'text' && status === 'matched' && (
                  <button
                    type="button"
                    onClick={onNext}
                    title="Next stranger"
                    className="inline-flex h-10 cursor-pointer items-center gap-1.5 whitespace-nowrap shrink-0 rounded-xl border border-slate-700 bg-slate-900 px-3 text-xs font-semibold text-slate-200 transition-colors hover:border-violet-500/60 hover:text-white"
                  >
                    <SkipForward className="h-4 w-4 text-violet-300" />
                    <span className="hidden sm:inline">Next</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={status !== 'matched'}
                  onClick={() => setShowEmoji((prev) => !prev)}
                  aria-label="Toggle emoji picker"
                  className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-slate-700/80 bg-slate-900 text-slate-300 hover:bg-slate-800 hover:text-white disabled:opacity-40"
                >
                  <Smile className="h-4 w-4" />
                </button>

                <input
                  type="text"
                  value={draft}
                  disabled={status !== 'matched'}
                  onChange={(e) => handleDraftChange(e.target.value)}
                  maxLength={800}
                  placeholder={
                    status === 'matched'
                      ? 'Type a message...'
                      : status === 'queued'
                        ? 'Waiting for a match...'
                        : 'Chat ended'
                  }
                  className="h-10 min-w-0 flex-1 rounded-xl border border-slate-700/80 bg-slate-950/70 px-3.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-violet-500 focus:outline-none disabled:opacity-50"
                />

                <button
                  type="submit"
                  disabled={status !== 'matched' || !draft.trim() || sending}
                  aria-label="Send message"
                  className="inline-flex h-10 cursor-pointer items-center gap-1.5 whitespace-nowrap shrink-0 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-4 text-sm font-semibold text-white transition-all hover:from-violet-500 hover:to-indigo-500 disabled:opacity-40"
                >
                  <Send className="h-4 w-4" />
                  <span className="hidden sm:inline">Send</span>
                </button>

                {mode === 'text' && status === 'matched' && (
                  <button
                    type="button"
                    onClick={onEndChat}
                    title="End Chat"
                    className="inline-flex h-10 cursor-pointer items-center gap-1.5 whitespace-nowrap shrink-0 rounded-xl border border-rose-500/40 bg-rose-950/40 px-3 text-xs font-medium text-rose-200 hover:bg-rose-900/50"
                  >
                    <PhoneOff className="h-3.5 w-3.5" />
                    <span className="hidden md:inline">End</span>
                  </button>
                )}
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
