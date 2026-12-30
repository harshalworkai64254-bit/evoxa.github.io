'use client';

interface HowToPlayModalProps {
  open: boolean;
  onClose: () => void;
}

export function HowToPlayModal({ open, onClose }: HowToPlayModalProps) {
  if (!open) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-3xl bg-[#0B1224] border border-slate-700/80 p-7 sm:p-8 shadow-2xl space-y-5"
      >
        <div className="flex items-center justify-between border-b border-slate-800 pb-4">
          <h2 className="text-xl font-serif font-bold text-white">How to Dive</h2>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white text-2xl leading-none cursor-pointer"
          >
            &times;
          </button>
        </div>

        <p className="text-sm text-slate-300 leading-relaxed">
          Descend through <strong className="text-white">7 escalating prompts</strong>. Distill each
          concrete fact or viewpoint into a razor-sharp{' '}
          <strong className="text-cyan-300">2–4 word nominalization</strong> (an abstract noun
          phrase capturing the underlying idea—not a plot summary).
        </p>

        <div className="p-4 rounded-2xl bg-slate-950/90 border border-slate-800 space-y-2.5 text-xs">
          <p className="text-slate-400 italic">
            “Scrooge asks charity collectors if the prisons and workhouses are still operating.”
          </p>
          <div className="flex justify-between text-slate-300 pt-1">
            <span>⚪ “Being greedy” (Surface)</span>
            <span className="font-mono">+15 pts</span>
          </div>
          <div className="flex justify-between text-sky-300">
            <span>🔵 “Institutionalized callousness” (Sharp)</span>
            <span className="font-mono">+55 pts</span>
          </div>
          <div className="flex justify-between text-amber-300 font-semibold">
            <span>🟡 “Malthusian dehumanization” (Mythic)</span>
            <span className="font-mono">+100 pts</span>
          </div>
        </div>

        <ul className="text-xs text-slate-400 space-y-1.5 list-disc pl-4">
          <li>
            Hover over highlighted words in the{' '}
            <strong className="text-amber-300">Authorial Bullseye</strong> after each question to
            read their exact definitions.
          </li>
          <li>
            At Depth 7, your score maps to an{' '}
            <strong className="text-cyan-300">Academic Standing</strong> (GCSE &rarr; Oxbridge).
          </li>
        </ul>

        <button
          onClick={onClose}
          className="w-full py-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-sm transition-all cursor-pointer"
        >
          Got It &mdash; Ready to Dive
        </button>
      </div>
    </div>
  );
}
