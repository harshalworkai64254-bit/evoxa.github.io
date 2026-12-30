'use client';

import { useEffect, useState } from 'react';

interface QuestionSummary {
  id: number;
  category: string;
  prompt: string;
}

const TIERS = [
  { key: 'mythic', label: 'Mythic (100 pts)', style: 'bg-amber-950/60 border-amber-400/50 text-amber-200' },
  { key: 'epic', label: 'Epic (80 pts)', style: 'bg-purple-950/60 border-purple-400/40 text-purple-200' },
  { key: 'rare', label: 'Rare (55 pts)', style: 'bg-sky-950/60 border-sky-400/40 text-sky-200' },
  { key: 'uncommon', label: 'Uncommon (30 pts)', style: 'bg-emerald-950/60 border-emerald-500/40 text-emerald-200' },
  { key: 'common', label: 'Common (15 pts)', style: 'bg-slate-900 border-slate-700 text-slate-300' },
];

export function FullBoardDrawer({ date, questions }: { date: string; questions: QuestionSummary[] }) {
  const [open, setOpen] = useState(false);
  const [selectedId, setSelectedId] = useState(1);
  const [boards, setBoards] = useState<Record<number, Record<string, string[]>> | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open || boards) return;
    setLoading(true);
    fetch(`/api/board?date=${date}`)
      .then((res) => res.json())
      .then((data) => {
        setBoards(data.boards || {});
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [open, boards, date]);

  const activeQuestion = questions.find((q) => q.id === selectedId);
  const activeBoard = boards?.[selectedId];

  return (
    <div className="pt-2">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full py-3 rounded-xl bg-slate-800/90 hover:bg-slate-800 border border-slate-700 text-slate-200 font-semibold text-xs uppercase tracking-widest transition-all cursor-pointer"
      >
        {open ? 'Hide Full Answer Rankings ▲' : 'Explore All Ranked Answers (Krillion Board) ▼'}
      </button>

      {open && (
        <div className="mt-4 p-5 rounded-2xl bg-slate-950/90 border border-slate-800 text-left space-y-5">
          {/* Depth Selector Tabs */}
          <div className="flex flex-wrap gap-1.5 justify-center">
            {questions.map((q) => (
              <button
                key={q.id}
                type="button"
                onClick={() => setSelectedId(q.id)}
                className={`px-3 py-1.5 rounded-lg font-mono text-xs font-bold transition-all cursor-pointer ${
                  selectedId === q.id
                    ? 'bg-cyan-500 text-slate-950'
                    : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
                }`}
              >
                Depth {q.id}
              </button>
            ))}
          </div>

          {activeQuestion && (
            <p className="text-xs text-slate-400 italic border-b border-slate-800/80 pb-3">
              “{activeQuestion.prompt}”
            </p>
          )}

          {loading ? (
            <p className="text-center text-xs text-slate-500 py-6 animate-pulse">Loading ranked answers...</p>
          ) : activeBoard ? (
            <div className="space-y-4 max-h-96 overflow-y-auto pr-1">
              {TIERS.map((t) => {
                const phrases = activeBoard[t.key] || [];
                if (phrases.length === 0) return null;
                return (
                  <div key={t.key} className="space-y-2">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                      {t.label} · <span className="text-slate-500">{phrases.length}</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {phrases.map((phrase, idx) => (
                        <span
                          key={idx}
                          className={`px-2.5 py-1 rounded-md border text-[11px] font-medium ${t.style}`}
                        >
                          {phrase}
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-center text-xs text-slate-500 py-4">No board data found for this depth.</p>
          )}
        </div>
      )}
    </div>
  );
}
