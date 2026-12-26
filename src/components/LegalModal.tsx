import { useState, type FormEvent } from 'react';
import { X, CheckCircle2 } from 'lucide-react';
import { api } from '../lib/api';

export type LegalPage = 'about' | 'privacy' | 'terms' | 'contact' | null;

interface LegalModalProps {
  page: LegalPage;
  onClose: () => void;
}

export function LegalModal({ page, onClose }: LegalModalProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sentMessage, setSentMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!page) return null;

  const handleContactSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setSentMessage(null);
    try {
      const res = await api.submitContact({ name, email, subject, message });
      setSentMessage(res.message);
      setName('');
      setEmail('');
      setSubject('');
      setMessage('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      setSubmitting(false);
    }
  };

  const titleMap: Record<Exclude<LegalPage, null>, string> = {
    about: 'About StrangerConnect',
    privacy: 'Privacy Policy',
    terms: 'Terms of Service',
    contact: 'Contact & Support',
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-modal-title"
    >
      <div className="sc-panel-solid relative max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-700/70 p-6 shadow-2xl sm:p-8">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className="absolute top-5 right-5 cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
        >
          <X className="h-5 w-5" />
        </button>

        <h2 id="legal-modal-title" className="text-2xl font-bold tracking-tight text-white">
          {titleMap[page]}
        </h2>

        {page === 'about' && (
          <div className="mt-5 space-y-4 text-sm leading-relaxed text-slate-300">
            <p>
              StrangerConnect is a free, browser-based platform for spontaneous one-on-one conversations with people around the world — via text, voice, or video — without requiring registration or public profiles.
            </p>
            <p>
              Real-time matchmaking runs over Socket.IO, while voice and video calls connect directly between participants using peer-to-peer WebRTC. Temporary chat messages exist only for the duration of an active session and clear automatically when the conversation ends.
            </p>
            <p>
              Our focus is simplicity, mutual respect, and privacy-first architecture. Optional language and interest preferences help spark better conversations without asking for your precise location or personal identity.
            </p>
          </div>
        )}

        {page === 'privacy' && (
          <div className="mt-5 space-y-4 text-sm leading-relaxed text-slate-300">
            <div>
              <h3 className="font-semibold text-white">Anonymous sessions only</h3>
              <p className="mt-1">
                We assign a temporary random session identifier when you start chatting. We do not collect names, phone numbers, precise GPS locations, or social logins.
              </p>
            </div>
            <div>
              <h3 className="font-semibold text-white">No chat or media recording</h3>
              <p className="mt-1">
                Temporary text messages are relayed live between connected participants and are not archived in our database. Voice and video streams travel peer-to-peer via WebRTC and are never recorded.
              </p>
            </div>
            <div>
              <h3 className="font-semibold text-white">Safety & moderation records</h3>
              <p className="mt-1">
                When you report or block another session, we store only the report category, optional description, anonymous session IDs, and timestamp so moderators can keep the platform safe. Client IP addresses used for rate limiting are one-way hashed.
              </p>
            </div>
            <div>
              <h3 className="font-semibold text-white">Data retention</h3>
              <p className="mt-1">
                Inactive anonymous sessions automatically expire after 24 hours.
              </p>
            </div>
          </div>
        )}

        {page === 'terms' && (
          <div className="mt-5 space-y-4 text-sm leading-relaxed text-slate-300">
            <div>
              <h3 className="font-semibold text-white">18+ Age Requirement</h3>
              <p className="mt-1">
                You must be at least 18 years old to use StrangerConnect. Any session suspected of involving a minor may be reported and suspended immediately.
              </p>
            </div>
            <div>
              <h3 className="font-semibold text-white">Acceptable Use</h3>
              <p className="mt-1">
                Harassment, hate speech, threats, explicit non-consensual behavior, spam, phishing links, and illegal activity are strictly prohibited. Automated abuse filters and human moderators may suspend offending sessions.
              </p>
            </div>
            <div>
              <h3 className="font-semibold text-white">User Responsibility</h3>
              <p className="mt-1">
                Never share sensitive personal details (home address, financial information, passwords, or private documents) with strangers online. Use the Disconnect, Block, or Report controls anytime you feel uncomfortable.
              </p>
            </div>
          </div>
        )}

        {page === 'contact' && (
          <div className="mt-5">
            {sentMessage ? (
              <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/30 p-5 text-sm text-emerald-100">
                <div className="flex items-center gap-2 font-semibold">
                  <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                  Message received
                </div>
                <p className="mt-1.5 text-emerald-200/90">{sentMessage}</p>
              </div>
            ) : (
              <form onSubmit={handleContactSubmit} className="space-y-4">
                <p className="text-sm text-slate-400">
                  Have feedback, a safety concern, or a deployment inquiry? Send a note to the StrangerConnect team.
                </p>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="c-name" className="mb-1 block text-xs font-medium text-slate-300">
                      Name
                    </label>
                    <input
                      id="c-name"
                      type="text"
                      required
                      minLength={2}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full rounded-xl border border-slate-700 bg-slate-950/70 px-3.5 py-2.5 text-sm text-slate-100 focus:border-violet-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="c-email" className="mb-1 block text-xs font-medium text-slate-300">
                      Email
                    </label>
                    <input
                      id="c-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full rounded-xl border border-slate-700 bg-slate-950/70 px-3.5 py-2.5 text-sm text-slate-100 focus:border-violet-500 focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="c-subject" className="mb-1 block text-xs font-medium text-slate-300">
                    Subject
                  </label>
                  <input
                    id="c-subject"
                    type="text"
                    required
                    minLength={3}
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950/70 px-3.5 py-2.5 text-sm text-slate-100 focus:border-violet-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="c-msg" className="mb-1 block text-xs font-medium text-slate-300">
                    Message
                  </label>
                  <textarea
                    id="c-msg"
                    rows={4}
                    required
                    minLength={10}
                    maxLength={1500}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    className="w-full resize-none rounded-xl border border-slate-700 bg-slate-950/70 px-3.5 py-2.5 text-sm text-slate-100 focus:border-violet-500 focus:outline-none"
                  />
                </div>
                {error && <p className="text-xs text-rose-400">{error}</p>}
                <div className="flex justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={onClose}
                    className="cursor-pointer rounded-xl border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:bg-slate-800"
                  >
                    Close
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="cursor-pointer rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:from-violet-500 hover:to-indigo-500 disabled:opacity-60"
                  >
                    {submitting ? 'Sending...' : 'Send Message'}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
