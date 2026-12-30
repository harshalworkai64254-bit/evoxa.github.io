'use client';

import { useEffect, useState } from 'react';

interface Keyword {
  word: string;
  definition: string;
}

interface Question {
  id: number;
  category: string;
  prompt: string;
}

interface GradeBand {
  min: number;
  max: number;
  level: string;
  summary: string;
}

interface AnswerResult {
  tier: 'common' | 'uncommon' | 'rare' | 'epic' | 'mythic';
  points: number;
  matchedPhrase: string;
  topAnswer: string;
  keywords: Keyword[];
}

const TIER_STYLES: Record<string, { label: string; badge: string; border: string; glow: string; emoji: string }> = {
  common: {
    label: 'COMMON',
    badge: 'bg-slate-700 text-slate-200 border-slate-500',
    border: 'border-slate-600/60',
    glow: 'shadow-slate-500/10',
    emoji: '⚪',
  },
  uncommon: {
    label: 'UNCOMMON',
    badge: 'bg-emerald-950 text-emerald-300 border-emerald-500/50',
    border: 'border-emerald-500/50',
    glow: 'shadow-emerald-500/15',
    emoji: '🟢',
  },
  rare: {
    label: 'RARE',
    badge: 'bg-sky-950 text-sky-300 border-sky-400/50',
    border: 'border-sky-400/50',
    glow: 'shadow-sky-500/20',
    emoji: '🔵',
  },
  epic: {
    label: 'EPIC',
    badge: 'bg-purple-950 text-purple-300 border-purple-400/50',
    border: 'border-purple-400/50',
    glow: 'shadow-purple-500/25',
    emoji: '🟣',
  },
  mythic: {
    label: 'ONE IN A KRILLION · MYTHIC',
    badge: 'bg-amber-950 text-amber-300 border-amber-400',
    border: 'border-amber-400',
    glow: 'shadow-amber-400/30',
    emoji: '🟡',
  },
};

export default function Home() {
  const [date, setDate] = useState('');
  const [questions, setQuestions] = useState<Question[]>([]);
  const [gradeScale, setGradeScale] = useState<GradeBand[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [currentIndex, setCurrentIndex] = useState(0);
  const [guess, setGuess] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [currentResult, setCurrentResult] = useState<AnswerResult | null>(null);
  const [history, setHistory] = useState<(AnswerResult & { userGuess: string })[]>([]);
  const [finished, setFinished] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    fetch('/api/daily')
      .then((res) => res.json())
      .then((data) => {
        if (data.error) {
          setError(data.error);
        } else {
          setDate(data.date);
          setQuestions(data.questions);
          setGradeScale(data.gradeScale);
        }
        setLoading(false);
      })
      .catch(() => {
        setError('Failed to load today’s dive.');
        setLoading(false);
      });
  }, []);

  const totalScore = history.reduce((acc, item) => acc + item.points, 0);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!guess.trim() || submitting || currentResult) return;

    setSubmitting(true);
    const q = questions[currentIndex];

    const res = await fetch('/api/score', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ date, questionId: q.id, guess }),
    });

    const data: AnswerResult = await res.json();
    setCurrentResult(data);
    setHistory((prev) => [...prev, { ...data, userGuess: guess.trim() }]);
    setSubmitting(false);
  }

  function handleNext() {
    if (currentIndex + 1 < questions.length) {
      setCurrentIndex((i) => i + 1);
      setGuess('');
      setCurrentResult(null);
    } else {
      setFinished(true);
    }
  }

  function getAcademicBand(score: number): GradeBand {
    return (
      gradeScale.find((b) => score >= b.min && score <= b.max) || {
        min: 0,
        max: 700,
        level: 'Analytical Explorer',
        summary: 'Strong conceptual synthesis.',
      }
    );
  }

  function renderTopAnswerWithTooltips(topAnswer: string, keywords: Keyword[]) {
    const words = topAnswer.split(' ');
    return (
      <div className="flex flex-wrap justify-center gap-x-2 gap-y-1 text-2xl sm:text-3xl font-serif font-bold text-white">
        {words.map((rawWord, idx) => {
          const clean = rawWord.replace(/[^a-zA-Z-]/g, '').toLowerCase();
          const match = keywords.find((k) => k.word.toLowerCase() === clean);

          if (!match) return <span key={idx}>{rawWord}</span>;

          return (
            <span
              key={idx}
              className="relative group cursor-help text-amber-300 underline decoration-amber-400/70 decoration-dotted underline-offset-8 hover:text-amber-200 transition-colors"
            >
              {rawWord}
              <span className="pointer-events-none opacity-0 group-hover:opacity-100 group-focus:opacity-100 transition-all duration-150 absolute bottom-full left-1/2 -translate-x-1/2 mb-3 w-64 p-3 rounded-xl bg-slate-900 text-left text-xs font-sans font-normal text-slate-200 shadow-2xl border border-amber-400/40 z-30">
                <span className="block font-bold text-amber-300 uppercase tracking-wider text-[10px] mb-1">
                  {match.word}
                </span>
                {match.definition}
                <span className="block w-2.5 h-2.5 bg-slate-900 border-r border-b border-amber-400/40 rotate-45 absolute -bottom-1.5 left-1/2 -translate-x-1/2" />
              </span>
            </span>
          );
        })}
      </div>
    );
  }

  if (loading) {
    return (
      <main className="min-h-screen bg-[#060B19] text-slate-200 flex items-center justify-center">
        <div className="text-center space-y-3 animate-pulse">
          <div className="text-xs uppercase tracking-[0.3em] text-cyan-400">Evoxa · Daily Dive</div>
          <p className="text-lg font-serif text-slate-400">Descending into today’s 7 prompts...</p>
        </div>
      </main>
    );
  }

  if (error) {
    return (
      <main className="min-h-screen bg-[#060B19] text-slate-200 flex items-center justify-center p-6">
        <div className="max-w-md text-center bg-slate-900/70 border border-slate-800 p-8 rounded-2xl">
          <h1 className="text-xl font-serif font-bold text-white mb-2">Dive Not Ready Yet</h1>
          <p className="text-sm text-slate-400">{error}</p>
        </div>
      </main>
    );
  }

  const activeTier = currentResult ? TIER_STYLES[currentResult.tier] : null;

  return (
    <main className="min-h-screen bg-gradient-to-b from-[#060B19] via-[#0A1329] to-[#050811] text-slate-100 flex flex-col justify-between selection:bg-cyan-500/30">
      <header className="w-full max-w-3xl mx-auto px-6 py-6 flex items-center justify-between border-b border-slate-800/70">
        <div>
          <span className="text-xl font-serif font-bold tracking-tight text-white">EVOXA</span>
          <span className="ml-2 text-xs uppercase tracking-[0.25em] text-cyan-400">Daily 7</span>
        </div>
        <div className="flex items-center gap-4 text-sm">
          <span className="text-slate-400 hidden sm:inline">{date}</span>
          <div className="px-3.5 py-1.5 rounded-full bg-slate-900 border border-slate-700/80 font-mono text-cyan-300 font-semibold">
            {totalScore} <span className="text-slate-500 text-xs">/ 700</span>
          </div>
        </div>
      </header>

      <section className="w-full max-w-2xl mx-auto px-6 py-10 flex-1 flex flex-col justify-center">
        {!finished ? (
          <div className="space-y-8">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono uppercase tracking-widest text-cyan-400">
                Depth {currentIndex + 1} of {questions.length} · {questions[currentIndex].category}
              </span>
              <div className="flex gap-1.5">
                {questions.map((q, idx) => {
                  const past = history[idx];
                  const dotColor = past ? TIER_STYLES[past.tier].emoji : idx === currentIndex ? '💠' : '▫️';
                  return (
                    <span key={q.id} className="text-xs">
                      {dotColor}
                    </span>
                  );
                })}
              </div>
            </div>

            <div className="p-7 sm:p-9 rounded-3xl bg-slate-900/75 border border-slate-800 shadow-2xl backdrop-blur-sm">
              <p className="text-lg sm:text-xl leading-relaxed text-slate-100 font-light">
                “{questions[currentIndex].prompt}”
              </p>
            </div>

            {!currentResult ? (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="relative">
                  <input
                    type="text"
                    value={guess}
                    onChange={(e) => setGuess(e.target.value)}
                    placeholder="Distill the core concept in 2–4 words..."
                    autoFocus
                    disabled={submitting}
                    className="w-full px-5 py-4 rounded-2xl bg-slate-950/90 border border-slate-700 focus:border-cyan-400 focus:outline-none text-lg text-white placeholder-slate-500 transition-all"
                  />
                  <button
                    type="submit"
                    disabled={submitting || !guess.trim()}
                    className="mt-3 sm:mt-0 sm:absolute sm:right-2 sm:top-2 sm:bottom-2 w-full sm:w-auto px-6 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-semibold text-sm transition-all cursor-pointer"
                  >
                    {submitting ? 'Scoring...' : 'Lock In'}
                  </button>
                </div>
                <p className="text-xs text-slate-500 text-center">
                  Aim for abstract nominalization over plot summary.
                </p>
              </form>
            ) : (
              activeTier && (
                <div
                  className={`p-7 rounded-3xl bg-slate-900/90 border ${activeTier.border} shadow-2xl ${activeTier.glow} space-y-6 transition-all`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`px-3 py-1 rounded-full text-xs font-bold tracking-wider border ${activeTier.badge}`}
                    >
                      {activeTier.emoji} {activeTier.label}
                    </span>
                    <span className="font-mono text-xl font-bold text-white">+{currentResult.points} pts</span>
                  </div>

                  <p className="text-xs text-slate-400">
                    Your synthesis: <span className="text-slate-200 font-medium">“{guess}”</span>
                  </p>

                  <div className="pt-4 border-t border-slate-800/80 text-center space-y-2">
                    <p className="text-[11px] uppercase tracking-[0.2em] text-amber-400/90">
                      Authorial Bullseye · Hover highlighted words for definitions
                    </p>
                    {renderTopAnswerWithTooltips(currentResult.topAnswer, currentResult.keywords)}
                  </div>

                  <button
                    onClick={handleNext}
                    className="w-full py-3.5 rounded-xl bg-white hover:bg-slate-200 text-slate-950 font-bold text-sm tracking-wide transition-all cursor-pointer"
                  >
                    {currentIndex + 1 < questions.length ? 'Next Depth →' : 'Reveal Academic Standing →'}
                  </button>
                </div>
              )
            )}
          </div>
        ) : (
          <div className="p-8 sm:p-10 rounded-3xl bg-slate-900/85 border border-cyan-500/30 shadow-2xl text-center space-y-7">
            <div className="space-y-2">
              <p className="text-xs uppercase tracking-[0.3em] text-cyan-400">Daily Dive Complete</p>
              <div className="text-5xl font-mono font-bold text-white">
                {totalScore} <span className="text-xl text-slate-500">/ 700</span>
              </div>
            </div>

            {(() => {
              const band = getAcademicBand(totalScore);
              return (
                <div className="p-6 rounded-2xl bg-slate-950/90 border border-amber-400/40 space-y-2">
                  <p className="text-[11px] uppercase tracking-[0.25em] text-amber-400">
                    AI Academic Calibration
                  </p>
                  <h2 className="text-2xl sm:text-3xl font-serif font-bold text-white">{band.level}</h2>
                  <p className="text-sm text-slate-300 max-w-md mx-auto leading-relaxed">{band.summary}</p>
                </div>
              );
            })()}

            <div className="space-y-2 text-left">
              {history.map((item, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between px-4 py-2.5 rounded-xl bg-slate-950/60 border border-slate-800/80 text-sm"
                >
                  <div className="truncate pr-3">
                    <span className="mr-2">{TIER_STYLES[item.tier].emoji}</span>
                    <span className="text-slate-200 font-medium">{item.userGuess}</span>
                    <span className="text-slate-500 text-xs ml-2">→ {item.topAnswer}</span>
                  </div>
                  <span className="font-mono text-xs text-slate-400 shrink-0">+{item.points}</span>
                </div>
              ))}
            </div>

            <button
              onClick={() => {
                const band = getAcademicBand(totalScore);
                const grid = history.map((h) => TIER_STYLES[h.tier].emoji).join('');
                const shareText = `Evoxa Daily 7 (${date})\nScore: ${totalScore}/700 — ${band.level}\n${grid}\nhttps://evoxa.co.uk`;
                navigator.clipboard.writeText(shareText);
                setCopied(true);
              }}
              className="w-full py-3.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-sm transition-all cursor-pointer"
            >
              {copied ? 'Copied Results to Clipboard!' : 'Share Score & Academic Rank'}
            </button>
          </div>
        )}
      </section>

      <footer className="py-5 text-center text-xs text-slate-600">
        evoxa.co.uk · Precision Nominalization Training
      </footer>
    </main>
  );
}

