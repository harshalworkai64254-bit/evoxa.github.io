'use client';

import { useEffect, useRef, useState } from 'react';
import { HowToPlayModal } from './HowToPlayModal';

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

type DifficultyKey = 'none' | 'easy' | 'normal' | 'hard';

const DIFFICULTIES: Record<
  DifficultyKey,
  { label: string; seconds: number | null; badge: string; desc: string }
> = {
  none: {
    label: 'No Limit',
    seconds: null,
    badge: '∞',
    desc: 'Untimed deep-thinking & revision mode.',
  },
  easy: {
    label: 'Easy',
    seconds: 25,
    badge: '25s',
    desc: 'Steady synthesis with breathing room.',
  },
  normal: {
    label: 'Normal',
    seconds: 15,
    badge: '15s',
    desc: 'Speaking-speed analytical reflex.',
  },
  hard: {
    label: 'Hard',
    seconds: 7,
    badge: '7s',
    desc: 'Instant exam-hall instinct under fire.',
  },
};

const TIER_STYLES: Record<
  string,
  { label: string; badge: string; border: string; glow: string; emoji: string }
> = {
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
    label: 'MYTHIC',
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

  const [started, setStarted] = useState(false);
  const [difficulty, setDifficulty] = useState<DifficultyKey>('normal');
  const [showHowToPlay, setShowHowToPlay] = useState(false);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [guess, setGuess] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [currentResult, setCurrentResult] = useState<AnswerResult | null>(null);
  const [history, setHistory] = useState<
    (AnswerResult & { userGuess: string })[]
  >([]);
  const [finished, setFinished] = useState(false);
  const [copied, setCopied] = useState(false);
  const [shakeError, setShakeError] = useState(false);


  const [timeLeft, setTimeLeft] = useState<number | null>(null);
  const guessRef = useRef('');

  guessRef.current = guess;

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

  useEffect(() => {
    const limit = DIFFICULTIES[difficulty].seconds;

    if (
      !started ||
      finished ||
      currentResult ||
      submitting ||
      limit === null
    ) {
      return;
    }

    setTimeLeft(limit);

    const interval = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev === null) return null;

        if (prev <= 0.1) {
          clearInterval(interval);
          submitGuess(guessRef.current || '(Time Expired)');
          return 0;
        }

        return Number((prev - 0.1).toFixed(1));
      });
    }, 100);

    return () => clearInterval(interval);
  }, [started, currentIndex, currentResult, finished, difficulty]);

  const totalScore = history.reduce(
    (acc, item) => acc + item.points,
    0
  );

  async function submitGuess(rawInput: string, isTimeout = false) {
  if (submitting || currentResult) return;
  setSubmitting(true);
  const q = questions[currentIndex];
  const submittedText = isTimeout ? '(Time Expired)' : rawInput.trim();

  const res = await fetch('/api/score', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      date,
      questionId: q.id,
      guess: isTimeout ? '' : submittedText,
    }),
  });

  const data: AnswerResult & { rejected?: boolean } = await res.json();
  setSubmitting(false);

  // If rejected and NOT a timeout: flash red, shake, and keep timer running!
  if (data.rejected && !isTimeout) {
    setShakeError(true);
    setTimeout(() => setShakeError(false), 450);
    return;
  }

  setGuess(submittedText);
  setCurrentResult(data);
  setHistory((prev) => [...prev, { ...data, userGuess: submittedText }]);
}

    const res = await fetch('/api/score', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        date,
        questionId: q.id,
        guess: submittedText === '(Time Expired)' ? '' : submittedText,
      }),
    });

    const data: AnswerResult = await res.json();

    setCurrentResult(data);
    setHistory((prev) => [
      ...prev,
      { ...data, userGuess: submittedText },
    ]);
    setSubmitting(false);
  }

  function handleFormSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!guess.trim() || submitting || currentResult) return;

    submitGuess(guess);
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
      gradeScale.find(
        (b) => score >= b.min && score <= b.max
      ) || {
        min: 0,
        max: 700,
        level: 'Analytical Explorer',
        summary: 'Strong conceptual synthesis.',
      }
    );
  }

  function renderTopAnswerWithTooltips(
    topAnswer: string,
    keywords: Keyword[]
  ) {
    return (
      <div className="flex flex-wrap justify-center gap-x-2 gap-y-1 text-2xl sm:text-3xl font-serif font-bold text-white">
        {topAnswer.split(' ').map((rawWord, idx) => {
          const clean = rawWord
            .replace(/[^a-zA-Z-]/g, '')
            .toLowerCase();

          const match = keywords.find(
            (k) => k.word.toLowerCase() === clean
          );

          if (!match) {
            return <span key={idx}>{rawWord}</span>;
          }

          return (
            <span
              key={idx}
              className="relative group cursor-help text-amber-300 underline decoration-amber-400/70 decoration-dotted underline-offset-8 hover:text-amber-200 transition-colors"
            >
              {rawWord}

              <span className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-150 absolute bottom-full left-1/2 -translate-x-1/2 mb-3 w-64 p-3 rounded-xl bg-slate-900 text-left text-xs font-sans font-normal text-slate-200 shadow-2xl border border-amber-400/40 z-30">
                <span className="block font-bold text-amber-300 uppercase tracking-wider text-[10px] mb-1">
                  {match.word}
                </span>

                {match.definition}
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
        <p className="text-lg font-serif text-slate-400 animate-pulse">
          Descending into today’s 7 prompts...
        </p>
      </main>
    );
  }

  if (error) {
    return (
      <main className="min-h-screen bg-[#060B19] text-slate-200 flex items-center justify-center p-6">
        <div className="max-w-md text-center bg-slate-900/70 border border-slate-800 p-8 rounded-2xl">
          <h1 className="text-xl font-serif font-bold text-white mb-2">
            Dive Not Ready Yet
          </h1>

          <p className="text-sm text-slate-400">{error}</p>
        </div>
      </main>
    );
  }

  const activeTier = currentResult
    ? TIER_STYLES[currentResult.tier]
    : null;

  const maxSeconds = DIFFICULTIES[difficulty].seconds;

  const timerPercent =
    maxSeconds && timeLeft !== null
      ? Math.max(0, (timeLeft / maxSeconds) * 100)
      : 100;

  return (
    <main className="min-h-screen bg-gradient-to-b from-[#060B19] via-[#0A1329] to-[#050811] text-slate-100 flex flex-col justify-between">
      <HowToPlayModal
        open={showHowToPlay}
        onClose={() => setShowHowToPlay(false)}
      />

      <header className="w-full max-w-3xl mx-auto px-6 py-6 flex items-center justify-between border-b border-slate-800/70">
        <div className="flex items-center gap-3">
          <span className="text-xl font-serif font-bold tracking-tight text-white">
            EVOXA
          </span>

          <span className="text-xs uppercase tracking-[0.25em] text-cyan-400">
            Daily 7
          </span>

          <button
            type="button"
            onClick={() => setShowHowToPlay(true)}
            className="ml-2 px-3 py-1 rounded-full bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs text-slate-300 hover:text-white cursor-pointer"
          >
            How to Play
          </button>
        </div>

        <div className="flex items-center gap-4 text-sm">
          <span className="text-slate-400 hidden sm:inline">
            {date}
          </span>

          <div className="px-3.5 py-1.5 rounded-full bg-slate-900 border border-slate-700/80 font-mono text-cyan-300 font-semibold">
            {totalScore}{' '}
            <span className="text-slate-500 text-xs">
              / 700
            </span>
          </div>
        </div>
      </header>

      <section className="w-full max-w-2xl mx-auto px-6 py-10 flex-1 flex flex-col justify-center">
        {!started ? (
          <div className="p-8 rounded-3xl bg-slate-900/80 border border-slate-800 shadow-2xl space-y-7 text-center">
            <div className="space-y-2">
              <p className="text-xs uppercase tracking-[0.3em] text-cyan-400">
                Today’s Expedition · {date}
              </p>

              <h1 className="text-3xl font-serif font-bold text-white">
                Distill Ideas at Speaking Speed
              </h1>

              <p className="text-sm text-slate-400 max-w-md mx-auto">
                7 prompts. 2–4 words each. Turn concrete facts into
                high-level conceptual synthesis.
              </p>
            </div>

            <div className="space-y-3 text-left">
              <p className="text-xs uppercase tracking-widest text-slate-400 font-semibold">
                Select Clock Pressure
              </p>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {(Object.keys(DIFFICULTIES) as DifficultyKey[]).map(
                  (key) => {
                    const d = DIFFICULTIES[key];
                    const active = difficulty === key;

                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setDifficulty(key)}
                        className={`p-3.5 rounded-2xl border text-center transition-all cursor-pointer ${
                          active
                            ? 'bg-cyan-950/60 border-cyan-400 text-white shadow-lg'
                            : 'bg-slate-950/70 border-slate-800 text-slate-400 hover:border-slate-600'
                        }`}
                      >
                        <span className="block text-xl font-mono font-bold mb-1">
                          {d.badge}
                        </span>

                        <span className="block text-xs font-semibold">
                          {d.label}
                        </span>
                      </button>
                    );
                  }
                )}
              </div>

              <p className="text-xs text-slate-400 text-center">
                {DIFFICULTIES[difficulty].desc}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                onClick={() => setShowHowToPlay(true)}
                className="sm:w-1/3 py-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-sm cursor-pointer"
              >
                How to Play
              </button>

              <button
                type="button"
                onClick={() => setStarted(true)}
                className="sm:w-2/3 py-3.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-sm cursor-pointer"
              >
                Begin Daily Dive →
              </button>
            </div>
          </div>
        ) : !finished ? (
          <div className="space-y-7">
            <div className="flex items-center justify-between gap-4">
              <p className="text-xs uppercase tracking-[0.2em] text-cyan-400 font-semibold">
                Depth {currentIndex + 1} of {questions.length} ·{' '}
                {questions[currentIndex].category}
              </p>

              {maxSeconds !== null && !currentResult && (
                <span
                  className={`font-mono text-xs font-bold px-2.5 py-1 rounded-md border ${
                    (timeLeft ?? maxSeconds) <= 3
                      ? 'bg-rose-950/80 border-rose-500 text-rose-300 animate-pulse'
                      : 'bg-slate-900 border-slate-700 text-cyan-300'
                  }`}
                >
                  {(timeLeft ?? maxSeconds).toFixed(1)}s
                </span>
              )}
            </div>

            <div className="flex items-center justify-center gap-3">
              {questions.map((q, idx) => {
                const past = history[idx];

                return (
                  <span
                    key={q.id}
                    className="text-xl"
                  >
                    {past
                      ? TIER_STYLES[past.tier].emoji
                      : idx === currentIndex
                        ? '💠'
                        : '▫️'}
                  </span>
                );
              })}
            </div>

            {maxSeconds !== null && !currentResult && (
              <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className={`h-full transition-all duration-100 ${
                    timerPercent < 30
                      ? 'bg-rose-500'
                      : 'bg-cyan-400'
                  }`}
                  style={{ width: `${timerPercent}%` }}
                />
              </div>
            )}

            <div className="text-center py-8">
              <h2 className="text-2xl sm:text-3xl font-serif font-bold text-white leading-relaxed">
                “{questions[currentIndex].prompt}”
              </h2>
            </div>

            {!currentResult ? (
              <form
                onSubmit={handleFormSubmit}
                className="relative"
              >
                <input
                  className={`w-full px-5 py-4 rounded-2xl bg-slate-950/90 border text-lg text-white placeholder-slate-500 focus:outline-none transition-all ${
                  shakeError
                      ? 'border-rose-500 bg-rose-950/30 animate-shake'
                      : 'border-slate-700 focus:border-cyan-400'
                  }`}

                  type="text"
                  value={guess}
                  onChange={(e) => setGuess(e.target.value)}
                  placeholder="Distill the core concept in 2–4 words..."
                  autoFocus
                  disabled={submitting}
                  className="w-full px-5 py-4 sm:pr-36 rounded-2xl bg-slate-950/90 border border-slate-700 focus:border-cyan-400 focus:outline-none text-lg text-white placeholder-slate-500"
                />

                <button
                  type="submit"
                  disabled={submitting || !guess.trim()}
                  className="mt-3 sm:mt-0 sm:absolute sm:right-2 sm:top-2 sm:bottom-2 w-full sm:w-auto px-6 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-semibold text-sm cursor-pointer"
                >
                  {submitting ? 'Scoring...' : 'Lock In'}
                </button>
              </form>
            ) : (
              activeTier && (
                <div
                  className={`p-7 rounded-3xl bg-slate-900/90 border ${activeTier.border} shadow-2xl ${activeTier.glow} space-y-6`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <span
                      className={`px-3 py-1 rounded-full text-xs font-bold tracking-wider border ${activeTier.badge}`}
                    >
                      {activeTier.emoji}{' '}
                      {currentResult.points === 0
                        ? 'NO SYNTHESIS'
                        : activeTier.label}
                    </span>

                    <span className="font-mono text-lg font-bold text-white">
                      +{currentResult.points} pts
                    </span>
                  </div>

                  <p className="text-sm text-slate-400 text-center">
                    Your synthesis: “{guess}”
                  </p>

                  <div className="space-y-4 text-center">
                    <p className="text-xs uppercase tracking-widest text-amber-300">
                      Authorial Bullseye · Hover highlighted words for definitions
                    </p>

                    {renderTopAnswerWithTooltips(
                      currentResult.topAnswer,
                      currentResult.keywords
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={handleNext}
                    className="w-full py-3.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-sm cursor-pointer"
                  >
                    {currentIndex + 1 < questions.length
                      ? 'Next Depth →'
                      : 'Reveal Academic Standing →'}
                  </button>
                </div>
              )
            )}
          </div>
        ) : (
          <div className="p-8 rounded-3xl bg-slate-900/80 border border-slate-800 shadow-2xl space-y-7 text-center">
            <div className="space-y-3">
              <p className="text-xs uppercase tracking-[0.25em] text-cyan-400">
                Daily Dive Complete · {DIFFICULTIES[difficulty].label} Mode
              </p>

              <h1 className="text-5xl font-serif font-bold text-white">
                {totalScore}{' '}
                <span className="text-2xl text-slate-500">
                  / 700
                </span>
              </h1>
            </div>

            {(() => {
              const band = getAcademicBand(totalScore);

              return (
                <div className="p-6 rounded-2xl bg-slate-950/70 border border-slate-700 space-y-3">
                  <p className="text-xs uppercase tracking-widest text-amber-300">
                    AI Academic Calibration
                  </p>

                  <h2 className="text-2xl font-serif font-bold text-white">
                    {band.level}
                  </h2>

                  <p className="text-sm text-slate-400">
                    {band.summary}
                  </p>
                </div>
              );
            })()}

            <div className="space-y-3 text-left">
              {history.map((item, i) => (
                <div
                  key={i}
                  className="p-4 rounded-xl bg-slate-950/60 border border-slate-800 flex items-center justify-between gap-4"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <span className="text-lg">
                      {TIER_STYLES[item.tier].emoji}
                    </span>

                    <div className="min-w-0">
                      <p className="text-sm text-white font-semibold">
                        {item.userGuess}
                      </p>

                      <p className="text-xs text-slate-400 mt-1">
                        → {item.topAnswer}
                      </p>
                    </div>
                  </div>

                  <span className="font-mono text-sm font-bold text-cyan-300 whitespace-nowrap">
                    +{item.points}
                  </span>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                const band = getAcademicBand(totalScore);

                const grid = history
                  .map((h) => TIER_STYLES[h.tier].emoji)
                  .join('');

                navigator.clipboard.writeText(
                  `Evoxa Daily 7 (${date} · ${DIFFICULTIES[difficulty].label})\nScore: ${totalScore}/700 — ${band.level}\n${grid}\nhttps://evoxa.co.uk`
                );

                setCopied(true);
              }}
              className="w-full py-3.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-sm cursor-pointer"
            >
              {copied
                ? 'Copied Results to Clipboard!'
                : 'Share Score & Academic Rank'}
            </button>
          </div>
        )}
      </section>

      <footer className="w-full text-center py-6 text-xs text-slate-500">
        evoxa.co.uk · Precision Nominalization Training
      </footer>
    </main>
  );
}
