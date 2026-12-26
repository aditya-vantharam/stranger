import { useState } from 'react';
import {
  MessageSquare,
  Mic,
  Video,
  ArrowRight,
  ShieldCheck,
  Lock,
  EyeOff,
  Flag,
  Globe2,
} from 'lucide-react';
import type { ChatMode, PublicStats } from '../../shared/types';
import type { LegalPage } from './LegalModal';

interface HomepageProps {
  stats: PublicStats | null;
  socketConnected: boolean;
  onStartMode: (mode: ChatMode) => void;
  onOpenLegal: (page: Exclude<LegalPage, null>) => void;
  onOpenAdmin: () => void;
}

const HERO_IMAGE = '/src/assets/images/strangerconnect_hero_globe_1798302318625.jpg';
const PRIVACY_IMAGE = '/src/assets/images/strangerconnect_privacy_visual_1798302318156.jpg';

export function Homepage({
  stats,
  socketConnected,
  onStartMode,
  onOpenLegal,
  onOpenAdmin,
}: HomepageProps) {
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [privacyImgFailed, setPrivacyImgFailed] = useState(false);

  return (
    <main>
      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-slate-800/60">
        <div className="mx-auto grid max-w-6xl items-stretch gap-10 px-5 pt-14 pb-16 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:pt-20 lg:pb-24">
          <div className="flex flex-col justify-center lg:col-span-6">
            {socketConnected && stats !== null && (
              <div className="mb-5 flex items-center gap-2.5 text-xs font-medium text-violet-200">
                <span className="tabular-nums">
                  {stats.onlineUsers} {stats.onlineUsers === 1 ? 'person' : 'people'} online now
                </span>
                <span aria-hidden="true" className="text-slate-600">
                  ·
                </span>
                <span className="text-slate-400">Free &amp; anonymous</span>
                <span aria-hidden="true" className="text-slate-600">
                  ·
                </span>
                <span className="text-slate-400">18+ only</span>
              </div>
            )}

            <h1 className="font-display text-[clamp(2.35rem,4.4vw,3.85rem)] font-bold leading-[1.08] tracking-tight text-white">
              Meet Strangers. Make Connections.
            </h1>

            <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg">
              Start an instant one-on-one text, voice, or video conversation with someone new anywhere in the world. No account, no profile, and nothing recorded.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => onStartMode('text')}
                className="inline-flex cursor-pointer items-center gap-2.5 whitespace-nowrap shrink-0 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-7 py-3.5 text-base font-semibold text-white shadow-lg shadow-violet-950/50 transition-all duration-150 hover:from-violet-500 hover:to-indigo-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400"
              >
                Start Chatting
                <ArrowRight className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => onStartMode('video')}
                className="inline-flex cursor-pointer items-center gap-2 whitespace-nowrap shrink-0 rounded-xl border border-slate-700/80 bg-slate-900/60 px-5 py-3.5 text-sm font-semibold text-slate-200 transition-colors hover:border-violet-500/60 hover:bg-slate-800/70 hover:text-white"
              >
                <Video className="h-4 w-4 text-violet-300" />
                Video Chat
              </button>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-400">
              <span>No sign-up required</span>
              <span aria-hidden="true">·</span>
              <span>Peer-to-peer WebRTC</span>
              <span aria-hidden="true">·</span>
              <span>Messages clear on exit</span>
            </div>
          </div>

          <div className="relative lg:col-span-6">
            <div className="relative h-64 w-full overflow-hidden rounded-2xl border border-slate-800/80 bg-gradient-to-br from-[#0e1530] via-[#17123a] to-[#090d1f] sm:h-80 lg:h-full lg:min-h-[380px]">
              {!heroImgFailed ? (
                <img
                  src={HERO_IMAGE}
                  alt="Abstract architectural visualization of anonymous conversations connecting across the globe"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgFailed(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center p-8 text-center">
                  <Globe2 className="h-12 w-12 text-violet-400/70" />
                  <p className="mt-3 text-sm text-slate-300">
                    Global anonymous conversations
                  </p>
                </div>
              )}
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#070B16]/85 via-[#070B16]/15 to-transparent" />
              <div className="absolute right-5 bottom-5 left-5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-200">
                <span>Live Socket.IO matchmaking &amp; WebRTC signaling</span>
                {socketConnected && stats !== null && (
                  <span className="font-mono tabular-nums text-violet-200">
                    {stats.activeTextChats + stats.activeVoiceChats + stats.activeVideoChats} active{' '}
                    {stats.activeTextChats + stats.activeVoiceChats + stats.activeVideoChats === 1
                      ? 'chat'
                      : 'chats'}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Modes Section */}
      <section id="modes" className="mx-auto max-w-6xl px-5 py-16 sm:px-6 lg:py-24">
        <div className="max-w-2xl">
          <h2 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
            Three ways to talk
          </h2>
          <p className="mt-3 text-base text-slate-400">
            Pick the comfort level that fits your mood. Switch modes or disconnect at any moment with one click.
          </p>
        </div>

        <div className="mt-10 grid gap-5 lg:grid-cols-12">
          {/* Primary wide card: Text Chat */}
          <div className="sc-panel flex flex-col justify-between rounded-2xl p-7 transition-colors hover:border-violet-500/40 lg:col-span-5">
            <div>
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-violet-600/20 text-violet-300">
                <MessageSquare className="h-5 w-5" />
              </div>
              <h3 className="mt-6 text-xl font-bold text-white">Text Chat</h3>
              <p className="mt-2.5 text-sm leading-relaxed text-slate-300">
                Real-time messaging with typing indicators, timestamps, emoji picker, and optional interest matching. Conversation history clears the instant you leave.
              </p>
            </div>
            <div className="mt-8 flex items-center justify-between border-t border-slate-800/80 pt-5">
              <span className="text-xs text-slate-400">
                {socketConnected && stats !== null ? (
                  <span className="tabular-nums">
                    {stats.activeTextChats} active {stats.activeTextChats === 1 ? 'room' : 'rooms'}
                  </span>
                ) : (
                  'Instant start'
                )}
              </span>
              <button
                type="button"
                onClick={() => onStartMode('text')}
                className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap shrink-0 text-sm font-semibold text-violet-300 transition-colors hover:text-violet-200"
              >
                Start Text
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Voice Chat */}
          <div className="sc-panel flex flex-col justify-between rounded-2xl p-7 transition-colors hover:border-violet-500/40 lg:col-span-3">
            <div>
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-600/20 text-indigo-300">
                <Mic className="h-5 w-5" />
              </div>
              <h3 className="mt-6 text-xl font-bold text-white">Voice Chat</h3>
              <p className="mt-2.5 text-sm leading-relaxed text-slate-300">
                Speak directly over WebRTC audio with live mute controls and no camera required.
              </p>
            </div>
            <div className="mt-8 flex items-center justify-between border-t border-slate-800/80 pt-5">
              <span className="text-xs text-slate-400">
                {socketConnected && stats !== null ? (
                  <span className="tabular-nums">
                    {stats.activeVoiceChats} active
                  </span>
                ) : (
                  'Mic only'
                )}
              </span>
              <button
                type="button"
                onClick={() => onStartMode('voice')}
                className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap shrink-0 text-sm font-semibold text-indigo-300 transition-colors hover:text-indigo-200"
              >
                Start Voice
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Video Chat */}
          <div className="sc-panel flex flex-col justify-between rounded-2xl p-7 transition-colors hover:border-violet-500/40 lg:col-span-4">
            <div>
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-purple-600/20 text-purple-300">
                <Video className="h-5 w-5" />
              </div>
              <h3 className="mt-6 text-xl font-bold text-white">Video Chat</h3>
              <p className="mt-2.5 text-sm leading-relaxed text-slate-300">
                Face-to-face peer-to-peer WebRTC calls with camera and microphone controls, STUN/TURN support, and optional companion text messaging.
              </p>
            </div>
            <div className="mt-8 flex items-center justify-between border-t border-slate-800/80 pt-5">
              <span className="text-xs text-slate-400">
                {socketConnected && stats !== null ? (
                  <span className="tabular-nums">
                    {stats.activeVideoChats} active
                  </span>
                ) : (
                  'Camera + mic'
                )}
              </span>
              <button
                type="button"
                onClick={() => onStartMode('video')}
                className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap shrink-0 text-sm font-semibold text-purple-300 transition-colors hover:text-purple-200"
              >
                Start Video
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section
        id="how-it-works"
        className="border-y border-slate-800/60 bg-[#0A0F20]/50"
      >
        <div className="mx-auto max-w-6xl px-5 py-16 sm:px-6 lg:py-20">
          <h2 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
            How matchmaking works
          </h2>
          <div className="mt-10 grid gap-8 md:grid-cols-3">
            <div className="border-t border-slate-800 pt-5">
              <p className="font-mono text-xs tabular-nums text-violet-300">01</p>
              <h3 className="mt-2 text-lg font-semibold text-white">
                Start an anonymous session
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">
                Confirm you are 18+ and choose Text, Voice, or Video. The server issues a temporary session token with no account needed.
              </p>
            </div>
            <div className="border-t border-slate-800 pt-5">
              <p className="font-mono text-xs tabular-nums text-violet-300">02</p>
              <h3 className="mt-2 text-lg font-semibold text-white">
                Match worldwide or by topic
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">
                Optionally pick a language and shared interests, or skip straight to worldwide random matching while avoiding recent repeats.
              </p>
            </div>
            <div className="border-t border-slate-800 pt-5">
              <p className="font-mono text-xs tabular-nums text-violet-300">03</p>
              <h3 className="mt-2 text-lg font-semibold text-white">
                Talk, skip, or end anytime
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">
                Press Next to immediately meet someone new, or End Chat to clear the temporary room and disconnect cleanly.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Privacy & Safety Section */}
      <section id="safety" className="mx-auto max-w-6xl px-5 py-16 sm:px-6 lg:py-24">
        <div className="grid items-stretch gap-10 lg:grid-cols-12 lg:gap-14">
          <div className="lg:col-span-5">
            <div className="h-64 w-full overflow-hidden rounded-2xl border border-slate-800/80 bg-[#0d1326] sm:h-80 lg:h-full lg:min-h-[340px]">
              {!privacyImgFailed ? (
                <img
                  src={PRIVACY_IMAGE}
                  alt="Frosted dark glass geometric prisms symbolizing privacy and moderation boundaries"
                  referrerPolicy="no-referrer"
                  onError={() => setPrivacyImgFailed(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center">
                  <ShieldCheck className="h-14 w-14 text-violet-400/60" />
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-col justify-center lg:col-span-7">
            <h2 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
              Built for safety and privacy
            </h2>
            <p className="mt-3 text-base leading-relaxed text-slate-400">
              Anonymous chat only works when people feel protected. Every conversation includes immediate controls and server-side safeguards.
            </p>

            <div className="mt-8 grid gap-6 sm:grid-cols-2">
              <div className="flex gap-3.5">
                <EyeOff className="mt-0.5 h-5 w-5 shrink-0 text-violet-300" />
                <div>
                  <h3 className="text-sm font-semibold text-white">No recordings or history</h3>
                  <p className="mt-1 text-sm text-slate-400">
                    Text messages clear when you disconnect. Voice and video streams are never recorded.
                  </p>
                </div>
              </div>
              <div className="flex gap-3.5">
                <Lock className="mt-0.5 h-5 w-5 shrink-0 text-violet-300" />
                <div>
                  <h3 className="text-sm font-semibold text-white">Location stays private</h3>
                  <p className="mt-1 text-sm text-slate-400">
                    We never display your precise location, IP address, or personal details to strangers.
                  </p>
                </div>
              </div>
              <div className="flex gap-3.5">
                <Flag className="mt-0.5 h-5 w-5 shrink-0 text-violet-300" />
                <div>
                  <h3 className="text-sm font-semibold text-white">Report &amp; block anytime</h3>
                  <p className="mt-1 text-sm text-slate-400">
                    Reports are stored separately from chat content so moderators can act promptly.
                  </p>
                </div>
              </div>
              <div className="flex gap-3.5">
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-violet-300" />
                <div>
                  <h3 className="text-sm font-semibold text-white">18+ &amp; spam protection</h3>
                  <p className="mt-1 text-sm text-slate-400">
                    Rate limits, abuse filters, and explicit age confirmation protect active rooms.
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-9 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => onStartMode('text')}
                className="inline-flex cursor-pointer items-center gap-2 whitespace-nowrap shrink-0 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-6 py-3 text-sm font-semibold text-white transition-all hover:from-violet-500 hover:to-indigo-500"
              >
                Start Chatting Now
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onOpenLegal('terms')}
                className="cursor-pointer whitespace-nowrap shrink-0 text-sm font-medium text-slate-400 underline underline-offset-4 transition-colors hover:text-white"
              >
                Read community guidelines
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-800/70 bg-[#050811]">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-5 py-10 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div>
            <div className="font-display text-base font-bold text-white">StrangerConnect</div>
            <p className="mt-1 text-xs text-slate-500">
              Free anonymous conversations for adults 18+. © {new Date().getFullYear()} StrangerConnect.
            </p>
          </div>
          <nav className="flex flex-wrap items-center gap-6 text-sm text-slate-400">
            <button
              type="button"
              onClick={() => onOpenLegal('about')}
              className="cursor-pointer transition-colors hover:text-white"
            >
              About
            </button>
            <button
              type="button"
              onClick={() => onOpenLegal('privacy')}
              className="cursor-pointer transition-colors hover:text-white"
            >
              Privacy Policy
            </button>
            <button
              type="button"
              onClick={() => onOpenLegal('terms')}
              className="cursor-pointer transition-colors hover:text-white"
            >
              Terms
            </button>
            <button
              type="button"
              onClick={() => onOpenLegal('contact')}
              className="cursor-pointer transition-colors hover:text-white"
            >
              Contact
            </button>
            <button
              type="button"
              onClick={onOpenAdmin}
              className="cursor-pointer transition-colors hover:text-violet-300 md:hidden"
            >
              Admin
            </button>
          </nav>
        </div>
      </footer>
    </main>
  );
}
