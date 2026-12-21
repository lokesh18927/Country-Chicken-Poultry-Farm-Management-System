import React from 'react';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import { ActionResult } from '../../context/FarmContext';

interface FeedbackBannerProps {
  feedback: ActionResult | null;
  onDismiss: () => void;
}

export const FeedbackBanner: React.FC<FeedbackBannerProps> = ({ feedback, onDismiss }) => {
  if (!feedback) return null;

  return (
    <div
      role="status"
      className={`flex items-center justify-between gap-3 px-4 py-3 rounded-lg border text-sm mb-5 ${
        feedback.ok
          ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
          : 'bg-red-50 border-red-200 text-red-900'
      }`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        {feedback.ok ? (
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
        ) : (
          <AlertCircle className="w-4 h-4 text-red-700 shrink-0" />
        )}
        <span className="font-medium">{feedback.message}</span>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss notification"
        className="p-1 rounded hover:bg-black/5 shrink-0"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
};
