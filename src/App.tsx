import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Shield, Trophy } from 'lucide-react';
import { SiteFooter } from './components/SiteFooter';
import { HomeScreen } from './components/HomeScreen';
import { PlayingCard, SuitIcon } from './components/PlayingCard';
import { chooseComputerCard } from './game/ai';
import {
  activatePowerChip,
  advanceAfterTrick,
  cancelPendingPowerChoice,
  createInitialRun,
  getLegalMovesForPlayer,
  getUpcomingLeader,
  hasActiveMultipliers,
  playCard,
  proceedAfterHand,
  resolvePendingDiscard,
  resolvePendingHandCard,
  resolvePendingTrumpSuit,
  sacrificeLifeRedrawHand,
  sacrificeLifeRedrawRestriction,
  startActiveTrick,
  submitBid,
  toPublicGameView,
} from './game/engine';
import {
  loadBestHandsCleared,
  loadSavedRun,
  saveBestHandsCleared,
  saveRun,
} from './game/runPersistence';
import { STANDARD_FIVE_CARD_RULES, SUITS, SUIT_META } from './game/rules';
import type { ActiveModifiers, RunState, Suit } from './game/types';

const RULES = STANDARD_FIVE_CARD_RULES;
const COMPUTER_MOVE_DELAY_MS = 520;
const TRICK_RESOLVE_DELAY_MS = 1150;

function formatActiveModifiers(mods: ActiveModifiers): string[] {
  const parts: string[] = [];
  if (mods.noTrumps) parts.push('No Trumps');
  for (const suit of SUITS) {
    const val = mods.suitMultipliers[suit];
    if (val !== undefined) parts.push(`${SUIT_META[suit].shortLabel} ×${val}`);
  }
  if (mods.colorMultipliers.red !== undefined) {
    parts.push(`Red ×${mods.colorMultipliers.red}`);
  }
  if (mods.colorMultipliers.black !== undefined) {
    parts.push(`Black ×${mods.colorMultipliers.black}`);
  }
  if (mods.trumpMultiplier !== null) {
    parts.push(`Trump ×${mods.trumpMultiplier}`);
  }
  if (mods.faceMultiplier !== null) {
    parts.push(`J–A ×${mods.faceMultiplier}`);
  }
  if (mods.nextTrickMultiplier !== null) {
    parts.push(`Next ×${mods.nextTrickMultiplier}`);
  }
  if (mods.reverseRanksNextTrick) parts.push('2 High');
  if (mods.reverseLeadOnLossNextTrick) parts.push('Lose→Lead');
  if (mods.forcedNextTrickWinner === 'player') parts.push('Win Next');
  if (mods.forcedNextTrickWinner === 'computer') parts.push('Lose Next');
  if (mods.suitBreakNextTrick) parts.push('Any Suit');
  if (mods.trumpLockNextTrick) parts.push('Trump Lock');
  if (mods.nextLeaderOverride === 'player') parts.push('You Lead');
  if (mods.nextLeaderOverride === 'computer') parts.push('AI Leads');
  return parts;
}

export default function App() {
  const [run, setRun] = useState<RunState>(
    () => loadSavedRun() ?? createInitialRun(RULES, Math.random)
  );
  const [bestHandsCleared, setBestHandsCleared] = useState<number>(() =>
    loadBestHandsCleared()
  );
  const [isNewHighScore, setIsNewHighScore] = useState(false);
  const [screen, setScreen] = useState<'home' | 'game'>('home');
  const [previewChipId, setPreviewChipId] = useState<string | null>(null);
  const [previewLifeline, setPreviewLifeline] = useState<
    'hand' | 'restriction' | null
  >(null);
  const [discardSelection, setDiscardSelection] = useState<string[]>([]);
  const timerRef = useRef<number | null>(null);

  const state = run.hand;

  // Persist the run on every change so a refresh resumes the same hand.
  useEffect(() => {
    saveRun(run);
  }, [run]);

  // Keep the local high score (most hands won in a single run) up to date.
  useEffect(() => {
    if (run.handsCleared > bestHandsCleared) {
      setBestHandsCleared(run.handsCleared);
      saveBestHandsCleared(run.handsCleared);
      setIsNewHighScore(true);
    }
  }, [run.handsCleared, bestHandsCleared]);

  const clearPendingTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => clearPendingTimer();
  }, [clearPendingTimer]);

  useEffect(() => {
    if (state.pendingChoice?.type !== 'discard') {
      setDiscardSelection([]);
    }
    if (
      state.phase !== 'PRE_TRICK_PAUSE' &&
      state.phase !== 'BETWEEN_TRICKS' &&
      state.phase !== 'BIDDING'
    ) {
      setPreviewChipId(null);
    }
    if (
      state.phase === 'HAND_COMPLETE' ||
      state.phase === 'TRICK_COMPLETE' ||
      state.pendingChoice !== null ||
      run.lives <= 1
    ) {
      setPreviewLifeline(null);
    }
  }, [state.phase, state.pendingChoice?.type, run.lives]);

  const handleRestartRun = useCallback(() => {
    clearPendingTimer();
    setPreviewChipId(null);
    setPreviewLifeline(null);
    setDiscardSelection([]);
    setIsNewHighScore(false);
    setRun(createInitialRun(RULES, Math.random));
    setScreen('game');
  }, [clearPendingTimer]);

  const hasProgress =
    !run.runOver &&
    (run.handsCleared > 0 || run.lives < run.maxLives || run.handNumber > 1);

  const handlePlay = useCallback(() => {
    if (run.runOver) {
      handleRestartRun();
      return;
    }
    setScreen('game');
  }, [run.runOver, handleRestartRun]);

  const handleProceedAfterHand = useCallback(() => {
    clearPendingTimer();
    setPreviewChipId(null);
    setPreviewLifeline(null);
    setDiscardSelection([]);
    if (run.runOver) {
      setIsNewHighScore(false);
    }
    setRun((prev) => proceedAfterHand(prev, RULES, Math.random));
  }, [clearPendingTimer, run.runOver]);

  const handleBid = useCallback(
    (bid: number) => {
      clearPendingTimer();
      setPreviewChipId(null);
      setRun((prev) => ({
        ...prev,
        hand: submitBid(prev.hand, bid, RULES, prev.chips.length > 0),
      }));
    },
    [clearPendingTimer]
  );

  const handleStartNextTrick = useCallback(() => {
    clearPendingTimer();
    setPreviewChipId(null);
    setRun((prev) => ({
      ...prev,
      hand: startActiveTrick(prev.hand, RULES),
    }));
  }, [clearPendingTimer]);

  const handleUseChip = useCallback(
    (chipInstanceId: string) => {
      clearPendingTimer();
      setPreviewChipId(null);
      setPreviewLifeline(null);
      setDiscardSelection([]);
      setRun((prev) => activatePowerChip(prev, chipInstanceId, RULES));
    },
    [clearPendingTimer]
  );

  const handleConfirmLifeline = useCallback(() => {
    if (!previewLifeline) return;
    clearPendingTimer();
    const chosen = previewLifeline;
    setPreviewLifeline(null);
    setPreviewChipId(null);
    setRun((prev) =>
      chosen === 'hand'
        ? sacrificeLifeRedrawHand(prev, RULES)
        : sacrificeLifeRedrawRestriction(prev, Math.random)
    );
  }, [previewLifeline, clearPendingTimer]);

  const handleCancelChoice = useCallback(() => {
    setRun((prev) => cancelPendingPowerChoice(prev));
  }, []);

  const handleSelectTrumpSuit = useCallback((suit: Suit) => {
    setRun((prev) => resolvePendingTrumpSuit(prev, suit, RULES));
  }, []);

  const handleConfirmDiscard = useCallback(() => {
    setRun((prev) => resolvePendingDiscard(prev, discardSelection, RULES));
    setDiscardSelection([]);
  }, [discardSelection]);

  const isPausePhase =
    state.phase === 'PRE_TRICK_PAUSE' || state.phase === 'BETWEEN_TRICKS';
  const upcomingLeader = isPausePhase ? getUpcomingLeader(state, RULES) : null;
  const canLeadFromPause =
    isPausePhase && state.pendingChoice === null && upcomingLeader === 'player';

  const legalPlayerCardIds = useMemo(() => {
    if (state.phase === 'PLAYER_TURN') {
      return new Set(
        getLegalMovesForPlayer(state, 'player', RULES).map((card) => card.id)
      );
    }
    if (canLeadFromPause) {
      const effectiveTrump = state.modifiers.noTrumps ? null : state.trumpSuit;
      return new Set(
        RULES.getLegalMoves(state.hands.player, [], effectiveTrump, {
          trumpLocked: state.modifiers.trumpLockNextTrick,
        }).map((card) => card.id)
      );
    }
    return new Set<string>();
  }, [
    state.phase,
    canLeadFromPause,
    state.hands.player,
    state.currentTrick,
    state.trumpSuit,
    state.modifiers.noTrumps,
    state.modifiers.suitBreakNextTrick,
    state.modifiers.trumpLockNextTrick,
  ]);

  const handleCardClick = useCallback(
    (cardId: string) => {
      if (state.pendingChoice?.type === 'discard') {
        const needed = state.pendingChoice.count;
        setDiscardSelection((prev) => {
          if (prev.includes(cardId)) return prev.filter((id) => id !== cardId);
          if (prev.length >= needed) return prev;
          return [...prev, cardId];
        });
        return;
      }

      if (state.pendingChoice?.type === 'chooseHandCard') {
        setRun((prev) => resolvePendingHandCard(prev, cardId, RULES));
        return;
      }

      if (canLeadFromPause) {
        if (!legalPlayerCardIds.has(cardId)) return;
        clearPendingTimer();
        setPreviewChipId(null);
        setPreviewLifeline(null);
        setRun((prev) => {
          const started = startActiveTrick(prev.hand, RULES);
          if (started.phase !== 'PLAYER_TURN') return prev;
          return { ...prev, hand: playCard(started, 'player', cardId, RULES) };
        });
        return;
      }

      if (state.phase === 'PLAYER_TURN') {
        clearPendingTimer();
        setRun((prev) => ({
          ...prev,
          hand: playCard(prev.hand, 'player', cardId, RULES),
        }));
      }
    },
    [
      state.pendingChoice,
      state.phase,
      canLeadFromPause,
      legalPlayerCardIds,
      clearPendingTimer,
    ]
  );

  // Computer takes its turn automatically with a brief natural beat
  useEffect(() => {
    if (screen !== 'game' || state.phase !== 'COMPUTER_TURN' || previewLifeline !== null) {
      return;
    }

    const startTime = performance.now();
    const view = toPublicGameView(state, RULES);
    const chosen = chooseComputerCard(view);
    const elapsed = performance.now() - startTime;
    const waitMs = Math.max(120, COMPUTER_MOVE_DELAY_MS - elapsed);

    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      setRun((prev) => ({
        ...prev,
        hand: playCard(prev.hand, 'computer', chosen.id, RULES),
      }));
    }, waitMs);

    return () => clearPendingTimer();
  }, [
    screen,
    state.phase,
    state.handNumber,
    state.trickHistory.length,
    state.currentTrick.length,
    state.restriction?.id,
    state.voidsClearedAfterTrick,
    previewLifeline,
    clearPendingTimer,
  ]);

  // Brief pause after a completed trick so both cards and winner read clearly
  useEffect(() => {
    if (screen !== 'game' || state.phase !== 'TRICK_COMPLETE') return;

    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      setRun((prev) => advanceAfterTrick(prev, RULES));
    }, TRICK_RESOLVE_DELAY_MS);

    return () => clearPendingTimer();
  }, [screen, state.phase, state.trickHistory.length, clearPendingTimer]);

  const bidOptions = useMemo(() => {
    const opts: number[] = [];
    for (let i = RULES.minBid; i <= RULES.maxBid; i += 1) opts.push(i);
    return opts;
  }, []);

  const effectiveTrumpSuit = state.modifiers.noTrumps ? null : state.trumpSuit;
  const trumpMeta = effectiveTrumpSuit ? SUIT_META[effectiveTrumpSuit] : null;
  const leadSuit =
    state.currentTrick.length > 0 ? state.currentTrick[0].card.suit : null;
  const mustFollowLead =
    state.phase === 'PLAYER_TURN' &&
    !state.modifiers.suitBreakNextTrick &&
    leadSuit !== null &&
    state.hands.player.some((c) => c.suit === leadSuit);

  const computerPlay =
    state.currentTrick.find((p) => p.by === 'computer')?.card ?? null;
  const playerPlay =
    state.currentTrick.find((p) => p.by === 'player')?.card ?? null;

  const trickDisplayNumber =
    state.phase === 'HAND_COMPLETE'
      ? RULES.handSize
      : state.phase === 'TRICK_COMPLETE' || state.phase === 'BETWEEN_TRICKS'
        ? state.trickHistory.length
        : Math.min(state.trickHistory.length + 1, RULES.handSize);

  const activeModLabels = useMemo(
    () => formatActiveModifiers(state.modifiers),
    [state.modifiers]
  );

  const showScore =
    hasActiveMultipliers(state.modifiers) ||
    state.playerPoints !== state.tricksWon.player ||
    Boolean(state.restriction?.usesEffectiveScore);

  const canUseChipsNow =
    run.chips.length > 0 &&
    state.pendingChoice === null &&
    (state.phase === 'PRE_TRICK_PAUSE' ||
      state.phase === 'BETWEEN_TRICKS' ||
      state.phase === 'BIDDING');

  const previewChip =
    previewChipId !== null
      ? (run.chips.find((c) => c.instanceId === previewChipId) ?? null)
      : null;

  const statusText = (() => {
    switch (state.phase) {
      case 'BIDDING':
        return '';
      case 'PRE_TRICK_PAUSE':
        if (upcomingLeader === 'player') {
          return run.chips.length > 0
            ? 'Use a chip or lead a card'
            : 'Lead a card to start';
        }
        return run.chips.length > 0
          ? 'Use any chips before Trick 1'
          : 'Ready to start Trick 1';
      case 'BETWEEN_TRICKS':
        if (upcomingLeader === 'player') {
          if (state.lastTrickWinner === 'player') {
            return run.chips.length > 0
              ? 'You won that trick — use a chip or lead a card'
              : 'You won that trick — lead a card';
          }
          return run.chips.length > 0
            ? 'Use a chip or lead a card'
            : 'Lead a card to continue';
        }
        return state.lastTrickWinner === 'player'
          ? run.chips.length > 0
            ? 'Computer will lead — use chips or continue'
            : 'Computer will lead — ready to continue'
          : run.chips.length > 0
            ? 'Computer won that trick — use chips or continue'
            : 'Computer won that trick — ready to continue';
      case 'COMPUTER_TURN':
        return state.currentTrick.length === 0
          ? 'Computer is leading'
          : 'Computer is playing';
      case 'PLAYER_TURN':
        if (mustFollowLead && leadSuit) {
          return `Follow ${SUIT_META[leadSuit].label}`;
        }
        return state.currentTrick.length === 0
          ? 'Your turn to lead'
          : 'Your turn';
      case 'TRICK_COMPLETE':
        return state.lastTrickWinner === 'player'
          ? 'You win the trick'
          : 'Computer wins the trick';
      case 'HAND_COMPLETE':
        return '';
    }
  })();

  const playerHandCount = state.hands.player.length;
  const handOverlapClass =
    playerHandCount >= 8
      ? '-space-x-5 sm:-space-x-3 md:-space-x-1'
      : playerHandCount >= 6
        ? '-space-x-3 sm:space-x-0 gap-0 sm:gap-1.5 md:gap-2.5'
        : 'gap-1.5 sm:gap-2.5 md:gap-4';

  const revealedSet = useMemo(
    () => new Set(state.modifiers.revealedComputerCardIds),
    [state.modifiers.revealedComputerCardIds]
  );

  if (screen === 'home') {
    return (
      <div className="h-dvh w-full max-w-full flex flex-col wood-rim text-felt-ink overflow-y-auto">
        <HomeScreen
          hasProgress={hasProgress}
          bestHandsCleared={bestHandsCleared}
          onPlay={handlePlay}
          onNewRun={handleRestartRun}
        />
        <SiteFooter />
      </div>
    );
  }

  return (
    <div className="h-dvh w-full max-w-full flex flex-col wood-rim text-felt-ink overflow-hidden">
      {/* Top Bar: mahogany rail, 3 clean zones, zero pills */}
      <header className="flex items-center justify-between gap-2 sm:gap-6 px-3 sm:px-6 md:px-8 h-11 sm:h-12 md:h-14 border-b border-black/40 shrink-0 min-w-0">
        <h1 className="font-display text-[15px] sm:text-lg md:text-xl font-semibold tracking-tight text-felt-ink whitespace-nowrap shrink-0">
          Trick Run
        </h1>

        <div className="flex items-center gap-1.5 sm:gap-3 text-[11px] sm:text-sm text-[#e0d3c2] tabular-nums whitespace-nowrap min-w-0">
          <span className="shrink-0">
            <span className="hidden sm:inline text-[#b8a590]">Hand </span>
            <strong className="font-semibold text-felt-ink">
              <span className="sm:hidden">H</span>
              {run.handNumber}
            </strong>
          </span>
          <span aria-hidden="true" className="text-felt-ink/25">
            ·
          </span>
          <span
            className="inline-flex items-center gap-1 shrink-0"
            aria-label={`${run.lives} of ${run.maxLives} lives remaining`}
          >
            <Shield
              className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#e6b95c] fill-[#e6b95c]/25"
              aria-hidden="true"
            />
            <strong className="font-semibold text-felt-ink">
              {run.lives}
            </strong>
            <span className="hidden md:inline text-[#b8a590]">
              /{run.maxLives}
            </span>
          </span>
          <span aria-hidden="true" className="text-felt-ink/25">
            ·
          </span>
          <span className="inline-flex items-center gap-1 shrink-0">
            {trumpMeta ? (
              <>
                <SuitIcon
                  suit={effectiveTrumpSuit!}
                  className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${trumpMeta.isRed ? 'text-[#eb525a]' : 'text-felt-ink'}`}
                />
                <span className="hidden md:inline">{trumpMeta.label}</span>
              </>
            ) : (
              <span className="text-[#b8a590]">NT</span>
            )}
          </span>
          <span aria-hidden="true" className="text-felt-ink/25">
            ·
          </span>
          <span className="shrink-0">
            <span className="hidden sm:inline text-[#b8a590]">Trick </span>
            <strong className="font-semibold text-felt-ink">
              {trickDisplayNumber}/{RULES.handSize}
            </strong>
          </span>
          <span
            aria-hidden="true"
            className="hidden sm:inline text-felt-ink/25"
          >
            ·
          </span>
          <span
            className="hidden sm:inline-flex items-center gap-1 shrink-0"
            aria-label={`High score: ${bestHandsCleared} hands won`}
          >
            <Trophy
              className="w-3.5 h-3.5 text-[#e6b95c]"
              aria-hidden="true"
            />
            <span className="hidden md:inline text-[#b8a590]">Best </span>
            <strong className="font-semibold text-felt-ink">
              {bestHandsCleared}
            </strong>
          </span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setScreen('home')}
            className="px-2.5 sm:px-3 py-1 sm:py-1.5 text-[11px] sm:text-xs font-medium text-felt-ink bg-black/25 hover:bg-black/45 border border-[#f5f1e8]/25 rounded-md transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            Home
          </button>

          <button
            type="button"
            onClick={handleRestartRun}
            className="px-2.5 sm:px-3.5 py-1 sm:py-1.5 text-[11px] sm:text-sm font-semibold text-[#1b160c] bg-accent hover:bg-accent-hover rounded-md transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-felt-ink"
          >
            New Run
          </button>
        </div>
      </header>

      {/* Main Traditional Green Felt Table */}
      <main className="flex-1 min-h-0 min-w-0 p-1.5 sm:p-2.5 md:p-3 flex">
        <div className="felt-surface flex-1 min-h-0 min-w-0 rounded-2xl border border-[#c9963b]/30 shadow-[inset_0_0_64px_rgba(3,20,12,0.62)] text-felt-ink px-2 sm:px-6 md:px-10 py-2 sm:py-3.5 md:py-4 [@media(max-height:500px)]:py-1 flex flex-col justify-between gap-1 sm:gap-2 overflow-hidden">
          {/* Top Zone: Computer Hand (shows peeked cards face-up) */}
          <section
            aria-label="Computer hand"
            className="flex flex-col items-center gap-1 sm:gap-1.5 shrink-0 min-w-0"
          >
            <div className="flex items-center gap-2 text-[11px] sm:text-sm text-felt-muted tabular-nums leading-none">
              <span className="font-semibold text-felt-ink">Computer</span>
              <span aria-hidden="true" className="text-felt-ink/30">
                ·
              </span>
              <span>
                {state.tricksWon.computer}{' '}
                {state.tricksWon.computer === 1 ? 'trick' : 'tricks'}
              </span>
            </div>
            <div className="w-full flex items-center justify-center gap-1 sm:gap-2 min-h-[calc(var(--card-w-opp)*1.4)]">
              {state.hands.computer.map((card) => {
                const isRevealed = revealedSet.has(card.id);
                return (
                  <PlayingCard
                    key={card.id}
                    card={isRevealed ? card : undefined}
                    faceDown={!isRevealed}
                    role="opp"
                    trumpBadge={isRevealed}
                  />
                );
              })}
              {state.hands.computer.length === 0 && (
                <div
                  style={{ width: 'var(--card-w-opp)' }}
                  className="playing-card-frame rounded-lg border border-dashed border-felt-ink/25 flex items-center justify-center text-[10px] text-felt-muted/70"
                >
                  Empty
                </div>
              )}
            </div>
          </section>

          {/* Center Zone: Restriction + Deck/Trump + Active Trick / Hand Result */}
          <section className="flex-1 min-h-0 flex items-center justify-center">
            {state.phase === 'HAND_COMPLETE' && state.result ? (
              <div className="flex items-center justify-center gap-4 sm:gap-10 md:gap-14 w-full max-w-2xl">
                <div className="hidden sm:flex flex-col items-center gap-1.5 shrink-0">
                  <div className="relative flex items-center">
                    <div
                      aria-hidden="true"
                      style={{
                        width: 'var(--card-w-trump)',
                        transform: 'translate(-8%, 6%)',
                      }}
                      className="playing-card-frame absolute inset-0 rounded-md sm:rounded-lg bg-card-back border border-[#521117]/70 shadow-[0_6px_14px_rgba(0,0,0,0.4)]"
                    />
                    <PlayingCard
                      card={state.trumpCard}
                      role="trump"
                      trumpBadge={Boolean(effectiveTrumpSuit)}
                      dimmed={state.modifiers.noTrumps}
                      className="relative rotate-[2deg]"
                    />
                  </div>
                  <span className="text-[11px] sm:text-xs text-felt-muted whitespace-nowrap">
                    {trumpMeta ? `Trump · ${trumpMeta.label}` : 'No trumps'}
                  </span>
                </div>

                <div className="flex flex-col items-center gap-2 sm:gap-2.5 py-4 px-6 sm:py-5 sm:px-8 rounded-xl bg-card border border-card-edge shadow-[0_14px_34px_rgba(0,0,0,0.45)] text-center text-ink max-w-sm">
                  <h2 className="font-display text-xl sm:text-3xl font-semibold tracking-tight text-ink whitespace-nowrap">
                    {run.runOver
                      ? 'Run over'
                      : state.result.playerWon
                        ? 'You won'
                        : 'You lost'}
                  </h2>

                  <p className="text-xs sm:text-sm text-ink-muted tabular-nums">
                    {state.result.restrictionName
                      ? state.result.restrictionName
                      : `Called ${state.result.playerBid}`}
                    <span aria-hidden="true" className="mx-2 text-ink/25">
                      ·
                    </span>
                    Won {state.result.playerTricks}
                    {showScore && (
                      <>
                        <span aria-hidden="true" className="mx-2 text-ink/25">
                          ·
                        </span>
                        Score {state.result.playerPoints}
                      </>
                    )}
                  </p>

                  {state.result.playerWon && run.lastEarnedChip && (
                    <div className="pt-2.5 mt-0.5 border-t border-[#d8d1c3] text-xs sm:text-sm text-ink w-full">
                      <div className="text-[11px] font-semibold text-[#8c6318] tabular-nums">
                        Earned power chip · L{run.lastEarnedChip.def.tier}
                      </div>
                      <div className="font-semibold text-ink mt-0.5">
                        {run.lastEarnedChip.def.name}
                      </div>
                      <div className="text-[11px] sm:text-xs text-ink-muted mt-0.5">
                        {run.lastEarnedChip.def.description}
                      </div>
                    </div>
                  )}

                  {!state.result.playerWon && !run.runOver && (
                    <p className="text-xs text-ink-muted tabular-nums">
                      Lives remaining: {run.lives}/{run.maxLives}
                    </p>
                  )}

                  {run.runOver && (
                    <div className="flex flex-col items-center gap-0.5 text-xs text-ink-muted tabular-nums">
                      <p>
                        Hands won: <strong className="text-ink">{run.handsCleared}</strong>
                        <span aria-hidden="true" className="mx-2 text-ink/25">
                          ·
                        </span>
                        High score: <strong className="text-ink">{bestHandsCleared}</strong>
                      </p>
                      {isNewHighScore && run.handsCleared > 0 && (
                        <p className="font-semibold text-[#8c6318]">
                          New high score
                        </p>
                      )}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={handleProceedAfterHand}
                    className="mt-1 px-5 py-2 text-xs sm:text-sm font-semibold text-[#1b160c] bg-accent hover:bg-accent-hover rounded-md transition-colors duration-150 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
                  >
                    {run.runOver
                      ? 'Start New Run'
                      : state.result.playerWon
                        ? 'Next Hand'
                        : 'Retry Hand'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center gap-1.5 sm:gap-2.5 w-full">
                {/* Active Restriction Banner (plain unboxed typography on the felt) */}
                {state.restriction && (
                  <div className="flex flex-col items-center text-center max-w-2xl px-3 gap-0.5">
                    <p className="text-[13px] sm:text-sm md:text-[15px] text-felt-ink leading-snug">
                      <span className="font-semibold text-[#e6c47f] tabular-nums">
                        L{state.restriction.tier}
                      </span>
                      <span aria-hidden="true" className="mx-2 text-felt-ink/30">
                        ·
                      </span>
                      <span className="font-semibold">
                        {state.restriction.name}
                      </span>
                    </p>
                    <p className="text-[11px] sm:text-xs text-felt-muted leading-snug">
                      {state.restriction.description}
                    </p>
                  </div>
                )}

                <div className="flex items-start justify-center gap-4 sm:gap-8 md:gap-14 w-full">
                  {/* Draw Deck + Revealed Trump */}
                  <div className="flex flex-col items-center gap-1.5 shrink-0">
                    <div className="relative flex items-center pl-[6px]">
                      <div
                        aria-hidden="true"
                        style={{
                          width: 'var(--card-w-trump)',
                          transform: 'translate(-10%, 6%)',
                        }}
                        className="playing-card-frame absolute top-0 left-[6px] rounded-md sm:rounded-lg bg-card-back border border-[#521117]/70 shadow-[0_6px_14px_rgba(0,0,0,0.4)]"
                      />
                      <PlayingCard
                        card={state.trumpCard}
                        role="trump"
                        trumpBadge={Boolean(effectiveTrumpSuit)}
                        dimmed={state.modifiers.noTrumps}
                        className="relative rotate-[2deg]"
                      />
                    </div>
                    <div className="flex items-center gap-1 text-[10px] sm:text-xs text-felt-muted tabular-nums whitespace-nowrap">
                      {trumpMeta ? (
                        <>
                          <SuitIcon
                            suit={effectiveTrumpSuit!}
                            className={`w-3.5 h-3.5 ${trumpMeta.isRed ? 'text-[#eb525a]' : 'text-felt-ink'}`}
                          />
                          <span className="text-felt-ink font-medium">
                            <span className="hidden sm:inline text-felt-muted font-normal">
                              Trump ·{' '}
                            </span>
                            {trumpMeta.label}
                          </span>
                        </>
                      ) : (
                        <span>No trumps</span>
                      )}
                      <span className="hidden md:inline text-felt-ink/25">
                        ·
                      </span>
                      <span className="hidden md:inline">
                        {Math.max(0, state.deck.length - 1)} left
                      </span>
                    </div>
                  </div>

                  <div
                    aria-hidden="true"
                    className="self-stretch w-px bg-[#c9963b]/25 my-2"
                  />

                  {/* Active Trick Slots */}
                  <div className="flex items-start gap-2.5 sm:gap-5 md:gap-7 shrink-0">
                    <div className="flex flex-col items-center gap-1.5">
                      {computerPlay ? (
                        <PlayingCard
                          card={computerPlay}
                          role="center"
                          highlightWinner={
                            state.phase === 'TRICK_COMPLETE' &&
                            state.lastTrickWinner === 'computer'
                          }
                        />
                      ) : (
                        <div
                          style={{ width: 'var(--card-w-center)' }}
                          className="playing-card-frame rounded-lg border border-dashed border-felt-ink/25 bg-black/15"
                        />
                      )}
                      <span className="text-[10px] sm:text-xs text-felt-muted whitespace-nowrap">
                        Computer
                      </span>
                    </div>

                    <div className="flex flex-col items-center gap-1.5">
                      {playerPlay ? (
                        <PlayingCard
                          card={playerPlay}
                          role="center"
                          highlightWinner={
                            state.phase === 'TRICK_COMPLETE' &&
                            state.lastTrickWinner === 'player'
                          }
                        />
                      ) : (
                        <div
                          style={{ width: 'var(--card-w-center)' }}
                          className="playing-card-frame rounded-lg border border-dashed border-felt-ink/25 bg-black/15"
                        />
                      )}
                      <span className="text-[10px] sm:text-xs text-felt-muted whitespace-nowrap">
                        You
                      </span>
                    </div>
                  </div>
                </div>

                {/* Active Modifiers (unboxed inline text, shown only when active) */}
                {activeModLabels.length > 0 && (
                  <p className="text-[10px] sm:text-xs font-medium text-[#e6c47f] text-center tabular-nums leading-tight px-2">
                    {activeModLabels.join(' · ')}
                  </p>
                )}

                {/* Notice or Turn Prompt */}
                {(state.lastNotice || statusText) &&
                  state.pendingChoice === null && (
                    <p className="text-[11px] sm:text-sm font-medium text-felt-ink text-center leading-tight min-h-[16px]">
                      {state.lastNotice ?? statusText}
                    </p>
                  )}
              </div>
            )}
          </section>

          {/* Inline Controls Bar: Pending Choice OR Bidding OR Plain Power Chip Tray + Lifelines */}
          {state.phase !== 'HAND_COMPLETE' && (
            <section
              aria-label="Controls and power chips"
              className="flex flex-col items-center gap-1.5 shrink-0 min-w-0 w-full"
            >
              {/* Pending Choice: Discard */}
              {state.pendingChoice?.type === 'discard' && (
                <div className="flex flex-wrap items-center justify-center gap-2 text-xs sm:text-sm text-felt-ink">
                  <span className="tabular-nums font-medium">
                    Select {state.pendingChoice.count} to discard (
                    {discardSelection.length}/{state.pendingChoice.count})
                  </span>
                  <button
                    type="button"
                    onClick={handleConfirmDiscard}
                    disabled={
                      discardSelection.length !== state.pendingChoice.count
                    }
                    className="px-3.5 py-1.5 rounded-md text-xs font-semibold bg-accent text-[#1b160c] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer hover:bg-accent-hover transition-colors"
                  >
                    Discard
                  </button>
                </div>
              )}

              {/* Pending Choice: Choose Trump Suit */}
              {state.pendingChoice?.type === 'chooseTrumpSuit' && (
                <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">
                  <span className="text-xs sm:text-sm font-medium text-felt-ink">
                    Choose trump:
                  </span>
                  {SUITS.map((suit) => (
                    <button
                      key={suit}
                      type="button"
                      onClick={() => handleSelectTrumpSuit(suit)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-semibold bg-card border border-card-edge hover:border-accent hover:bg-[#f4efe2] transition-colors cursor-pointer ${
                        SUIT_META[suit].isRed
                          ? 'text-suit-red'
                          : 'text-suit-black'
                      }`}
                    >
                      <SuitIcon suit={suit} className="w-3.5 h-3.5" />
                      <span>{SUIT_META[suit].label}</span>
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={handleCancelChoice}
                    className="px-2.5 py-1.5 rounded-md text-xs text-felt-muted hover:text-felt-ink cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              )}

              {/* Pending Choice: Pick a Card in Hand */}
              {state.pendingChoice?.type === 'chooseHandCard' && (
                <div className="flex flex-wrap items-center justify-center gap-2 text-xs sm:text-sm text-felt-ink">
                  <span className="font-medium">
                    {state.pendingChoice.prompt}
                  </span>
                  <button
                    type="button"
                    onClick={handleCancelChoice}
                    className="px-2.5 py-1.5 rounded-md text-xs text-felt-ink border border-felt-ink/30 bg-black/25 hover:bg-black/45 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              )}

              {/* Optional Bidding Row (if a hand ever has no restriction) */}
              {state.pendingChoice === null && state.phase === 'BIDDING' && (
                <div
                  role="group"
                  aria-label="Call tricks"
                  className="flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-3"
                >
                  <span className="text-[11px] sm:text-sm text-felt-ink whitespace-nowrap font-medium">
                    Call tricks{' '}
                    <span className="text-felt-muted font-normal">
                      (±1 ok)
                    </span>
                  </span>
                  <div className="flex items-center gap-1 sm:gap-1.5 p-1 rounded-lg bg-black/25 border border-felt-ink/20">
                    {bidOptions.map((bid) => (
                      <button
                        key={bid}
                        type="button"
                        onClick={() => handleBid(bid)}
                        className="w-9 h-9 sm:w-10 sm:h-10 [@media(max-height:500px)]:w-8 [@media(max-height:500px)]:h-8 rounded-md text-xs sm:text-sm font-semibold tabular-nums text-ink bg-card hover:bg-accent hover:text-[#1b160c] border border-card-edge transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                      >
                        {bid}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Plain Power Chip Preview Confirmation Line */}
              {canUseChipsNow && previewChip && (
                <div className="flex flex-wrap items-center justify-center gap-2 px-3 py-1.5 rounded-lg bg-card text-ink border border-accent shadow-[0_6px_18px_rgba(0,0,0,0.35)] text-xs max-w-full">
                  <span>
                    <strong className="text-[#8c6318] tabular-nums">
                      L{previewChip.def.tier} · {previewChip.def.name}
                    </strong>
                    : {previewChip.def.description}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleUseChip(previewChip.instanceId)}
                      className="px-3 py-1 rounded bg-accent text-[#1b160c] font-semibold hover:bg-accent-hover cursor-pointer"
                    >
                      Use
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewChipId(null)}
                      className="px-2 py-1 rounded text-ink-muted hover:text-ink cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {/* Plain Power Chip Tray + Continue Button during pauses */}
              {state.pendingChoice === null &&
                isPausePhase &&
                (run.chips.length > 0 || upcomingLeader === 'computer') && (
                  <div className="flex items-center justify-center gap-2 w-full max-w-full">
                    {run.chips.length > 0 && (
                      <div className="flex items-center gap-1.5 overflow-x-auto max-w-full py-0.5 px-1">
                        {run.chips.map((chip) => {
                          const isSelected = previewChipId === chip.instanceId;
                          return (
                            <button
                              key={chip.instanceId}
                              type="button"
                              onClick={() => {
                                setPreviewLifeline(null);
                                setPreviewChipId(
                                  isSelected ? null : chip.instanceId
                                );
                              }}
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-[11px] sm:text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors duration-150 shadow-[0_2px_6px_rgba(0,0,0,0.28)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-felt-ink ${
                                isSelected
                                  ? 'bg-accent text-[#1b160c] border-[#f5f1e8]/70'
                                  : 'bg-[#f5f1e8] text-ink border-[#c9963b]/65 hover:border-accent hover:bg-[#fffdf8]'
                              }`}
                            >
                              <span
                                className={`tabular-nums ${isSelected ? 'text-[#1b160c]/80' : 'text-[#8c6318]'}`}
                              >
                                L{chip.def.tier}
                              </span>
                              <span
                                aria-hidden="true"
                                className={
                                  isSelected ? 'text-[#1b160c]/35' : 'text-ink/25'
                                }
                              >
                                ·
                              </span>
                              <span className="max-w-[110px] sm:max-w-[140px] truncate">
                                {chip.def.shortLabel}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {upcomingLeader === 'computer' && (
                      <button
                        type="button"
                        onClick={handleStartNextTrick}
                        className="px-4 py-1.5 rounded-md text-[11px] sm:text-xs font-semibold bg-accent text-[#1b160c] hover:bg-accent-hover whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-felt-ink"
                      >
                        {state.phase === 'PRE_TRICK_PAUSE'
                          ? 'Start Trick 1'
                          : 'Next Trick'}
                      </button>
                    )}
                  </div>
                )}

              {/* Lifeline Confirmation Strip */}
              {previewLifeline !== null &&
                run.lives > 1 &&
                state.pendingChoice === null && (
                  <div className="flex flex-wrap items-center justify-center gap-2 px-3 py-1.5 rounded-lg bg-card text-ink border border-danger/60 shadow-[0_6px_18px_rgba(0,0,0,0.35)] text-xs max-w-full">
                    <span>
                      {previewLifeline === 'hand'
                        ? `Sacrifice 1 life to redraw your ${state.hands.player.length} ${state.hands.player.length === 1 ? 'card' : 'cards'}?`
                        : `Sacrifice 1 life for a new L${state.restriction?.tier ?? 1} restriction?`}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={handleConfirmLifeline}
                        className="px-3 py-1 rounded bg-danger text-[#fdfcf8] font-semibold hover:bg-[#8a1e1e] cursor-pointer"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewLifeline(null)}
                        className="px-2 py-1 rounded text-ink-muted hover:text-ink cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

              {/* Lifelines Row (spend 1 life when > 1 life left) */}
              {run.lives > 1 &&
                state.pendingChoice === null &&
                state.phase !== 'TRICK_COMPLETE' &&
                (state.hands.player.length > 0 || state.restriction !== null) && (
                  <div className="flex items-center justify-center gap-2">
                    {state.hands.player.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setPreviewChipId(null);
                          setPreviewLifeline(
                            previewLifeline === 'hand' ? null : 'hand'
                          );
                        }}
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-[10px] sm:text-xs border transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                          previewLifeline === 'hand'
                            ? 'bg-danger text-[#fdfcf8] border-danger'
                            : 'bg-black/20 text-felt-ink border-felt-ink/25 hover:border-[#e6c47f]/70 hover:bg-black/35'
                        }`}
                      >
                        <span>Redraw Hand</span>
                        {previewLifeline !== 'hand' && (
                          <span className="inline-flex items-center gap-0.5 text-[#e6c47f] font-medium tabular-nums">
                            <span>−1</span>
                            <Shield
                              className="w-2.5 h-2.5 fill-[#e6c47f]/25"
                              aria-hidden="true"
                            />
                          </span>
                        )}
                      </button>
                    )}

                    {state.restriction !== null && (
                      <button
                        type="button"
                        onClick={() => {
                          setPreviewChipId(null);
                          setPreviewLifeline(
                            previewLifeline === 'restriction'
                              ? null
                              : 'restriction'
                          );
                        }}
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-[10px] sm:text-xs border transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                          previewLifeline === 'restriction'
                            ? 'bg-danger text-[#fdfcf8] border-danger'
                            : 'bg-black/20 text-felt-ink border-felt-ink/25 hover:border-[#e6c47f]/70 hover:bg-black/35'
                        }`}
                      >
                        <span>New Restriction</span>
                        {previewLifeline !== 'restriction' && (
                          <span className="inline-flex items-center gap-0.5 text-[#e6c47f] font-medium tabular-nums">
                            <span>−1</span>
                            <Shield
                              className="w-2.5 h-2.5 fill-[#e6c47f]/25"
                              aria-hidden="true"
                            />
                          </span>
                        )}
                      </button>
                    )}
                  </div>
                )}
            </section>
          )}

          {/* Bottom Zone: Player Hand */}
          <section
            aria-label="Your hand"
            className="flex flex-col items-center gap-1 sm:gap-1.5 shrink-0 min-w-0 w-full"
          >
            <div
              className={`w-full flex items-center justify-center ${handOverlapClass} min-h-[calc(var(--card-w-hand)*1.4)]`}
            >
              {state.hands.player.map((card) => {
                const isDiscard = state.pendingChoice?.type === 'discard';
                const isCardTarget =
                  state.pendingChoice?.type === 'chooseHandCard';
                const isPlayTurn =
                  state.phase === 'PLAYER_TURN' || canLeadFromPause;
                const isLegal = isPlayTurn && legalPlayerCardIds.has(card.id);
                const isInteractive = isDiscard || isCardTarget || isLegal;
                const isDimmed = isPlayTurn && !isLegal;
                const isSelected =
                  isDiscard && discardSelection.includes(card.id);

                return (
                  <PlayingCard
                    key={card.id}
                    card={card}
                    role="hand"
                    playable={isInteractive}
                    dimmed={isDimmed}
                    selected={isSelected}
                    onClick={
                      isInteractive ? () => handleCardClick(card.id) : undefined
                    }
                  />
                );
              })}
              {state.hands.player.length === 0 && (
                <div
                  style={{ width: 'var(--card-w-hand)' }}
                  className="playing-card-frame rounded-lg border border-dashed border-felt-ink/25 flex items-center justify-center text-[10px] text-felt-muted/70"
                >
                  Empty
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 text-[11px] sm:text-sm text-felt-muted tabular-nums leading-none">
              <span className="font-semibold text-felt-ink">You</span>
              <span aria-hidden="true" className="text-felt-ink/30">
                ·
              </span>
              <span>
                {state.tricksWon.player}{' '}
                {state.tricksWon.player === 1 ? 'trick' : 'tricks'}
              </span>
              {showScore && (
                <>
                  <span aria-hidden="true" className="text-felt-ink/30">
                    ·
                  </span>
                  <span className="font-medium text-[#e6c47f]">
                    Score {state.playerPoints}
                  </span>
                </>
              )}
              {state.playerBid !== null && (
                <>
                  <span aria-hidden="true" className="text-felt-ink/30">
                    ·
                  </span>
                  <span>Target {state.playerBid}</span>
                </>
              )}
            </div>
          </section>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
