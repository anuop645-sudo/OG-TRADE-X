import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Flame, HelpCircle, RotateCcw, Swords, Trash2, Users, X } from 'lucide-react';
import dragonPortrait from '../assets/images/dragon_fighter_portrait_1796906422004.jpg';
import tigerPortrait from '../assets/images/tiger_fighter_portrait_1796906422842.jpg';
import {
  playClickSound,
  playOrderSound,
  playSettleSound,
  playTickSound,
  playWinSound,
} from '../utils/soundFx';
import { MAX_BET_LIMIT, formatCurrency } from '../utils/tradingEngine';

export type DragonTigerZoneId = 'dragon' | 'tie' | 'tiger';

export interface DragonTigerCard {
  rank: number;
  label: string;
  suit: 'spades' | 'hearts' | 'diamonds' | 'clubs';
}

export interface DragonTigerDealResult {
  ok: boolean;
  error?: string;
  dragonCard?: DragonTigerCard;
  tigerCard?: DragonTigerCard;
  outcome?: DragonTigerZoneId;
  staked?: number;
  netStake?: number;
  payout?: number;
  net?: number;
  winStreak?: number;
  streakCutRate?: number;
}

interface DragonTigerGameProps {
  demoBalance: number;
  soundEnabled: boolean;
  onDealRound: (bets: Record<DragonTigerZoneId, number>) => Promise<DragonTigerDealResult>;
  onShowRules?: () => void;
  resetKey: number;
  playerLabel?: string;
  onlineCount?: number;
  maxBetLimit?: number;
  isAdmin?: boolean;
}

const CASINO_CHIPS = [
  { value: 10, bg: 'bg-emerald-600', ring: 'border-emerald-300', label: '10' },
  { value: 50, bg: 'bg-lime-600', ring: 'border-lime-200', label: '50' },
  { value: 200, bg: 'bg-amber-500', ring: 'border-amber-200', label: '200' },
  { value: 1000, bg: 'bg-purple-600', ring: 'border-purple-200', label: '1000' },
  { value: 5000, bg: 'bg-orange-600', ring: 'border-orange-200', label: '5000' },
  { value: 25000, bg: 'bg-rose-600', ring: 'border-rose-200', label: '25K' },
];
const ADMIN_100CR_CHIP = {
  value: 1_000_000_000,
  bg: 'bg-indigo-600',
  ring: 'border-amber-300',
  label: '100Cr',
};

const EMPTY_BETS: Record<DragonTigerZoneId, number> = {
  dragon: 0,
  tie: 0,
  tiger: 0,
};

const DEMO_PLAYERS_LEFT = [
  { name: 'Raja M.', initials: 'RM', balance: 42100, badge: 'Top' },
  { name: 'Sumit D.', initials: 'SD', balance: 15800, badge: '' },
  { name: 'Tarun V.', initials: 'TV', balance: 7290, badge: '' },
];

const DEMO_PLAYERS_RIGHT = [
  { name: 'Pooja S.', initials: 'PS', balance: 29450, badge: 'Lucky' },
  { name: 'Gaurav N.', initials: 'GN', balance: 11200, badge: '' },
  { name: 'Harsh B.', initials: 'HB', balance: 8340, badge: '' },
];

const SUIT_GLYPH: Record<DragonTigerCard['suit'], string> = {
  spades: '♠',
  hearts: '♥',
  diamonds: '♦',
  clubs: '♣',
};

const PlayingCardView: React.FC<{
  side: 'dragon' | 'tiger';
  card: DragonTigerCard;
  dealing: boolean;
  isWinner: boolean;
  dealRoundKey: number;
}> = ({ side, card, dealing, isWinner, dealRoundKey }) => {
  const isRed = card.suit === 'hearts' || card.suit === 'diamonds';
  const glyph = SUIT_GLYPH[card.suit];

  if (dealing) {
    return (
      <div
        className={`flex h-20 w-14 sm:h-32 sm:w-24 flex-col items-center justify-center rounded-xl border-2 border-amber-300/75 bg-gradient-to-br from-[#611622] via-[#3B0A13] to-[#1A0408] shadow-xl shrink-0 ${
          side === 'dragon' ? 'animate-dt-slide-dragon' : 'animate-dt-slide-tiger'
        }`}
      >
        <div className="flex h-14 w-10 sm:h-24 sm:w-16 items-center justify-center rounded-lg border border-amber-300/45 bg-black/25">
          <Swords className="h-5 w-5 sm:h-7 sm:w-7 text-amber-300/85" aria-hidden="true" />
        </div>
      </div>
    );
  }

  return (
    <div
      key={`flip-${side}-${dealRoundKey}`}
      style={{
        animationDelay: side === 'tiger' ? '150ms' : '0ms',
      }}
      className={`relative flex h-20 w-14 sm:h-32 sm:w-24 shrink-0 flex-col justify-between rounded-xl border-2 bg-white p-1.5 sm:p-2 shadow-xl transition-transform animate-dt-card-flip ${
        isWinner
          ? 'border-amber-300 ring-2 ring-amber-400 scale-[1.06] shadow-[0_0_20px_rgba(251,191,36,0.5)]'
          : side === 'dragon'
            ? 'border-sky-300/90'
            : 'border-orange-300/90'
      }`}
    >
      <div
        className={`flex items-center justify-between text-xs sm:text-sm font-black leading-none ${
          isRed ? 'text-rose-600' : 'text-slate-900'
        }`}
      >
        <span>{card.label}</span>
        <span>{glyph}</span>
      </div>

      <div
        className={`text-center text-2xl sm:text-4xl leading-none ${
          isRed ? 'text-rose-600' : 'text-slate-900'
        }`}
      >
        {glyph}
      </div>

      <div
        className={`flex items-center justify-between text-xs sm:text-sm font-black leading-none rotate-180 ${
          isRed ? 'text-rose-600' : 'text-slate-900'
        }`}
      >
        <span>{card.label}</span>
        <span>{glyph}</span>
      </div>
    </div>
  );
};

function generateInitialBeadRoad(): Array<{
  outcome: DragonTigerZoneId;
  dragonLabel: string;
  tigerLabel: string;
}> {
  const rows: Array<{
    outcome: DragonTigerZoneId;
    dragonLabel: string;
    tigerLabel: string;
  }> = [
    { outcome: 'dragon', dragonLabel: 'K', tigerLabel: '7' },
    { outcome: 'tiger', dragonLabel: '4', tigerLabel: 'Q' },
    { outcome: 'dragon', dragonLabel: 'J', tigerLabel: '9' },
    { outcome: 'tie', dragonLabel: '8', tigerLabel: '8' },
    { outcome: 'tiger', dragonLabel: '5', tigerLabel: '10' },
    { outcome: 'tiger', dragonLabel: '2', tigerLabel: 'A' },
    { outcome: 'dragon', dragonLabel: 'Q', tigerLabel: '3' },
    { outcome: 'dragon', dragonLabel: '9', tigerLabel: '6' },
    { outcome: 'tiger', dragonLabel: '3', tigerLabel: 'K' },
    { outcome: 'dragon', dragonLabel: '10', tigerLabel: '4' },
    { outcome: 'tiger', dragonLabel: '6', tigerLabel: 'J' },
    { outcome: 'tie', dragonLabel: 'A', tigerLabel: 'A' },
  ];
  return rows;
}

function generatePoolTotals(): Record<DragonTigerZoneId, number> {
  return {
    dragon: 26400 + Math.floor(Math.random() * 30000),
    tie: 5200 + Math.floor(Math.random() * 7500),
    tiger: 24900 + Math.floor(Math.random() * 30000),
  };
}

function drawLocalCardPair(): { dragonCard: DragonTigerCard; tigerCard: DragonTigerCard } {
  const SUITS: DragonTigerCard['suit'][] = ['spades', 'hearts', 'diamonds', 'clubs'];
  const RANK_LABELS = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  const idx1 = Math.floor(Math.random() * 52);
  let idx2 = Math.floor(Math.random() * 51);
  if (idx2 >= idx1) idx2 += 1;

  const decode = (idx: number): DragonTigerCard => {
    const rank = (idx % 13) + 1;
    const suit = SUITS[Math.floor(idx / 13)] ?? 'spades';
    return { rank, label: RANK_LABELS[rank] || String(rank), suit };
  };

  return { dragonCard: decode(idx1), tigerCard: decode(idx2) };
}

export const DragonTigerGame: React.FC<DragonTigerGameProps> = ({
  demoBalance,
  soundEnabled,
  onDealRound,
  onShowRules,
  resetKey,
  playerLabel,
  onlineCount,
  maxBetLimit = MAX_BET_LIMIT,
  isAdmin = false,
}) => {
  const casinoChips = isAdmin ? [...CASINO_CHIPS, ADMIN_100CR_CHIP] : CASINO_CHIPS;
  const hasBetCap = Number.isFinite(maxBetLimit);
  const [selectedChip, setSelectedChip] = useState<number>(10);
  const [bets, setBets] = useState<Record<DragonTigerZoneId, number>>(EMPTY_BETS);
  const [lastBets, setLastBets] = useState<Record<DragonTigerZoneId, number> | null>(null);
  const [poolTotals, setPoolTotals] = useState<Record<DragonTigerZoneId, number>>(generatePoolTotals);
  const [history, setHistory] = useState(generateInitialBeadRoad);
  const [cards, setCards] = useState<{ dragon: DragonTigerCard; tiger: DragonTigerCard }>({
    dragon: { rank: 13, label: 'K', suit: 'spades' },
    tiger: { rank: 9, label: '9', suit: 'hearts' },
  });
  const [dealRoundKey, setDealRoundKey] = useState<number>(0);
  const [phase, setPhase] = useState<'betting' | 'dealing' | 'revealed'>('betting');
  const [roundSeconds, setRoundSeconds] = useState<number>(15);
  const [showRules, setShowRules] = useState<boolean>(false);
  const [statusBanner, setStatusBanner] = useState<{
    outcome: DragonTigerZoneId;
    dragonLabel: string;
    tigerLabel: string;
    staked: number;
    netStake: number;
    payout: number;
    net: number;
    winStreak: number;
    streakCutRate: number;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [dragonImgError, setDragonImgError] = useState<boolean>(false);
  const [tigerImgError, setTigerImgError] = useState<boolean>(false);

  const betsRef = useRef(bets);
  betsRef.current = bets;
  const demoBalanceRef = useRef(demoBalance);
  demoBalanceRef.current = demoBalance;
  const soundRef = useRef(soundEnabled);
  soundRef.current = soundEnabled;
  const isDealingRef = useRef(false);
  const roundEndMsRef = useRef<number>(Date.now() + 15 * 1000);
  const lastTickSecRef = useRef<number>(-1);

  useEffect(() => {
    if (resetKey > 0) {
      isDealingRef.current = false;
      setBets(EMPTY_BETS);
      setStatusBanner(null);
      setErrorMsg(null);
      setPhase('betting');
      roundEndMsRef.current = Date.now() + 15 * 1000;
      setRoundSeconds(15);
    }
  }, [resetKey]);

  const totalBet = useMemo(
    () => bets.dragon + bets.tie + bets.tiger,
    [bets]
  );

  const executeDeal = useCallback(async () => {
    if (isDealingRef.current) return;
    const currentBets = betsRef.current;
    const betSum = currentBets.dragon + currentBets.tie + currentBets.tiger;

    if (betSum > demoBalanceRef.current) {
      setErrorMsg('Insufficient demo balance. Clear bets or wait for 24h Claim 10K.');
      roundEndMsRef.current = Date.now() + 15 * 1000;
      setRoundSeconds(15);
      return;
    }

    isDealingRef.current = true;
    setErrorMsg(null);
    setPhase('dealing');
    if (betSum > 0) {
      setLastBets({ ...currentBets });
    }
    playOrderSound(soundRef.current);

    const dealDelay = new Promise<void>((resolve) => {
      window.setTimeout(resolve, 1050);
    });

    let serverDeal: DragonTigerDealResult | null = null;
    if (betSum > 0) {
      try {
        const [dealRes] = await Promise.all([onDealRound(currentBets), dealDelay]);
        serverDeal = dealRes;
      } catch (err) {
        serverDeal = {
          ok: false,
          error: err instanceof Error ? err.message : 'Unable to deal cards on server.',
        };
      }
    } else {
      await dealDelay;
    }

    if (betSum > 0 && (!serverDeal || !serverDeal.ok || !serverDeal.dragonCard || !serverDeal.tigerCard)) {
      isDealingRef.current = false;
      roundEndMsRef.current = Date.now() + 15 * 1000;
      lastTickSecRef.current = -1;
      setRoundSeconds(15);
      setPhase('betting');
      setErrorMsg(serverDeal?.error || 'Unable to validate deal.');
      return;
    }

    const localPair = drawLocalCardPair();
    const dragonCard = serverDeal?.dragonCard ?? localPair.dragonCard;
    const tigerCard = serverDeal?.tigerCard ?? localPair.tigerCard;
    const outcome: DragonTigerZoneId =
      serverDeal?.outcome ??
      (dragonCard.rank > tigerCard.rank
        ? 'dragon'
        : tigerCard.rank > dragonCard.rank
          ? 'tiger'
          : 'tie');

    setCards({ dragon: dragonCard, tiger: tigerCard });
    setDealRoundKey((k) => k + 1);
    setHistory((prev) =>
      [
        {
          outcome,
          dragonLabel: dragonCard.label,
          tigerLabel: tigerCard.label,
        },
        ...prev,
      ].slice(0, 14)
    );
    setPoolTotals(generatePoolTotals());

    if (betSum > 0 && serverDeal) {
      const payout = serverDeal.payout ?? 0;
      if (payout > 0) {
        playWinSound(soundRef.current);
      } else {
        playSettleSound(soundRef.current);
      }
      setStatusBanner({
        outcome,
        dragonLabel: dragonCard.label,
        tigerLabel: tigerCard.label,
        staked: serverDeal.staked ?? betSum,
        netStake: serverDeal.netStake ?? betSum,
        payout,
        net: serverDeal.net ?? -betSum,
        winStreak: serverDeal.winStreak ?? 0,
        streakCutRate: serverDeal.streakCutRate ?? 0,
      });
    } else {
      playSettleSound(soundRef.current);
      setStatusBanner(null);
    }

    setBets(EMPTY_BETS);
    isDealingRef.current = false;
    roundEndMsRef.current = Date.now() + 15 * 1000;
    lastTickSecRef.current = -1;
    setRoundSeconds(15);
    setPhase('revealed');
  }, [onDealRound]);

  useEffect(() => {
    roundEndMsRef.current = Date.now() + 15 * 1000;
    const timer = window.setInterval(() => {
      if (isDealingRef.current) return;
      const left = Math.max(0, Math.ceil((roundEndMsRef.current - Date.now()) / 1000));
      setRoundSeconds(left);

      if (left > 0 && left <= 3 && lastTickSecRef.current !== left) {
        lastTickSecRef.current = left;
        playTickSound(soundRef.current);
      }

      if (left <= 0) {
        void executeDeal();
      }
    }, 200);

    return () => window.clearInterval(timer);
  }, [executeDeal]);

  const handleZoneTap = (zone: DragonTigerZoneId) => {
    if (phase === 'dealing') return;
    setErrorMsg(null);
    if (hasBetCap && totalBet + selectedChip > maxBetLimit) {
      setErrorMsg(`Max bet limit is ${formatCurrency(maxBetLimit)} DC per round.`);
      return;
    }
    if (totalBet + selectedChip > demoBalance) {
      setErrorMsg(
        `Insufficient balance. Lower chip or wait for ${hasBetCap ? '24h Claim 10K' : '1h Claim 1Cr'}.`
      );
      return;
    }
    playClickSound(soundEnabled);
    if (phase === 'revealed') {
      setPhase('betting');
    }
    setBets((prev) => ({
      ...prev,
      [zone]: prev[zone] + selectedChip,
    }));
  };

  const handleClear = () => {
    if (phase === 'dealing') return;
    playClickSound(soundEnabled);
    setBets(EMPTY_BETS);
    setErrorMsg(null);
  };

  const handleRepeat = () => {
    if (phase === 'dealing' || !lastBets) return;
    const needed = lastBets.dragon + lastBets.tie + lastBets.tiger;
    if (needed <= 0) return;
    if (hasBetCap && needed > maxBetLimit) {
      setErrorMsg(`Max bet limit is ${formatCurrency(maxBetLimit)} DC per round.`);
      return;
    }
    if (needed > demoBalance) {
      setErrorMsg('Insufficient balance to repeat last bets.');
      return;
    }
    playClickSound(soundEnabled);
    setBets({ ...lastBets });
    setPhase('betting');
    setErrorMsg(null);
  };

  const currentOutcome: DragonTigerZoneId =
    cards.dragon.rank > cards.tiger.rank
      ? 'dragon'
      : cards.tiger.rank > cards.dragon.rank
        ? 'tiger'
        : 'tie';

  return (
    <section className="space-y-3">
      <div className="rounded-2xl border border-rose-400/35 bg-gradient-to-b from-[#330A11] via-[#21060B] to-[#120306] p-2.5 text-white shadow-xl sm:p-4">
        {/* Top Table Bar */}
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => {
                playClickSound(soundEnabled);
                setShowRules((prev) => !prev);
              }}
              aria-expanded={showRules}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-rose-300/50 bg-rose-700 text-white hover:bg-rose-600 transition-colors"
              title="Dragon vs Tiger Rules"
            >
              <HelpCircle className="h-4 w-4" aria-hidden="true" />
            </button>
            <span className="truncate font-display text-sm font-bold tracking-wide text-amber-200 sm:text-base">
              Dragon vs Tiger
            </span>
            {typeof onlineCount === 'number' && (
              <span className="hidden sm:inline-flex items-center gap-1 rounded-md border border-emerald-400/35 bg-emerald-500/15 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-200 tabular-nums shrink-0">
                <Users className="h-3 w-3 text-emerald-300 shrink-0" aria-hidden="true" />
                <span>{onlineCount.toLocaleString()} Online</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <div className="inline-flex items-center gap-1 rounded-full border border-amber-300/60 bg-slate-900/85 px-2.5 py-1 text-[11px] sm:text-xs font-bold text-amber-100 whitespace-nowrap">
              <Swords className="h-3.5 w-3.5 text-amber-300 shrink-0" aria-hidden="true" />
              <span>
                {phase === 'dealing'
                  ? 'Dealing...'
                  : totalBet > 0
                    ? `${formatCurrency(totalBet)} DC`
                    : 'Place Bet'}
              </span>
            </div>

            <div
              className={`rounded-full border px-2.5 py-1 font-mono text-[11px] sm:text-xs font-extrabold tabular-nums whitespace-nowrap ${
                phase === 'dealing'
                  ? 'border-amber-400 bg-amber-500/25 text-amber-200'
                  : roundSeconds <= 3
                    ? 'border-rose-400 bg-rose-500/25 text-rose-200'
                    : 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
              }`}
            >
              {phase === 'dealing'
                ? 'Deal'
                : `00:${String(roundSeconds).padStart(2, '0')}`}
            </div>
          </div>
        </div>

        {/* Rules Drawer */}
        {showRules && (
          <div className="mb-3 rounded-xl border border-amber-300/40 bg-white p-3.5 text-slate-900 shadow-md">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <h3 className="font-display text-sm font-bold text-rose-800">
                Dragon vs Tiger Rules
              </h3>
              <div className="flex items-center gap-3">
                {onShowRules && (
                  <button
                    type="button"
                    onClick={onShowRules}
                    className="text-xs font-semibold text-blue-600 hover:underline"
                  >
                    Full Rules
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowRules(false)}
                  aria-label="Close Dragon Tiger Rules"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
            <div className="mt-2.5 grid grid-cols-1 gap-2 text-xs sm:grid-cols-3">
              <div className="rounded-lg bg-sky-50 px-3 py-2">
                <span className="font-bold text-sky-700">Dragon / Tiger = 2x</span>
                <p className="mt-0.5 text-slate-600">
                  Jiska card bada hoga (A=1 lowest, K=13 highest) wo jeetega aur 2x payout milega.
                </p>
              </div>
              <div className="rounded-lg bg-emerald-50 px-3 py-2">
                <span className="font-bold text-emerald-700">Tie Match = 9x</span>
                <p className="mt-0.5 text-slate-600">
                  Dragon aur Tiger dono par same rank aane par Tie bet ko 9x payout milta hai.
                </p>
              </div>
              <div className="rounded-lg bg-rose-50 px-3 py-2">
                <span className="font-bold text-rose-700">30% Cut &amp; Streak Rules</span>
                <p className="mt-0.5 text-slate-600">
                  Har bet par 30% deduction ke baad net 70% stake par win calculate hota hai.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Recent Bead Road History */}
        <div className="mb-2.5 flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/30 px-2.5 py-1.5 sm:px-3 sm:py-2">
          <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-amber-200/90 shrink-0">
            History
          </span>
          <div className="flex items-center gap-1.5 overflow-x-auto py-0.5">
            {history.map((item, idx) => (
              <span
                key={idx}
                title={`Dragon ${item.dragonLabel} vs Tiger ${item.tigerLabel}`}
                className={`inline-flex h-6 min-w-[26px] shrink-0 items-center justify-center rounded-md px-1.5 font-mono text-[10px] font-extrabold ${
                  item.outcome === 'dragon'
                    ? 'bg-sky-600 text-white'
                    : item.outcome === 'tiger'
                      ? 'bg-orange-600 text-white'
                      : 'bg-emerald-500 text-slate-950'
                } ${idx === 0 ? 'ring-2 ring-amber-300' : 'opacity-85'}`}
              >
                {item.outcome === 'dragon' ? 'D' : item.outcome === 'tiger' ? 'T' : 'TIE'}
              </span>
            ))}
          </div>
        </div>

        {/* Main Battle Arena + XL Side Seats */}
        <div className="grid grid-cols-1 gap-3 xl:grid-cols-[120px_1fr_120px] items-center">
          <div className="hidden xl:flex flex-col gap-3">
            {DEMO_PLAYERS_LEFT.map((p) => (
              <div
                key={p.name}
                className="flex flex-col items-center rounded-xl border border-amber-400/20 bg-black/35 p-2 text-center"
              >
                {p.badge && (
                  <span className="mb-1 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                    {p.badge}
                  </span>
                )}
                <div className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-amber-400/70 bg-gradient-to-b from-slate-700 to-slate-900 text-xs font-bold text-white">
                  {p.initials}
                </div>
                <span className="mt-1 truncate max-w-[100px] text-[11px] font-medium text-slate-200">
                  {p.name}
                </span>
                <span className="font-mono text-[11px] font-bold text-amber-300 tabular-nums">
                  {p.balance.toLocaleString()}
                </span>
              </div>
            ))}
          </div>

          <div className="space-y-2.5 sm:space-y-3 rounded-2xl border-2 sm:border-4 border-amber-400/80 bg-gradient-to-b from-[#3E0F18] via-[#27080E] to-[#1A0508] p-2 sm:p-4 shadow-inner">
            {/* Dragon vs Tiger Card Showdown */}
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-1.5 sm:gap-5 rounded-xl border border-white/15 bg-black/35 px-2 py-2.5 sm:px-3 sm:py-4">
              {/* Dragon Side */}
              <div className="flex items-center justify-center gap-1.5 sm:flex-col sm:gap-2">
                <div className="flex flex-col items-center gap-1">
                  <div
                    className={`relative h-12 w-12 sm:h-20 sm:w-20 overflow-hidden rounded-xl sm:rounded-2xl border-2 bg-gradient-to-b from-sky-900 to-slate-950 shadow-lg transition-transform ${
                      phase === 'revealed' && currentOutcome === 'dragon'
                        ? 'animate-arena-win scale-105 border-amber-300 ring-2 ring-amber-400/80 shadow-[0_0_20px_rgba(56,189,248,0.55)]'
                        : 'border-sky-400/75'
                    }`}
                  >
                    {!dragonImgError ? (
                      <img
                        src={dragonPortrait}
                        alt="Royal Dragon mascot portrait"
                        referrerPolicy="no-referrer"
                        onError={() => setDragonImgError(true)}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center">
                        <Flame className="h-6 w-6 sm:h-8 sm:w-8 text-sky-400" aria-hidden="true" />
                      </div>
                    )}
                  </div>

                  <span className="inline-flex items-center gap-0.5 text-[10px] sm:text-sm font-black uppercase tracking-wider text-sky-300">
                    <Flame className="h-3 w-3 sm:h-4 sm:w-4 text-sky-400" aria-hidden="true" />
                    Dragon
                  </span>
                </div>

                <PlayingCardView
                  side="dragon"
                  card={cards.dragon}
                  dealing={phase === 'dealing'}
                  isWinner={phase === 'revealed' && currentOutcome === 'dragon'}
                  dealRoundKey={dealRoundKey}
                />
              </div>

              {/* Center VS */}
              <div className="flex flex-col items-center gap-1">
                <div
                  className={`flex h-9 w-9 sm:h-11 sm:w-11 items-center justify-center rounded-full border-2 border-amber-300 bg-gradient-to-b from-amber-400 to-orange-600 font-display text-xs sm:text-sm font-black text-slate-950 shadow-lg ${
                    phase === 'dealing' ? 'animate-dt-vs-clash' : ''
                  }`}
                >
                  VS
                </div>
                {phase === 'dealing' ? (
                  <span className="rounded-full border border-amber-300/40 bg-amber-500/20 px-2 py-0.5 text-[9px] sm:text-[10px] font-extrabold uppercase tracking-wide text-amber-200 whitespace-nowrap">
                    DEAL
                  </span>
                ) : (
                  <span
                    key={`badge-${dealRoundKey}`}
                    className={`animate-7ud-pop rounded-full px-1.5 sm:px-2.5 py-0.5 text-[9px] sm:text-[10px] font-extrabold uppercase tracking-wide whitespace-nowrap ${
                      currentOutcome === 'dragon'
                        ? 'bg-sky-500/25 text-sky-200 border border-sky-300/40'
                        : currentOutcome === 'tiger'
                          ? 'bg-orange-500/25 text-orange-200 border border-orange-300/40'
                          : 'bg-emerald-500/25 text-emerald-200 border border-emerald-300/40'
                    }`}
                  >
                    {currentOutcome === 'tie' ? 'TIE' : `${currentOutcome.toUpperCase()}`}
                  </span>
                )}
              </div>

              {/* Tiger Side */}
              <div className="flex flex-row-reverse items-center justify-center gap-1.5 sm:flex-col sm:gap-2">
                <div className="flex flex-col items-center gap-1">
                  <div
                    className={`relative h-12 w-12 sm:h-20 sm:w-20 overflow-hidden rounded-xl sm:rounded-2xl border-2 bg-gradient-to-b from-orange-900 to-slate-950 shadow-lg transition-transform ${
                      phase === 'revealed' && currentOutcome === 'tiger'
                        ? 'animate-arena-win scale-105 border-amber-300 ring-2 ring-amber-400/80 shadow-[0_0_20px_rgba(251,146,60,0.55)]'
                        : 'border-orange-400/75'
                    }`}
                  >
                    {!tigerImgError ? (
                      <img
                        src={tigerPortrait}
                        alt="Royal Tiger mascot portrait"
                        referrerPolicy="no-referrer"
                        onError={() => setTigerImgError(true)}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center">
                        <Flame className="h-6 w-6 sm:h-8 sm:w-8 text-orange-400" aria-hidden="true" />
                      </div>
                    )}
                  </div>

                  <span className="inline-flex items-center gap-0.5 text-[10px] sm:text-sm font-black uppercase tracking-wider text-orange-300">
                    <Flame className="h-3 w-3 sm:h-4 sm:w-4 text-orange-400" aria-hidden="true" />
                    Tiger
                  </span>
                </div>

                <PlayingCardView
                  side="tiger"
                  card={cards.tiger}
                  dealing={phase === 'dealing'}
                  isWinner={phase === 'revealed' && currentOutcome === 'tiger'}
                  dealRoundKey={dealRoundKey}
                />
              </div>
            </div>

            {/* 3 Betting Zones — side-by-side on both mobile and desktop */}
            <div className="grid grid-cols-3 gap-1.5 sm:gap-2.5">
              {[
                {
                  id: 'dragon' as const,
                  title: 'DRAGON',
                  subtitle: 'High Card',
                  payout: '2x',
                  gradient: 'from-sky-700 to-blue-950',
                  activeRing: 'ring-sky-300 border-sky-300',
                  portraitSrc: !dragonImgError ? dragonPortrait : null,
                  portraitAlt: 'Dragon crest',
                },
                {
                  id: 'tie' as const,
                  title: 'TIE',
                  subtitle: 'Same Rank',
                  payout: '9x',
                  gradient: 'from-emerald-600 to-teal-900',
                  activeRing: 'ring-emerald-300 border-emerald-300',
                  portraitSrc: null,
                  portraitAlt: '',
                },
                {
                  id: 'tiger' as const,
                  title: 'TIGER',
                  subtitle: 'High Card',
                  payout: '2x',
                  gradient: 'from-orange-600 to-red-900',
                  activeRing: 'ring-orange-300 border-orange-300',
                  portraitSrc: !tigerImgError ? tigerPortrait : null,
                  portraitAlt: 'Tiger crest',
                },
              ].map((zone) => {
                const userBet = bets[zone.id];
                const isWinner = phase === 'revealed' && currentOutcome === zone.id;

                return (
                  <button
                    key={zone.id}
                    type="button"
                    onClick={() => handleZoneTap(zone.id)}
                    className={`group relative flex min-h-[96px] sm:min-h-[116px] flex-col justify-between overflow-hidden rounded-xl border-2 bg-gradient-to-b ${zone.gradient} p-2 sm:p-3 text-left transition-all active:scale-[0.98] ${
                      isWinner
                        ? `animate-arena-win ring-2 ${zone.activeRing} shadow-[0_0_24px_rgba(251,191,36,0.55)]`
                        : userBet > 0
                          ? 'border-amber-300/90'
                          : 'border-white/20 hover:border-amber-200/75'
                    }`}
                  >
                    {zone.portraitSrc && (
                      <img
                        src={zone.portraitSrc}
                        alt=""
                        aria-hidden="true"
                        referrerPolicy="no-referrer"
                        className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-25 mix-blend-luminosity transition-opacity group-hover:opacity-35"
                      />
                    )}
                    <div className="relative z-10 flex items-center justify-between gap-1">
                      <span className="truncate font-mono text-[9px] sm:text-[11px] font-bold text-white/90 tabular-nums">
                        {(poolTotals[zone.id] + userBet).toLocaleString()}
                      </span>
                      <span className="rounded bg-black/45 px-1 sm:px-1.5 py-0.5 font-mono text-[10px] sm:text-[11px] font-extrabold text-amber-200 shrink-0">
                        {zone.payout}
                      </span>
                    </div>

                    <div className="relative z-10 my-0.5 sm:my-1 flex items-center justify-center gap-1 sm:gap-2 text-center">
                      {zone.portraitSrc && (
                        <img
                          src={zone.portraitSrc}
                          alt={zone.portraitAlt}
                          referrerPolicy="no-referrer"
                          className="hidden sm:block h-9 w-9 rounded-full border border-amber-300/80 object-cover shadow-md shrink-0"
                        />
                      )}
                      <div>
                        <div className="font-display text-sm sm:text-2xl font-black tracking-wide text-white drop-shadow leading-tight">
                          {zone.title}
                        </div>
                        <div className="text-[9px] sm:text-[11px] font-semibold text-white/85">
                          {zone.subtitle}
                        </div>
                      </div>
                    </div>

                    <div className="relative z-10 flex items-center justify-between gap-1">
                      <span className="text-[9px] sm:text-[10px] font-semibold text-white/80">
                        Tap
                      </span>
                      {userBet > 0 && (
                        <span className="truncate rounded bg-amber-400 px-1.5 sm:px-2 py-0.5 font-mono text-[10px] sm:text-[11px] font-extrabold text-slate-950 shadow-xs tabular-nums">
                          +{userBet >= 1000 ? formatCurrency(userBet) : userBet}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="hidden xl:flex flex-col gap-3">
            {DEMO_PLAYERS_RIGHT.map((p) => (
              <div
                key={p.name}
                className="flex flex-col items-center rounded-xl border border-amber-400/20 bg-black/35 p-2 text-center"
              >
                {p.badge && (
                  <span className="mb-1 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                    {p.badge}
                  </span>
                )}
                <div className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-amber-400/70 bg-gradient-to-b from-slate-700 to-slate-900 text-xs font-bold text-white">
                  {p.initials}
                </div>
                <span className="mt-1 truncate max-w-[100px] text-[11px] font-medium text-slate-200">
                  {p.name}
                </span>
                <span className="font-mono text-[11px] font-bold text-amber-300 tabular-nums">
                  {p.balance.toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Status Banner */}
        {statusBanner && phase !== 'dealing' && (
          <div
            role="status"
            className={`mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg px-3.5 py-2 text-xs font-bold ${
              statusBanner.payout > 0
                ? 'border border-emerald-400/40 bg-emerald-500/20 text-emerald-200'
                : 'border border-white/15 bg-white/10 text-slate-200'
            }`}
          >
            <div className="flex flex-wrap items-center gap-2">
              <span>
                Staked {formatCurrency(statusBanner.staked)} DC (30% Cut · Net{' '}
                {formatCurrency(statusBanner.netStake)})
              </span>
              {statusBanner.streakCutRate > 0 && (
                <span className="rounded bg-amber-400/20 px-2 py-0.5 text-[11px] text-amber-200">
                  Win Streak x{statusBanner.winStreak} · {Math.round(statusBanner.streakCutRate * 100)}% Cut
                </span>
              )}
            </div>
            <span className="font-mono tabular-nums">
              {statusBanner.payout > 0
                ? `Won +${formatCurrency(statusBanner.payout)} DC (Net +${formatCurrency(statusBanner.net)})`
                : `Dragon ${statusBanner.dragonLabel} vs Tiger ${statusBanner.tigerLabel} · ${formatCurrency(statusBanner.net)} DC`}
            </span>
          </div>
        )}

        {errorMsg && (
          <p role="alert" className="mt-2 text-xs font-semibold text-amber-300">
            {errorMsg}
          </p>
        )}

        {/* Bottom Casino Chip Bar */}
        <div className="mt-2.5 sm:mt-3 flex flex-col gap-2.5 border-t border-white/10 pt-2.5 sm:pt-3 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 min-w-0">
              <div className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-full border-2 border-amber-400 bg-gradient-to-b from-amber-500 to-amber-700 text-[11px] sm:text-xs font-extrabold text-white">
                DT
              </div>
              <div className="min-w-0">
                <div className="truncate text-[11px] sm:text-xs font-bold text-slate-200">
                  {playerLabel || 'OG_PLAYER'} · {hasBetCap ? 'Max 25K' : 'No Limit'}
                </div>
                <div className="font-mono text-xs font-extrabold text-amber-300 tabular-nums">
                  {formatCurrency(demoBalance)} DC
                </div>
              </div>
            </div>
          </div>

          <div
            className={`${
              isAdmin ? 'flex flex-wrap items-center justify-center' : 'grid grid-cols-6'
            } gap-1.5 sm:flex sm:flex-wrap sm:items-center sm:justify-center sm:gap-2`}
          >
            {casinoChips.map((chip) => {
              const active = selectedChip === chip.value;
              return (
                <button
                  key={chip.value}
                  type="button"
                  onClick={() => {
                    playClickSound(soundEnabled);
                    setSelectedChip(chip.value);
                  }}
                  className={`mx-auto flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-full border-[3px] border-dashed font-mono ${
                    chip.label.length >= 5 ? 'text-[9px] sm:text-[10px]' : 'text-[10px] sm:text-xs'
                  } font-extrabold text-white shadow-md transition-transform ${
                    chip.bg
                  } ${chip.ring} ${
                    active
                      ? 'scale-110 ring-2 ring-white ring-offset-2 ring-offset-[#21060B]'
                      : 'opacity-85 hover:scale-105 hover:opacity-100'
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-2 gap-2 md:flex md:items-center md:justify-end">
            <button
              type="button"
              onClick={handleClear}
              disabled={phase === 'dealing' || totalBet === 0}
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-bold text-white hover:bg-white/20 disabled:opacity-40"
            >
              <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Clear</span>
            </button>

            <button
              type="button"
              onClick={handleRepeat}
              disabled={phase === 'dealing' || !lastBets}
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-amber-300/40 bg-amber-400/20 px-3.5 py-2 text-xs font-bold text-amber-100 hover:bg-amber-400/30 disabled:opacity-40"
            >
              <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Repeat</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
