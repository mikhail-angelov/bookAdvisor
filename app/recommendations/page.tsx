'use client';

import { useState, useEffect, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import type { Book } from '@/db/schema';
import Link from 'next/link';
import { bookNavigationCache } from '@/lib/book-navigation-cache';
import QuickRead from './QuickRead';

interface ScoredBook extends Book {
  score: number;
  reasons: string[];
}

function RecommendationsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [recommendations, setRecommendations] = useState<ScoredBook[]>([]);
  const [preferences, setPreferences] = useState<{
    likedGenres: string[];
    likedAuthors: string[];
    likedPerformers: string[];
  } | null>(null);
  const [reason, setReason] = useState<string>('loading');
  const [navigationKey, setNavigationKey] = useState<string | null>(null);

  const [retry, setRetry] = useState(0);
  const query = searchParams.toString();
  const groups = [
    {
      key: 'genre', label: 'Genres', tags: preferences?.likedGenres ?? [],
      active: 'bg-purple-700 text-white', idle: 'bg-purple-50 text-purple-800 hover:bg-purple-100',
    },
    {
      key: 'author', label: 'Authors', tags: preferences?.likedAuthors ?? [],
      active: 'bg-blue-700 text-white', idle: 'bg-blue-50 text-blue-800 hover:bg-blue-100',
    },
    {
      key: 'performer', label: 'Performers', tags: preferences?.likedPerformers.slice(0, 3) ?? [],
      active: 'bg-amber-700 text-white', idle: 'bg-amber-50 text-amber-900 hover:bg-amber-100',
    },
  ];
  const hasFilters = groups.some(group => searchParams.has(group.key));

  function updateFilters(key?: string, tag?: string) {
    const params = new URLSearchParams(window.location.search);
    if (key && tag) {
      if (params.getAll(key).includes(tag)) params.delete(key, tag);
      else params.append(key, tag);
    } else {
      groups.forEach(group => params.delete(group.key));
    }
    const next = params.toString();
    window.history.replaceState(null, '', next ? `/recommendations?${next}` : '/recommendations');
  }

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;

    const fetchRecommendations = async () => {
      setReason('loading');
      try {
        const res = await fetch(`/api/recommendations?${query}`, { signal });
        if (signal.aborted) return;

        if (res.status === 401) {
          router.push('/login');
          return;
        }

        if (!res.ok) throw new Error('Failed to fetch recommendations');

        const data = await res.json();
        if (signal.aborted) return;
        setRecommendations(data.recommendations || []);
        setPreferences(data.preferences || null);
        setReason(data.reason || 'unknown');
        setNavigationKey(
          bookNavigationCache.save(
            'recommendations',
            (data.recommendations || []).map((item: ScoredBook) => item.id),
            query ? `/recommendations?${query}` : '/recommendations'
          )
        );
      } catch {
        if (!signal.aborted) setReason('error');
      }
    };

    fetchRecommendations();
    return () => controller.abort();
  }, [query, retry, router]);

  const getReasonMessage = () => {
    switch (reason) {
      case 'error':
        return 'Could not load recommendations.';
      case 'popular':
        return 'Showing popular books. Rate a book to personalize this list.';
      case 'hybrid-scoring':
        if (hasFilters) return `Showing ${recommendations.length} matching ${recommendations.length === 1 ? 'book' : 'books'}.`;
        return 'Rate books 4 or 5 stars to see more from similar genres and narrators. Find books you’ve already rated in My Books.';
      default:
        return 'Loading recommendations...';
    }
  };

  const getScoreLabel = (score: number) => {
    if (score >= 0.7) return { label: 'Excellent Match', color: 'bg-emerald-100 text-emerald-700' };
    if (score >= 0.5) return { label: 'Good Match', color: 'bg-blue-100 text-blue-700' };
    if (score >= 0.3) return { label: 'Fair Match', color: 'bg-amber-100 text-amber-700' };
    return { label: 'Consider', color: 'bg-slate-100 text-slate-600' };
  };

  return (
    <div className="min-h-screen bg-gray-50 pb-20">
      {/* Header */}
      <header className="sticky top-0 z-30 bg-white/80 backdrop-blur-md border-b border-gray-100 px-6 py-4 shadow-sm">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row gap-4 items-center justify-between">
          <div className="flex items-center gap-2">
            <Link
              href="/books"
              className="flex items-center gap-1 text-gray-500 hover:text-gray-800 transition-colors"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
              </svg>
            </Link>
            <div className="w-10 h-10 bg-gradient-to-br from-emerald-500 to-teal-600 rounded-xl flex items-center justify-center shadow-lg">
              <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z" />
              </svg>
            </div>
            <h1 className="text-2xl font-black text-gray-900 tracking-tight">Recommended</h1>
          </div>

          <button
            onClick={() => router.push('/books')}
            className="text-sm font-medium text-gray-500 hover:text-gray-700 transition-colors"
          >
            Browse Library
          </button>
        </div>
      </header>

      {(hasFilters || groups.some(group => group.tags.length > 0)) && (
        <section aria-label="Filter recommendations" className="max-w-7xl mx-auto px-6 pt-6">
          <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-4">
            <div className="flex items-center justify-between gap-3 mb-3">
              <h2 className="text-sm font-semibold text-gray-700">Your Preferences</h2>
              <button
                type="button"
                disabled={!hasFilters}
                onClick={() => updateFilters()}
                className="text-sm font-medium text-emerald-700 hover:underline disabled:no-underline disabled:text-gray-400"
              >
                Clear filters
              </button>
            </div>
            <div className="space-y-3">
              {groups.map(({ key, label, tags, active, idle }) => {
                if (!tags.length) return null;
                const selected = searchParams.getAll(key);
                return (
                  <div key={key} role="group" aria-label={label} className="flex flex-col gap-1.5 sm:flex-row sm:items-baseline">
                    <span className="text-xs font-medium text-gray-600 sm:w-20 shrink-0">{label}</span>
                    <div className="flex flex-wrap gap-2">
                      {tags.map(tag => {
                        const pressed = selected.includes(tag);
                        return (
                          <button
                            key={tag}
                            type="button"
                            aria-pressed={pressed}
                            onClick={() => updateFilters(key, tag)}
                            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-sm transition-colors focus-visible:outline-offset-2 ${pressed ? active : idle}`}
                          >
                            <span aria-hidden="true" className="w-3">{pressed ? '✓' : '+'}</span>
                            {tag}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
            <p className="mt-3 text-xs text-gray-500">Choose any tags within a row. Books must match each selected row.</p>
          </div>
        </section>
      )}

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-6 pt-4">
        {/* Reason message */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <p role="status" className="text-sm text-gray-500">{getReasonMessage()}</p>
          {reason !== 'loading' && reason !== 'error' && (
            <button type="button" onClick={() => setRetry(count => count + 1)} className="text-sm font-medium text-emerald-700 hover:underline">
              Refresh list
            </button>
          )}
        </div>

        {reason === 'loading' ? (
          <div className="flex flex-col gap-2">
            {[...Array(10)].map((_, i) => (
              <div key={i} className="bg-gray-200 animate-pulse rounded h-10" />
            ))}
          </div>
        ) : reason === 'error' ? (
          <button onClick={() => setRetry(count => count + 1)} className="text-sm font-medium text-blue-600 hover:underline">
            Try again
          </button>
        ) : recommendations.length > 0 ? (
          <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
            <table className="block w-full text-sm md:table">
              <thead className="hidden md:table-header-group">
                <tr className="border-b border-gray-100 bg-gray-50">
                  <th className="text-left py-3 px-4 text-xs font-semibold text-gray-500 uppercase tracking-wide">
                    Match
                  </th>
                  <th className="text-left py-3 px-4 text-xs font-semibold text-gray-500 uppercase tracking-wide">
                    Title
                  </th>
                  <th className="text-left py-3 px-4 text-xs font-semibold text-gray-500 uppercase tracking-wide hidden lg:table-cell">
                    Genre
                  </th>
                  <th className="text-center py-3 px-4 text-xs font-semibold text-gray-500 uppercase tracking-wide hidden xl:table-cell">
                    Downloads
                  </th>
                  <th className="text-right py-3 px-5 text-xs font-semibold text-gray-500 uppercase tracking-wide hidden xl:table-cell">
                    Why
                  </th>
                  <th className="text-left py-3 px-4 text-xs font-semibold text-gray-500 uppercase tracking-wide">
                    Your ratings
                  </th>
                </tr>
              </thead>
              <tbody className="block divide-y divide-gray-100 md:table-row-group">
                {recommendations.map((book) => {
                  const scoreInfo = getScoreLabel(book.score);
                  return (
                    <tr key={book.id} className="grid grid-cols-[auto_minmax(0,1fr)] hover:bg-gray-50 transition-colors md:table-row">
                      <td className="py-3 pl-3 md:px-4">
                        <div className="flex items-center gap-2">
                          <div className="hidden xl:block w-16 bg-gray-200 rounded-full h-2">
                            <div
                              className="bg-gradient-to-r from-emerald-400 to-teal-500 h-2 rounded-full"
                              style={{ width: `${book.score * 100}%` }}
                            />
                          </div>
                          <span className={`text-xs px-2 py-0.5 rounded-full ${scoreInfo.color}`}>
                            {Math.round(book.score * 100)}%
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <Link
                          href={navigationKey ? `/books/${book.id}?nav=${encodeURIComponent(navigationKey)}` : `/books/${book.id}`}
                          className="hover:text-blue-600 transition-colors"
                        >
                          <div className="break-words font-medium text-gray-900">{book.title}</div>
                          <div className="text-xs text-gray-500">{book.authorName || 'Unknown'}</div>
                          {book.performer && <div className="text-xs text-gray-500">Narrated by {book.performer}</div>}
                        </Link>
                      </td>
                      <td className="py-3 px-4 hidden lg:table-cell">
                        <span className="text-xs text-gray-500">{book.genre || '-'}</span>
                      </td>
                      <td className="py-3 px-4 text-center hidden xl:table-cell">
                        <span className="text-xs text-gray-500">{book.downloads?.toLocaleString() || 0}</span>
                      </td>
                      <td className="py-3 px-5 text-right hidden xl:table-cell">
                        <div className="flex flex-wrap justify-end gap-1">
                          {book.reasons?.slice(0, 2).map((r, i) => (
                            <span key={i} className="text-xs text-gray-400">
                              {r}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="col-span-2 px-3 pb-3 md:w-80 md:px-4 md:py-3">
                        <QuickRead bookId={book.id} title={book.title} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : hasFilters ? (
          <div className="text-center py-12">
            <h3 className="text-lg font-semibold text-gray-900">No books match these filters</h3>
            <p className="mt-2 text-sm text-gray-600">Remove a tag or clear the filters to see more books.</p>
          </div>
        ) : (
          <div className="text-center py-20">
            <div className="w-20 h-20 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <svg className="w-10 h-10 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z" />
              </svg>
            </div>
            <h3 className="text-xl font-bold text-gray-900">No new recommendations</h3>
            <p className="text-gray-500 mb-4">You can review your ratings in <Link href="/annotations" className="text-blue-600 hover:underline">My Books</Link>.</p>
            <button
              onClick={() => router.push('/books')}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg font-medium text-sm hover:bg-blue-700 transition-colors"
            >
              Browse Books
            </button>
          </div>
        )}
      </main>
    </div>
  );
}

export default function RecommendationsPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center">Loading...</div>}>
      <RecommendationsContent />
    </Suspense>
  );
}
