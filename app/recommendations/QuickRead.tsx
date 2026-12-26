'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import StarRating from '@/components/StarRating';

type Ratings = {
  rating?: number;
  performanceRating?: number;
};

export default function QuickRead({ bookId, title }: { bookId: string; title: string }) {
  const [ratings, setRatings] = useState<Ratings>({});
  const [saved, setSaved] = useState<Ratings | null>(null);
  const [saving, setSaving] = useState(false);
  const unchanged = saved !== null && saved.rating === ratings.rating &&
    saved.performanceRating === ratings.performanceRating;

  async function markRead() {
    setSaving(true);
    try {
      const response = await fetch(`/api/books/${bookId}/annotation`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ readStatus: 'read', ...ratings }),
      });
      if (!response.ok) throw new Error('Save failed');
      setSaved(ratings);
    } catch {
      toast.error(`Could not save “${title}”. Try again.`);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div role="group" aria-label={`Rate ${title}`} className="flex flex-wrap items-center justify-between gap-2 md:flex-nowrap">
      <div className="space-y-1">
        <div role="group" aria-label="Book" className="flex items-center gap-1">
          <span className="w-8 text-xs text-gray-600">Book</span>
          <StarRating
            value={ratings.rating ?? 0}
            colorClass="text-amber-400"
            disabled={saving}
            onSelect={rating => setRatings(current => ({ ...current, rating }))}
          />
        </div>
        <div role="group" aria-label="Audio" className="flex items-center gap-1">
          <span className="w-8 text-xs text-gray-600">Audio</span>
          <StarRating
            value={ratings.performanceRating ?? 0}
            colorClass="text-emerald-500"
            disabled={saving}
            onSelect={performanceRating => setRatings(current => ({ ...current, performanceRating }))}
          />
        </div>
      </div>
      <button
        type="button"
        onClick={markRead}
        disabled={saving || unchanged}
        className={`w-24 shrink-0 rounded-lg py-2.5 text-xs font-semibold transition-colors ${
          unchanged ? 'bg-emerald-50 text-emerald-800' : 'bg-emerald-700 text-white hover:bg-emerald-800 disabled:opacity-60'
        }`}
      >
        {saving ? 'Saving…' : unchanged ? '✓ Read' : saved ? 'Save ratings' : 'Mark read'}
      </button>
    </div>
  );
}
