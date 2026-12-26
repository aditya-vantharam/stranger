import { useState, type FormEvent } from 'react';
import {
  MessageSquare,
  Mic,
  Video,
  X,
  Plus,
  Globe2,
  ShieldCheck,
  ArrowRight,
} from 'lucide-react';
import {
  SUGGESTED_INTERESTS,
  SUPPORTED_LANGUAGES,
  type ChatMode,
  type MatchPreferences,
} from '../../shared/types';

interface PreferencesModalProps {
  open: boolean;
  initialMode: ChatMode;
  initialPreferences: MatchPreferences;
  ageAlreadyConfirmed: boolean;
  loading: boolean;
  onClose: () => void;
  onStart: (mode: ChatMode, preferences: MatchPreferences, skipPreferences: boolean) => void;
}

const MODE_OPTIONS: Array<{
  id: ChatMode;
  label: string;
  desc: string;
  icon: typeof MessageSquare;
}> = [
  {
    id: 'text',
    label: 'Text Chat',
    desc: 'Instant anonymous messages',
    icon: MessageSquare,
  },
  {
    id: 'voice',
    label: 'Voice Chat',
    desc: 'WebRTC microphone call',
    icon: Mic,
  },
  {
    id: 'video',
    label: 'Video Chat',
    desc: 'Peer-to-peer camera call',
    icon: Video,
  },
];

export function PreferencesModal({
  open,
  initialMode,
  initialPreferences,
  ageAlreadyConfirmed,
  loading,
  onClose,
  onStart,
}: PreferencesModalProps) {
  const [mode, setMode] = useState<ChatMode>(initialMode);
  const [language, setLanguage] = useState<string>(initialPreferences.language || 'Worldwide');
  const [interests, setInterests] = useState<string[]>(initialPreferences.interests);
  const [customTag, setCustomTag] = useState('');
  const [ageConfirmed, setAgeConfirmed] = useState(ageAlreadyConfirmed);
  const [ageError, setAgeError] = useState('');

  if (!open) return null;

  const toggleInterest = (tag: string) => {
    setInterests((prev) => {
      const exists = prev.some((t) => t.toLowerCase() === tag.toLowerCase());
      if (exists) return prev.filter((t) => t.toLowerCase() !== tag.toLowerCase());
      if (prev.length >= 8) return prev;
      return [...prev, tag];
    });
  };

  const addCustomTag = () => {
    const cleaned = customTag.trim().replace(/[^a-zA-Z0-9\s\-+#]/g, '').slice(0, 24);
    if (!cleaned) return;
    if (interests.length >= 8) return;
    if (!interests.some((t) => t.toLowerCase() === cleaned.toLowerCase())) {
      setInterests((prev) => [...prev, cleaned]);
    }
    setCustomTag('');
  };

  const handleSubmit = (e: FormEvent, skipPrefs = false) => {
    e.preventDefault();
    if (!ageConfirmed) {
      setAgeError('Please confirm that you are 18 years or older before joining a chat.');
      return;
    }
    setAgeError('');
    if (skipPrefs) {
      onStart(mode, { language: 'Worldwide', interests: [] }, true);
    } else {
      onStart(mode, { language, interests }, false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pref-modal-title"
    >
      <div className="sc-panel-solid relative max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-700/60 p-6 shadow-2xl sm:p-8">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close preferences"
          className="absolute top-5 right-5 cursor-pointer rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white"
        >
          <X className="h-5 w-5" />
        </button>

        <h2 id="pref-modal-title" className="text-2xl font-bold tracking-tight text-white">
          Start a Conversation
        </h2>
        <p className="mt-1.5 text-sm text-slate-400">
          Choose how you want to talk. Preferences are optional and never reveal your location.
        </p>

        <form onSubmit={(e) => handleSubmit(e, false)} className="mt-6 space-y-6">
          {/* Mode selector */}
          <div>
            <label className="mb-2.5 block text-xs font-medium text-slate-300">
              Chat mode
            </label>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {MODE_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = mode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setMode(opt.id)}
                    className={`cursor-pointer rounded-xl border p-3.5 text-left transition-all duration-150 ${
                      active
                        ? 'border-violet-500 bg-violet-600/15 text-white'
                        : 'border-slate-800 bg-slate-900/60 text-slate-300 hover:border-slate-700 hover:bg-slate-800/60'
                    }`}
                  >
                    <Icon
                      className={`h-5 w-5 ${active ? 'text-violet-300' : 'text-slate-400'}`}
                    />
                    <div className="mt-2.5 text-sm font-semibold">{opt.label}</div>
                    <div className="mt-0.5 text-xs text-slate-400">{opt.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Language preference */}
          <div>
            <label
              htmlFor="pref-language"
              className="mb-2 flex items-center gap-2 text-xs font-medium text-slate-300"
            >
              <Globe2 className="h-3.5 w-3.5 text-violet-300" />
              Language preference (optional)
            </label>
            <select
              id="pref-language"
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="w-full rounded-xl border border-slate-700/80 bg-slate-950/70 px-3.5 py-2.5 text-sm text-slate-100 focus:border-violet-500 focus:outline-none"
            >
              {SUPPORTED_LANGUAGES.map((lang) => (
                <option key={lang} value={lang}>
                  {lang}
                </option>
              ))}
            </select>
          </div>

          {/* Interests selection */}
          <div>
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="font-medium text-slate-300">
                Shared interests (optional)
              </span>
              <span className="tabular-nums text-slate-400">{interests.length} / 8</span>
            </div>

            <div className="flex flex-wrap gap-2">
              {SUGGESTED_INTERESTS.map((tag) => {
                const selected = interests.some(
                  (item) => item.toLowerCase() === tag.toLowerCase()
                );
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleInterest(tag)}
                    className={`cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                      selected
                        ? 'border-violet-500 bg-violet-600/25 text-violet-100'
                        : 'border-slate-800 bg-slate-900/60 text-slate-300 hover:border-slate-700 hover:text-white'
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>

            <div className="mt-3 flex gap-2">
              <input
                type="text"
                value={customTag}
                onChange={(e) => setCustomTag(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addCustomTag();
                  }
                }}
                placeholder="Add custom interest"
                maxLength={24}
                className="flex-1 rounded-xl border border-slate-700/80 bg-slate-950/70 px-3.5 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-violet-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={addCustomTag}
                className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap shrink-0 rounded-xl border border-slate-700 bg-slate-800/80 px-3.5 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-700"
              >
                <Plus className="h-3.5 w-3.5" />
                Add
              </button>
            </div>

            {interests.filter((i) => !(SUGGESTED_INTERESTS as readonly string[]).includes(i))
              .length > 0 && (
              <div className="mt-2.5 flex flex-wrap gap-2">
                {interests
                  .filter((i) => !(SUGGESTED_INTERESTS as readonly string[]).includes(i))
                  .map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => toggleInterest(tag)}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-violet-500/60 bg-violet-600/20 px-2.5 py-1 text-xs text-violet-100"
                    >
                      {tag}
                      <X className="h-3 w-3" />
                    </button>
                  ))}
              </div>
            )}
          </div>

          {/* 18+ confirmation */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
            <label className="flex cursor-pointer items-start gap-3">
              <input
                type="checkbox"
                checked={ageConfirmed}
                onChange={(e) => {
                  setAgeConfirmed(e.target.checked);
                  if (e.target.checked) setAgeError('');
                }}
                className="mt-0.5 h-4 w-4 rounded border-slate-600 accent-violet-600"
              />
              <span className="text-xs leading-relaxed text-slate-300">
                <strong className="font-semibold text-white">I confirm I am 18 or older.</strong>{' '}
                I agree to follow StrangerConnect safety guidelines and treat strangers respectfully.
                Conversations are anonymous and not recorded.
              </span>
            </label>
            {ageError && <p className="mt-2 text-xs text-rose-400">{ageError}</p>}
          </div>

          {/* Actions */}
          <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <button
              type="button"
              disabled={loading}
              onClick={(e) => handleSubmit(e, true)}
              className="cursor-pointer whitespace-nowrap shrink-0 rounded-xl border border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-300 transition-colors hover:border-slate-600 hover:bg-slate-800 hover:text-white disabled:opacity-50"
            >
              Skip Preferences
            </button>

            <button
              type="submit"
              disabled={loading}
              className="inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap shrink-0 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-6 py-2.5 text-sm font-semibold text-white transition-all hover:from-violet-500 hover:to-indigo-500 disabled:opacity-60"
            >
              <ShieldCheck className="h-4 w-4" />
              {loading ? 'Starting session...' : 'Find a Stranger'}
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
