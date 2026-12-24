import type { CSSProperties } from 'react';
import type { Card, Suit } from '../game/types';
import { SUIT_META } from '../game/rules';

interface SuitIconProps {
  suit: Suit;
  className?: string;
}

/**
 * Classic playing card suit icons: hearts, diamonds, spades, clubs.
 */
export function SuitIcon({ suit, className = 'w-4 h-4' }: SuitIconProps) {
  switch (suit) {
    case 'hearts':
      return (
        <svg
          viewBox="0 0 24 24"
          className={className}
          fill="currentColor"
          aria-hidden="true"
        >
          <path d="M12 21.1c-.3 0-.6-.1-.8-.3l-7-6.6C2.1 12.2 1.5 9.8 2 7.5 2.6 4.7 5 2.9 7.7 2.9c1.7 0 3.3.8 4.3 2.1 1-1.3 2.6-2.1 4.3-2.1 2.7 0 5.1 1.8 5.7 4.6.5 2.3-.1 4.7-2.2 6.7l-7 6.6c-.2.2-.5.3-.8.3z" />
        </svg>
      );
    case 'diamonds':
      return (
        <svg
          viewBox="0 0 24 24"
          className={className}
          fill="currentColor"
          aria-hidden="true"
        >
          <path d="M12 1.8 20.6 12 12 22.2 3.4 12z" />
        </svg>
      );
    case 'spades':
      return (
        <svg
          viewBox="0 0 24 24"
          className={className}
          fill="currentColor"
          aria-hidden="true"
        >
          <path d="M12 1.9C9.6 5.1 3 9.7 3 14.1c0 2.6 2 4.6 4.5 4.6 1.5 0 2.7-.7 3.5-1.7-.1 1.8-.9 3.4-2.5 4.4h7c-1.6-1-2.4-2.6-2.5-4.4.8 1 2 1.7 3.5 1.7 2.5 0 4.5-2 4.5-4.6 0-4.4-6.6-9-9-12.2z" />
        </svg>
      );
    case 'clubs':
      return (
        <svg
          viewBox="0 0 24 24"
          className={className}
          fill="currentColor"
          aria-hidden="true"
        >
          <circle cx="12" cy="7.2" r="4.3" />
          <circle cx="7.1" cy="13.2" r="4.1" />
          <circle cx="16.9" cy="13.2" r="4.1" />
          <path d="M10.4 13.8h3.2c0 2.9.6 5.4 2.4 7.3H8c1.8-1.9 2.4-4.4 2.4-7.3z" />
        </svg>
      );
  }
}

export type CardSlotRole = 'opp' | 'trump' | 'center' | 'hand';

interface PlayingCardProps {
  card?: Card;
  faceDown?: boolean;
  role?: CardSlotRole;
  playable?: boolean;
  dimmed?: boolean;
  selected?: boolean;
  highlightWinner?: boolean;
  trumpBadge?: boolean;
  onClick?: () => void;
  className?: string;
}

const ROLE_WIDTH_VAR: Record<CardSlotRole, string> = {
  opp: 'var(--card-w-opp)',
  trump: 'var(--card-w-trump)',
  center: 'var(--card-w-center)',
  hand: 'var(--card-w-hand)',
};

export function PlayingCard({
  card,
  faceDown = false,
  role = 'hand',
  playable = false,
  dimmed = false,
  selected = false,
  highlightWinner = false,
  trumpBadge = false,
  onClick,
  className = '',
}: PlayingCardProps) {
  const widthStyle: CSSProperties = { width: ROLE_WIDTH_VAR[role] };
  const baseBox =
    'playing-card-frame relative rounded-md sm:rounded-lg select-none shrink-0 transition-transform duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none motion-reduce:transform-none';

  if (faceDown || !card) {
    return (
      <div
        style={widthStyle}
        className={`${baseBox} bg-card p-[3px] sm:p-1 shadow-[0_6px_14px_rgba(0,0,0,0.38)] border border-card-edge ${className}`}
        aria-label="Face-down card"
      >
        <div className="w-full h-full rounded-[4px] sm:rounded-[5px] card-back-pattern border border-[#521117]/60" />
      </div>
    );
  }

  const meta = SUIT_META[card.suit];
  const suitColor = meta.isRed ? 'text-suit-red' : 'text-suit-black';
  const isFaceCard =
    card.rank === 'J' || card.rank === 'Q' || card.rank === 'K';

  const interactiveClasses = playable
    ? 'cursor-pointer hover:-translate-y-2 hover:shadow-[0_14px_24px_rgba(0,0,0,0.45)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:-translate-y-2 active:translate-y-0'
    : 'cursor-default';

  const stateClasses = [
    selected
      ? '-translate-y-2.5 ring-2 ring-accent shadow-[0_0_20px_rgba(201,150,59,0.48),0_10px_20px_rgba(0,0,0,0.4)]'
      : highlightWinner
        ? 'ring-2 ring-accent shadow-[0_0_22px_rgba(201,150,59,0.55),0_8px_18px_rgba(0,0,0,0.4)]'
        : 'shadow-[0_6px_14px_rgba(0,0,0,0.32)]',
    dimmed ? 'opacity-45' : 'opacity-100',
    trumpBadge ? 'ring-1 ring-accent/80' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const content = (
    <>
      <div
        className={`absolute top-[6%] left-[7%] flex flex-col items-center leading-none ${suitColor}`}
      >
        <span className="text-[clamp(11px,20cqw,22px)] font-bold tracking-tight tabular-nums">
          {card.rank}
        </span>
        <SuitIcon
          suit={card.suit}
          className="w-[clamp(9px,15cqw,17px)] h-[clamp(9px,15cqw,17px)] mt-[6%]"
        />
      </div>

      <div
        className={`absolute inset-0 flex items-center justify-center ${suitColor}`}
      >
        {isFaceCard ? (
          <div className="flex flex-col items-center justify-center w-[52%] h-[50%] rounded-[5cqw] border border-current/25">
            <span className="font-display text-[clamp(11px,23cqw,25px)] font-semibold leading-none">
              {card.rank}
            </span>
            <SuitIcon
              suit={card.suit}
              className="w-[clamp(10px,18cqw,20px)] h-[clamp(10px,18cqw,20px)] mt-[6%]"
            />
          </div>
        ) : (
          <SuitIcon
            suit={card.suit}
            className="w-[clamp(18px,38cqw,44px)] h-[clamp(18px,38cqw,44px)]"
          />
        )}
      </div>

      <div
        className={`absolute bottom-[6%] right-[7%] flex flex-col items-center leading-none rotate-180 ${suitColor}`}
      >
        <span className="text-[clamp(11px,20cqw,22px)] font-bold tracking-tight tabular-nums">
          {card.rank}
        </span>
        <SuitIcon
          suit={card.suit}
          className="w-[clamp(9px,15cqw,17px)] h-[clamp(9px,15cqw,17px)] mt-[6%]"
        />
      </div>
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        style={widthStyle}
        onClick={onClick}
        disabled={!playable}
        aria-label={`${card.rank} of ${meta.label}${playable ? '' : ' (must follow suit)'}`}
        className={`${baseBox} bg-card border border-card-edge text-left ${interactiveClasses} ${stateClasses} ${className}`}
      >
        {content}
      </button>
    );
  }

  return (
    <div
      style={widthStyle}
      className={`${baseBox} bg-card border border-card-edge ${stateClasses} ${className}`}
      aria-label={`${card.rank} of ${meta.label}`}
    >
      {content}
    </div>
  );
}
