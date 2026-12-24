import { Play, RotateCcw, Trophy } from 'lucide-react';
import { SuitIcon } from './PlayingCard';

interface HomeScreenProps {
  hasProgress: boolean;
  bestHandsCleared: number;
  onPlay: () => void;
  onNewRun: () => void;
}

export function HomeScreen({
  hasProgress,
  bestHandsCleared,
  onPlay,
  onNewRun,
}: HomeScreenProps) {
  return (
    <main className="flex-1 min-h-0 flex items-center justify-center p-4 sm:p-6">
      <section className="w-full max-w-md felt-surface rounded-2xl border border-[#c9963b]/35 shadow-[0_24px_60px_rgba(0,0,0,0.55),inset_0_0_48px_rgba(4,26,15,0.55)] text-felt-ink p-7 sm:p-9 flex flex-col gap-6">
        <div className="text-center">
          <div
            className="flex items-center justify-center gap-3 mb-4 text-base"
            aria-hidden="true"
          >
            <SuitIcon suit="spades" className="w-5 h-5 text-[#f5f1e8]/85" />
            <SuitIcon suit="hearts" className="w-5 h-5 text-[#e2464f]" />
            <SuitIcon suit="clubs" className="w-5 h-5 text-[#f5f1e8]/85" />
            <SuitIcon suit="diamonds" className="w-5 h-5 text-[#e2464f]" />
          </div>
          <h1 className="font-display text-4xl sm:text-5xl font-semibold tracking-tight leading-tight text-felt-ink [text-wrap:balance]">
            Trick Run
          </h1>
          <p className="mt-3 text-sm sm:text-[15px] text-felt-muted leading-relaxed">
            A solo five-card trick-taking game. Clear each hand&apos;s restriction
            to earn power chips and keep your run alive.
          </p>
          <p className="mt-3 inline-flex items-center justify-center gap-1.5 text-xs sm:text-[13px] text-[#e6c47f] tabular-nums">
            <Trophy className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>
              High score: {bestHandsCleared}{' '}
              {bestHandsCleared === 1 ? 'hand' : 'hands'} won
            </span>
          </p>
        </div>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onPlay}
            className="flex items-center justify-center gap-2 w-full px-5 py-2.5 rounded-md bg-accent hover:bg-accent-hover text-[#1b160c] font-semibold cursor-pointer transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f5f1e8]"
          >
            <Play className="w-4 h-4 fill-current" aria-hidden="true" />
            {hasProgress ? 'Continue' : 'Start'}
          </button>

          {hasProgress && (
            <button
              type="button"
              onClick={onNewRun}
              className="flex items-center justify-center gap-2 w-full px-5 py-2.5 rounded-md border border-[#f5f1e8]/30 bg-[#083320]/45 hover:bg-[#083320]/75 text-felt-ink font-medium cursor-pointer transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              New Run
            </button>
          )}
        </div>

        <p className="text-xs text-felt-muted text-center">
          New here? Read the{' '}
          <a
            href="rules.html"
            className="underline underline-offset-2 text-[#e6c47f] hover:text-[#f5f1e8] transition-colors"
          >
            rules
          </a>
          .
        </p>
      </section>
    </main>
  );
}
