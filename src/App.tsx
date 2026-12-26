import { useCallback, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import type {
  ChatMessagePayload,
  ChatMode,
  MatchFoundPayload,
  MatchPreferences,
  MatchStatus,
  PublicStats,
  ReportCategory,
} from '../shared/types';
import { api, type SessionCredentials } from './lib/api';
import { Navbar } from './components/Navbar';
import { Homepage } from './components/Homepage';
import { PreferencesModal } from './components/PreferencesModal';
import { ChatRoom } from './components/ChatRoom';
import { ReportModal } from './components/ReportModal';
import { LegalModal, type LegalPage } from './components/LegalModal';
import { AdminDashboard } from './components/AdminDashboard';
import { ToastContainer, type ToastItem } from './components/Toast';

const AGE_KEY = 'sc_age_confirmed_v1';

export default function App() {
  const [view, setView] = useState<'home' | 'chat' | 'admin'>('home');
  const [stats, setStats] = useState<PublicStats | null>(null);
  const [socketConnected, setSocketConnected] = useState(false);

  const [session, setSession] = useState<SessionCredentials | null>(null);
  const [ageConfirmed, setAgeConfirmed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(AGE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const [mode, setMode] = useState<ChatMode>('text');
  const [preferences, setPreferences] = useState<MatchPreferences>({
    language: 'Worldwide',
    interests: [],
  });
  const [prefModalOpen, setPrefModalOpen] = useState(false);
  const [startingSession, setStartingSession] = useState(false);

  const [matchStatus, setMatchStatus] = useState<MatchStatus>('idle');
  const [match, setMatch] = useState<MatchFoundPayload | null>(null);
  const [endReason, setEndReason] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessagePayload[]>([]);
  const [partnerTyping, setPartnerTyping] = useState(false);

  const [reportOpen, setReportOpen] = useState(false);
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [legalPage, setLegalPage] = useState<LegalPage>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const socketRef = useRef<Socket | null>(null);
  const sessionRef = useRef<SessionCredentials | null>(null);

  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  const notify = useCallback((type: ToastItem['type'], message: string) => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  // Connect live Socket.IO client on mount
  useEffect(() => {
    const socket = io({
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
    });
    socketRef.current = socket;

    const handleConnect = () => {
      setSocketConnected(true);
      const current = sessionRef.current;
      if (current) {
        socket.emit('session:attach', {
          sessionId: current.sessionId,
          sessionToken: current.sessionToken,
        });
      }
    };

    const handleDisconnect = () => {
      setSocketConnected(false);
    };

    const handleStats = (nextStats: PublicStats) => {
      setStats(nextStats);
    };

    const handleWaiting = () => {
      setMatchStatus('queued');
      setMatch(null);
      setMessages([]);
      setPartnerTyping(false);
      setEndReason(null);
    };

    const handleMatchFound = (payload: MatchFoundPayload) => {
      setMatch(payload);
      setMatchStatus('matched');
      setMessages([]);
      setPartnerTyping(false);
      setEndReason(null);
      notify('success', 'Stranger connected!');
    };

    const handleMatchEnded = (payload: { reason?: string }) => {
      setMatchStatus('ended');
      setMatch(null);
      setPartnerTyping(false);
      setMessages([]);
      const reasonText =
        payload?.reason === 'partner_next'
          ? 'Stranger skipped to the next chat.'
          : payload?.reason === 'partner_disconnected'
            ? 'Stranger disconnected unexpectedly.'
            : 'Stranger left the conversation.';
      setEndReason(reasonText);
      notify('info', reasonText);
    };

    const handleMessage = (incoming: ChatMessagePayload) => {
      setMessages((prev) => {
        if (prev.some((m) => m.id === incoming.id)) return prev;
        return [...prev, { ...incoming, isSelf: false }];
      });
    };

    const handleTyping = (payload: { isTyping?: boolean }) => {
      setPartnerTyping(Boolean(payload?.isTyping));
    };

    const handleTerminated = (payload: { reason?: string }) => {
      setMatchStatus('ended');
      setMatch(null);
      setMessages([]);
      setSession(null);
      setEndReason(payload?.reason ?? 'Session ended by moderation.');
      notify('error', payload?.reason ?? 'Session ended by moderation.');
    };

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on('stats:update', handleStats);
    socket.on('queue:waiting', handleWaiting);
    socket.on('match:found', handleMatchFound);
    socket.on('match:ended', handleMatchEnded);
    socket.on('chat:message', handleMessage);
    socket.on('chat:typing', handleTyping);
    socket.on('session:terminated', handleTerminated);

    return () => {
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off('stats:update', handleStats);
      socket.off('queue:waiting', handleWaiting);
      socket.off('match:found', handleMatchFound);
      socket.off('match:ended', handleMatchEnded);
      socket.off('chat:message', handleMessage);
      socket.off('chat:typing', handleTyping);
      socket.off('session:terminated', handleTerminated);
      socket.disconnect();
      socketRef.current = null;
    };
  }, [notify]);

  const joinQueue = useCallback(
    (targetMode: ChatMode, prefs: MatchPreferences) => {
      const socket = socketRef.current;
      if (!socket) {
        notify('error', 'Real-time server connection is not ready yet.');
        return;
      }
      setMatchStatus('queued');
      setMatch(null);
      setMessages([]);
      setPartnerTyping(false);
      setEndReason(null);

      socket.emit(
        'queue:join',
        {
          mode: targetMode,
          language: prefs.language,
          interests: prefs.interests,
        },
        (res?: { ok: boolean; error?: string }) => {
          if (res && !res.ok) {
            setMatchStatus('ended');
            setEndReason(res.error ?? 'Could not join matchmaking queue.');
            notify('error', res.error ?? 'Could not join matchmaking queue.');
          }
        }
      );
    },
    [notify]
  );

  const handleOpenModeModal = (targetMode: ChatMode) => {
    setMode(targetMode);
    setPrefModalOpen(true);
  };

  const handleStartWithPreferences = async (
    targetMode: ChatMode,
    chosenPrefs: MatchPreferences,
    _skipPreferences: boolean
  ) => {
    setStartingSession(true);
    try {
      let creds = sessionRef.current;
      if (!creds) {
        creds = await api.createSession({
          mode: targetMode,
          language: chosenPrefs.language,
          interests: chosenPrefs.interests,
          ageConfirmed: true,
        });
        setSession(creds);
        sessionRef.current = creds;
      }

      try {
        window.localStorage.setItem(AGE_KEY, 'true');
      } catch {
        // Ignore storage restrictions
      }
      setAgeConfirmed(true);
      setMode(targetMode);
      setPreferences(chosenPrefs);
      setPrefModalOpen(false);
      setView('chat');

      const socket = socketRef.current;
      if (socket) {
        socket.emit(
          'session:attach',
          {
            sessionId: creds.sessionId,
            sessionToken: creds.sessionToken,
          },
          (ack?: { ok: boolean; error?: string }) => {
            if (ack && !ack.ok) {
              notify('error', ack.error ?? 'Unable to verify anonymous session.');
              return;
            }
            joinQueue(targetMode, chosenPrefs);
          }
        );
      }
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Unable to start session.');
    } finally {
      setStartingSession(false);
    }
  };

  const handleSendMessage = async (text: string): Promise<boolean> => {
    const socket = socketRef.current;
    if (!socket || !match?.roomId) return false;

    return new Promise((resolve) => {
      socket.emit(
        'chat:message',
        { roomId: match.roomId, text },
        (res?: { ok: boolean; error?: string; message?: ChatMessagePayload }) => {
          if (!res || !res.ok || !res.message) {
            notify('error', res?.error ?? 'Message could not be sent.');
            resolve(false);
            return;
          }
          setMessages((prev) => {
            if (prev.some((m) => m.id === res.message!.id)) return prev;
            return [...prev, { ...res.message!, isSelf: true }];
          });
          resolve(true);
        }
      );
    });
  };

  const handleTypingChange = (isTyping: boolean) => {
    const socket = socketRef.current;
    if (!socket || !match?.roomId) return;
    socket.emit('chat:typing', { roomId: match.roomId, isTyping });
  };

  const handleNext = () => {
    const socket = socketRef.current;
    if (!socket) return;
    socket.emit('chat:next');
    joinQueue(mode, preferences);
  };

  const handleEndChat = () => {
    const socket = socketRef.current;
    socket?.emit('chat:end');
    setMatchStatus('ended');
    setMatch(null);
    setMessages([]);
    setPartnerTyping(false);
    setEndReason('You ended the conversation.');
  };

  const handleCancelQueue = () => {
    const socket = socketRef.current;
    socket?.emit('queue:cancel');
    setMatchStatus('idle');
    setView('home');
  };

  const handleBackHome = () => {
    const socket = socketRef.current;
    if (matchStatus === 'matched') {
      socket?.emit('chat:end');
    } else if (matchStatus === 'queued') {
      socket?.emit('queue:cancel');
    }
    setMatchStatus('idle');
    setMatch(null);
    setMessages([]);
    setPartnerTyping(false);
    setView('home');
  };

  const handleBlock = async () => {
    const current = sessionRef.current;
    if (!current || !match?.partnerSessionId) return;
    try {
      await api.blockUser(
        { sessionId: current.sessionId, sessionToken: current.sessionToken },
        { blockedSessionId: match.partnerSessionId, reason: 'Blocked during live conversation' }
      );
      notify('success', 'User blocked and disconnected.');
      handleEndChat();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Unable to block user.');
    }
  };

  const handleSubmitReport = async (
    category: ReportCategory,
    description: string,
    alsoBlock: boolean
  ) => {
    const current = sessionRef.current;
    if (!current || !match?.partnerSessionId) return;
    setReportSubmitting(true);
    try {
      const res = await api.submitReport(
        { sessionId: current.sessionId, sessionToken: current.sessionToken },
        {
          reportedSessionId: match.partnerSessionId,
          roomId: match.roomId,
          mode,
          category,
          description,
        }
      );
      if (alsoBlock) {
        await api.blockUser(
          { sessionId: current.sessionId, sessionToken: current.sessionToken },
          { blockedSessionId: match.partnerSessionId, reason: `Reported: ${category}` }
        );
        handleEndChat();
      }
      setReportOpen(false);
      notify('success', res.message);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Could not submit report.');
    } finally {
      setReportSubmitting(false);
    }
  };

  const handleScrollTo = (sectionId: string) => {
    if (view !== 'home') {
      handleBackHome();
      window.setTimeout(() => {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
      }, 120);
      return;
    }
    document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen text-slate-100">
      <Navbar
        currentView={view}
        onNavigate={(nextView) => {
          if (nextView === 'home') {
            handleBackHome();
          } else {
            if (matchStatus === 'matched') socketRef.current?.emit('chat:end');
            if (matchStatus === 'queued') socketRef.current?.emit('queue:cancel');
            setMatchStatus('idle');
            setMatch(null);
            setMessages([]);
            setView('admin');
          }
        }}
        onStartChatting={() => handleOpenModeModal(mode)}
        onScrollTo={handleScrollTo}
      />

      {view === 'home' && (
        <Homepage
          stats={stats}
          socketConnected={socketConnected}
          onStartMode={handleOpenModeModal}
          onOpenLegal={(page) => setLegalPage(page)}
          onOpenAdmin={() => setView('admin')}
        />
      )}

      {view === 'chat' && (
        <ChatRoom
          socket={socketRef.current}
          socketConnected={socketConnected}
          mode={mode}
          preferences={preferences}
          status={matchStatus}
          match={match}
          endReason={endReason}
          messages={messages}
          partnerTyping={partnerTyping}
          onBackHome={handleBackHome}
          onOpenPreferences={() => setPrefModalOpen(true)}
          onSendMessage={handleSendMessage}
          onTypingChange={handleTypingChange}
          onNext={handleNext}
          onEndChat={handleEndChat}
          onRetryMatch={() => joinQueue(mode, preferences)}
          onCancelQueue={handleCancelQueue}
          onOpenReport={() => setReportOpen(true)}
          onBlock={() => void handleBlock()}
          onlineCount={stats?.onlineUsers ?? null}
        />
      )}

      {view === 'admin' && (
        <AdminDashboard
          onBackHome={() => setView('home')}
          onNotify={notify}
        />
      )}

      <PreferencesModal
        key={`${mode}-${prefModalOpen ? 'open' : 'closed'}`}
        open={prefModalOpen}
        initialMode={mode}
        initialPreferences={preferences}
        ageAlreadyConfirmed={ageConfirmed}
        loading={startingSession}
        onClose={() => setPrefModalOpen(false)}
        onStart={(targetMode, prefs, skipPrefs) =>
          void handleStartWithPreferences(targetMode, prefs, skipPrefs)
        }
      />

      <ReportModal
        open={reportOpen}
        submitting={reportSubmitting}
        onClose={() => setReportOpen(false)}
        onSubmit={(cat, desc, alsoBlock) => void handleSubmitReport(cat, desc, alsoBlock)}
      />

      <LegalModal page={legalPage} onClose={() => setLegalPage(null)} />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
