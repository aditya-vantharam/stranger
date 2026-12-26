import { useState, type FormEvent } from 'react';
import { ShieldAlert, X } from 'lucide-react';
import type { ReportCategory } from '../../shared/types';

interface ReportModalProps {
  open: boolean;
  submitting: boolean;
  onClose: () => void;
  onSubmit: (category: ReportCategory, description: string, alsoBlock: boolean) => void;
}

const CATEGORIES: Array<{ id: ReportCategory; label: string }> = [
  { id: 'harassment', label: 'Harassment or abusive language' },
  { id: 'inappropriate_content', label: 'Inappropriate or explicit behavior' },
  { id: 'spam', label: 'Spam or automated advertising' },
  { id: 'scam_or_phishing', label: 'Scam or phishing links' },
  { id: 'underage_user', label: 'Suspected underage user (under 18)' },
  { id: 'other', label: 'Other safety concern' },
];

export function ReportModal({ open, submitting, onClose, onSubmit }: ReportModalProps) {
  const [category, setCategory] = useState<ReportCategory>('harassment');
  const [description, setDescription] = useState('');
  const [alsoBlock, setAlsoBlock] = useState(true);

  if (!open) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSubmit(category, description.trim(), alsoBlock);
    setDescription('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-modal-title"
    >
      <div className="sc-panel-solid relative w-full max-w-md rounded-2xl border border-slate-700/70 p-6 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close report dialog"
          className="absolute top-4 right-4 cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-2.5 text-rose-300">
          <ShieldAlert className="h-5 w-5" />
          <h2 id="report-modal-title" className="text-lg font-bold text-white">
            Report Stranger
          </h2>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-slate-400">
          Reports are stored separately for moderation review. StrangerConnect does not attach or archive temporary chat messages.
        </p>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="report-cat" className="mb-1.5 block text-xs font-medium text-slate-300">
              Reason
            </label>
            <select
              id="report-cat"
              value={category}
              onChange={(e) => setCategory(e.target.value as ReportCategory)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950/70 px-3 py-2.5 text-sm text-slate-100 focus:border-violet-500 focus:outline-none"
            >
              {CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="report-desc" className="mb-1.5 block text-xs font-medium text-slate-300">
              Additional details (optional)
            </label>
            <textarea
              id="report-desc"
              rows={3}
              maxLength={600}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Briefly describe what happened without sharing personal information."
              className="w-full resize-none rounded-xl border border-slate-700 bg-slate-950/70 px-3 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-violet-500 focus:outline-none"
            />
          </div>

          <label className="flex cursor-pointer items-center gap-2.5 text-xs text-slate-300">
            <input
              type="checkbox"
              checked={alsoBlock}
              onChange={(e) => setAlsoBlock(e.target.checked)}
              className="h-4 w-4 rounded border-slate-600 accent-violet-600"
            />
            Block this user and disconnect immediately
          </label>

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-xl border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:bg-slate-800 hover:text-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="cursor-pointer rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-rose-500 disabled:opacity-60"
            >
              {submitting ? 'Submitting...' : 'Submit Report'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
