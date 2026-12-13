import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Dices, HelpCircle, RotateCcw, Trash2, Users, X } from 'lucide-react';
import {
  playClickSound,
  playDiceRollSound,
  playSettleSound,
  playTickSound,
  playWinSound,
} from '../utils/soundFx';
import { MAX_BET_LIMIT, formatCurrency } from '../utils/tradingEngine';

export type SevenUpZoneId = 'down' | 'seven' | 'up';

export interface SevenUpRollResult {
  ok: boolean;
  error?: string;
  diceA?: number;
  diceB?: number;
  sum?: number;
  outcome?: SevenUpZoneId;
  staked?: number;
  netStake?: number;
  payout?: number;
  net?: number;
  winStreak?: number;
  streakCutRate?: number;
}

interface SevenUpDownGameProps {
  demoBalance: number;
  soundEnabled: boolean;
  onRollRound: (bets: Record<SevenUpZoneId, number>) => Promise<SevenUpRollResult>;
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

const EMPTY_BETS: Record<SevenUpZoneId, number> = {
  down: 0,
  seven: 0,
  up: 0,
};

const DEMO_PLAYERS_LEFT = [
  { name: 'Vikram K.', initials: 'VK', balance: 18450, badge: 'VIP' },
  { name: 'Aakash R.', initials: 'AR', balance: 9120, badge: '' },
  { name: 'Manoj S.', initials: 'MS', balance: 6430, badge: '' },
];

const DEMO_PLAYERS_RIGHT = [
  { name: 'Neha M.', initials: 'NM', balance: 24910, badge: 'Top' },
  { name: 'Deepak T.', initials: 'DT', balance: 5380, badge: '' },
  { name: 'Karan P.', initials: 'KP', balance: 12700, badge: '' },
];

const PIP_POSITIONS: Record<number, Array<[number, number]>> = {
  1: [[50, 50]],
  2: [
    [28, 28],
    [72, 72],
  ],
  3: [
    [28, 28],
    [50, 50],
    [72, 72],
  ],
  4: [
    [28, 28],
    [72, 28],
    [28, 72],
    [72, 72],
  ],
  5: [
    [28, 28],
    [72, 28],
    [50, 50],
    [28, 72],
    [72, 72],
  ],
  6: [
    [28, 24],
    [72, 24],
    [28, 50],
    [72, 50],
    [28, 76],
    [72, 76],
  ],
};

const DiceCube: React.FC<{
  value: number;
  rolling: boolean;
  index: number;
  rollRoundKey: number;
}> = ({ value, rolling, index, rollRoundKey }) => {
  const pips = PIP_POSITIONS[value] || PIP_POSITIONS[1];
  const isRed = value === 1 || value === 4;
  const restTilt = index === 0 ? '-rotate-3' : 'rotate-3';

  return (
    <div className="relative flex flex-col items-center">
      <div
        key={rolling ? `roll-${index}` : `land-${rollRoundKey}-${index}`}
        style={{
          animationDelay: rolling ? `${index * 95}ms` : `${index * 90}ms`,
        }}
        className={`relative z-10 flex h-14 w-14 sm:h-20 sm:w-20 items-center justify-center rounded-2xl border-2 border-slate-200 bg-gradient-to-br from-white via-slate-50 to-slate-200 shadow-[0_12px_24px_rgba(0,0,0,0.45)] transition-transform ${
          rolling ? 'animate-jm-dice-tumble' : `animate-7ud-pop ${restTilt}`
        }`}
      >
        <svg viewBox="0 0 100 100" className="h-full w-full p-1.5" aria-hidden="true">
          {pips.map(([cx, cy], idx) => (
            <circle
              key={idx}
              cx={cx}
              cy={cy}
              r={value === 1 ? 14 : 9.5}
              fill={isRed ? '#DC2626' : '#0F172A'}
            />
          ))}
        </svg>
      </div>
      <span
        aria-hidden="true"
        className={`mt-1 h-2 w-11 sm:w-14 rounded-full bg-black/55 blur-[2px] transition-opacity ${
          rolling ? 'opacity-45 scale-90' : 'animate-jm-dice-shadow opacity-70'
        }`}
      />
    </div>
  );
};

function generateInitialHistory(): Array<{ sum: number; outcome: SevenUpZoneId }> {
  const seedSums = [5, 9, 7, 4, 11, 6, 8, 3, 10, 7, 5, 12, 4, 9];
  return seedSums.map((sum) => ({
    sum,
    outcome: sum <= 6 ? 'down' : sum === 7 ? 'seven' : 'up',
  }));
}

function generatePoolTotals(): Record<SevenUpZoneId, number> {
  return {
    down: 18500 + Math.floor(Math.random() * 24000),
    seven: 6400 + Math.floor(Math.random() * 9500),
    up: 19200 + Math.floor(Math.random() * 24000),
  };
}

export const SevenUpDownGame: React.FC<SevenUpDownGameProps> = ({
  demoBalance,
  soundEnabled,
  onRollRound,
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
  const [bets, setBets] = useState<Record<SevenUpZoneId, number>>(EMPTY_BETS);
  const [lastBets, setLastBets] = useState<Record<SevenUpZoneId, number> | null>(null);
  const [poolTotals, setPoolTotals] = useState<Record<SevenUpZoneId, number>>(generatePoolTotals);
  const [history, setHistory] = useState<Array<{ sum: number; outcome: SevenUpZoneId }>>(
    generateInitialHistory
  );
  const [dicePair, setDicePair] = useState<[number, number]>([4, 3]);
  const [rollingFaces, setRollingFaces] = useState<[number, number]>([2, 5]);
  const [rollRoundKey, setRollRoundKey] = useState<number>(0);
  const [phase, setPhase] = useState<'betting' | 'rolling' | 'revealed'>('betting');
  const [roundSeconds, setRoundSeconds] = useState<number>(15);
  const [showRules, setShowRules] = useState<boolean>(false);
  const [statusBanner, setStatusBanner] = useState<{
    sum: number;
    outcome: SevenUpZoneId;
    staked: number;
    netStake: number;
    payout: number;
    net: number;
    winStreak: number;
    streakCutRate: number;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const betsRef = useRef(bets);
  betsRef.current = bets;
  const demoBalanceRef = useRef(demoBalance);
  demoBalanceRef.current = demoBalance;
  const soundRef = useRef(soundEnabled);
  soundRef.current = soundEnabled;
  const isRollingRef = useRef(false);
  const roundEndMsRef = useRef<number>(Date.now() + 15 * 1000);
  const lastTickSecRef = useRef<number>(-1);

  useEffect(() => {
    if (resetKey > 0) {
      isRollingRef.current = false;
      setBets(EMPTY_BETS);
      setStatusBanner(null);
      setErrorMsg(null);
      setPhase('betting');
      roundEndMsRef.current = Date.now() + 15 * 1000;
      setRoundSeconds(15);
    }
  }, [resetKey]);

  const totalBet = useMemo(
    () => bets.down + bets.seven + bets.up,
    [bets]
  );

  const executeRoll = useCallback(async () => {
    if (isRollingRef.current) return;
    const currentBets = betsRef.current;
    const betSum = currentBets.down + currentBets.seven + currentBets.up;

    if (betSum > demoBalanceRef.current) {
      setErrorMsg('Insufficient demo balance. Clear bets or wait for 24h Claim 10K.');
      roundEndMsRef.current = Date.now() + 15 * 1000;
      setRoundSeconds(15);
      return;
    }

    isRollingRef.current = true;
    setErrorMsg(null);
    setPhase('rolling');
    if (betSum > 0) {
      setLastBets({ ...currentBets });
    }
    playDiceRollSound(soundRef.current);

    const animDelay = new Promise<void>((resolve) => {
      window.setTimeout(resolve, 1100);
    });

    let serverRoll: SevenUpRollResult | null = null;
    if (betSum > 0) {
      try {
        const [rollRes] = await Promise.all([onRollRound(currentBets), animDelay]);
        serverRoll = rollRes;
      } catch (err) {
        serverRoll = {
          ok: false,
          error: err instanceof Error ? err.message : 'Unable to roll dice on server.',
        };
      }
    } else {
      await animDelay;
    }

    if (betSum > 0 && (!serverRoll || !serverRoll.ok || typeof serverRoll.sum !== 'number')) {
      isRollingRef.current = false;
      roundEndMsRef.current = Date.now() + 15 * 1000;
      lastTickSecRef.current = -1;
      setRoundSeconds(15);
      setPhase('betting');
      setErrorMsg(serverRoll?.error || 'Unable to validate roll.');
      return;
    }

    const diceA =
      serverRoll?.diceA ?? 1 + Math.floor(Math.random() * 6);
    const diceB =
      serverRoll?.diceB ?? 1 + Math.floor(Math.random() * 6);
    const sum = serverRoll?.sum ?? diceA + diceB;
    const outcome: SevenUpZoneId =
      serverRoll?.outcome ?? (sum <= 6 ? 'down' : sum === 7 ? 'seven' : 'up');

    setDicePair([diceA, diceB]);
    setRollRoundKey((k) => k + 1);
    setHistory((prev) => [{ sum, outcome }, ...prev].slice(0, 16));
    setPoolTotals(generatePoolTotals());

    if (betSum > 0 && serverRoll) {
      const payout = serverRoll.payout ?? 0;
      if (payout > 0) {
        playWinSound(soundRef.current);
      } else {
        playSettleSound(soundRef.current);
      }
      setStatusBanner({
        sum,
        outcome,
        staked: serverRoll.staked ?? betSum,
        netStake: serverRoll.netStake ?? betSum,
        payout,
        net: serverRoll.net ?? -betSum,
        winStreak: serverRoll.winStreak ?? 0,
        streakCutRate: serverRoll.streakCutRate ?? 0,
      });
    } else {
      playSettleSound(soundRef.current);
      setStatusBanner(null);
    }

    setBets(EMPTY_BETS);
    isRollingRef.current = false;
    roundEndMsRef.current = Date.now() + 15 * 1000;
    lastTickSecRef.current = -1;
    setRoundSeconds(15);
    setPhase('revealed');
  }, [onRollRound]);

  useEffect(() => {
    if (phase !== 'rolling') return;
    const spinTimer = window.setInterval(() => {
      setRollingFaces([
        1 + Math.floor(Math.random() * 6),
        1 + Math.floor(Math.random() * 6),
      ]);
    }, 110);
    return () => window.clearInterval(spinTimer);
  }, [phase]);

  useEffect(() => {
    roundEndMsRef.current = Date.now() + 15 * 1000;
    const timer = window.setInterval(() => {
      if (isRollingRef.current) return;
      const left = Math.max(0, Math.ceil((roundEndMsRef.current - Date.now()) / 1000));
      setRoundSeconds(left);

      if (left > 0 && left <= 3 && lastTickSecRef.current !== left) {
        lastTickSecRef.current = left;
        playTickSound(soundRef.current);
      }

      if (left <= 0) {
        void executeRoll();
      }
    }, 200);

    return () => window.clearInterval(timer);
  }, [executeRoll]);

  const handleZoneTap = (zone: SevenUpZoneId) => {
    if (phase === 'rolling') return;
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
    if (phase === 'rolling') return;
    playClickSound(soundEnabled);
    setBets(EMPTY_BETS);
    setErrorMsg(null);
  };

  const handleRepeat = () => {
    if (phase === 'rolling' || !lastBets) return;
    const needed = lastBets.down + lastBets.seven + lastBets.up;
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

  const currentSum = dicePair[0] + dicePair[1];
  const currentOutcome: SevenUpZoneId =
    currentSum <= 6 ? 'down' : currentSum === 7 ? 'seven' : 'up';

  return (
    <section className="space-y-3">
      <div className="rounded-2xl border border-indigo-400/35 bg-gradient-to-b from-[#1E1342] via-[#150D30] to-[#0D0720] p-2.5 text-white shadow-xl sm:p-4">
        {/* Top Header */}
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => {
                playClickSound(soundEnabled);
                setShowRules((prev) => !prev);
              }}
              aria-expanded={showRules}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-indigo-300/50 bg-indigo-700 text-white hover:bg-indigo-600 transition-colors"
              title="7 Up 7 Down Rules"
            >
              <HelpCircle className="h-4 w-4" aria-hidden="true" />
            </button>
            <span className="truncate font-display text-sm font-bold tracking-wide text-amber-200 sm:text-base">
              7 Up 7Down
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
              <Dices className="h-3.5 w-3.5 text-amber-300 shrink-0" aria-hidden="true" />
              <span>
                {phase === 'rolling'
                  ? 'Rolling...'
                  : totalBet > 0
                    ? `${formatCurrency(totalBet)} DC`
                    : 'Place Bet'}
              </span>
            </div>

            <div
              className={`rounded-full border px-2.5 py-1 font-mono text-[11px] sm:text-xs font-extrabold tabular-nums whitespace-nowrap ${
                phase === 'rolling'
                  ? 'border-amber-400 bg-amber-500/25 text-amber-200'
                  : roundSeconds <= 3
                    ? 'border-rose-400 bg-rose-500/25 text-rose-200'
                    : 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
              }`}
            >
              {phase === 'rolling'
                ? 'Roll'
                : `00:${String(roundSeconds).padStart(2, '0')}`}
            </div>
          </div>
        </div>

        {/* Collapsible Rules Drawer */}
        {showRules && (
          <div className="mb-3 rounded-xl border border-amber-300/40 bg-white p-3.5 text-slate-900 shadow-md">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <h3 className="font-display text-sm font-bold text-indigo-800">
                7 Up 7Down Rules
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
                  aria-label="Close 7 Up 7 Down Rules"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
            <div className="mt-2.5 grid grid-cols-1 gap-2 text-xs sm:grid-cols-3">
              <div className="rounded-lg bg-blue-50 px-3 py-2">
                <span className="font-bold text-blue-700">2–6 (7 Down) = 2x</span>
                <p className="mt-0.5 text-slate-600">
                  Dono dice ka total 2 se 6 aane par 2x payout milta hai.
                </p>
              </div>
              <div className="rounded-lg bg-amber-50 px-3 py-2">
                <span className="font-bold text-amber-700">Lucky 7 = 5x</span>
                <p className="mt-0.5 text-slate-600">
                  Exact 7 sum aane par Lucky 7 zone par 5x jackpot payout milta hai.
                </p>
              </div>
              <div className="rounded-lg bg-emerald-50 px-3 py-2">
                <span className="font-bold text-emerald-700">8–12 (7 Up) = 2x</span>
                <p className="mt-0.5 text-slate-600">
                  Dono dice ka total 8 se 12 aane par 2x payout milta hai (30% bet cut ke baad).
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Recent Sum History Strip */}
        <div className="mb-2.5 flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/30 px-2.5 py-1.5 sm:px-3 sm:py-2">
          <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-amber-200/90 shrink-0">
            History
          </span>
          <div className="flex items-center gap-1.5 overflow-x-auto py-0.5">
            {history.map((item, idx) => (
              <span
                key={idx}
                className={`inline-flex h-6 min-w-[24px] shrink-0 items-center justify-center rounded-md px-1.5 font-mono text-[11px] font-extrabold tabular-nums ${
                  item.outcome === 'seven'
                    ? 'bg-amber-400 text-slate-950 ring-1 ring-amber-200'
                    : item.outcome === 'up'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-blue-600 text-white'
                } ${idx === 0 ? 'ring-2 ring-white/80' : 'opacity-85'}`}
                title={
                  item.outcome === 'seven'
                    ? 'Lucky 7'
                    : item.outcome === 'up'
                      ? '7 Up (8–12)'
                      : '7 Down (2–6)'
                }
              >
                {item.sum}
              </span>
            ))}
          </div>
        </div>

        {/* Main Table Grid with XL Side Player Seats */}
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

          {/* Center Casino Arena + 3 Betting Zones */}
          <div className="space-y-2.5 sm:space-y-3 rounded-2xl border-2 sm:border-4 border-amber-400/80 bg-gradient-to-b from-[#2A1B59] via-[#1C1140] to-[#130B2E] p-2 sm:p-4 shadow-inner">
            {/* Dice Shaker Display */}
            <div className="relative flex flex-col items-center justify-center gap-2 sm:gap-3 overflow-hidden rounded-xl border border-white/15 bg-black/35 py-3 sm:py-4 px-2.5 sm:px-3">
              <div className="flex items-center justify-center gap-3 sm:gap-6">
                <DiceCube
                  value={phase === 'rolling' ? rollingFaces[0] : dicePair[0]}
                  rolling={phase === 'rolling'}
                  index={0}
                  rollRoundKey={rollRoundKey}
                />
                <div
                  className={`flex h-9 w-9 sm:h-11 sm:w-11 items-center justify-center rounded-full border border-amber-300/60 bg-amber-500/20 text-amber-200 shadow-inner ${
                    phase === 'rolling' ? 'animate-7ud-shake' : ''
                  }`}
                >
                  <Dices className="h-4 w-4 sm:h-5 sm:w-5 text-amber-300" aria-hidden="true" />
                </div>
                <DiceCube
                  value={phase === 'rolling' ? rollingFaces[1] : dicePair[1]}
                  rolling={phase === 'rolling'}
                  index={1}
                  rollRoundKey={rollRoundKey}
                />
              </div>

              <div className="flex items-center gap-2 text-[11px] sm:text-xs font-bold">
                {phase === 'rolling' ? (
                  <span className="rounded-full bg-amber-500/25 px-3 py-0.5 sm:py-1 text-amber-200 border border-amber-400/40">
                    Shaking &amp; Rolling Dice...
                  </span>
                ) : (
                  <span
                    key={`sum-${rollRoundKey}`}
                    className={`animate-7ud-pop rounded-full border px-3 py-0.5 sm:px-3.5 sm:py-1 font-mono text-[11px] sm:text-xs font-extrabold tabular-nums ${
                      currentOutcome === 'seven'
                        ? 'border-amber-300 bg-amber-400/25 text-amber-200'
                        : currentOutcome === 'up'
                          ? 'border-emerald-300 bg-emerald-500/25 text-emerald-200'
                          : 'border-blue-300 bg-blue-500/25 text-blue-200'
                    }`}
                  >
                    Sum: {currentSum} ·{' '}
                    {currentOutcome === 'seven'
                      ? 'LUCKY 7 (5x)'
                      : currentOutcome === 'up'
                        ? '7 UP (8–12)'
                        : '7 DOWN (2–6)'}
                  </span>
                )}
              </div>
            </div>

            {/* 3 Betting Zones — side-by-side on both mobile and desktop */}
            <div className="grid grid-cols-3 gap-1.5 sm:gap-2.5">
              {[
                {
                  id: 'down' as const,
                  title: '2–6',
                  subtitle: '7 DOWN',
                  payout: '2x',
                  gradient: 'from-blue-700 to-indigo-900',
                  activeRing: 'ring-blue-300 border-blue-300',
                },
                {
                  id: 'seven' as const,
                  title: '7',
                  subtitle: 'LUCKY 7',
                  payout: '5x',
                  gradient: 'from-amber-500 via-orange-600 to-amber-800',
                  activeRing: 'ring-amber-200 border-amber-200',
                },
                {
                  id: 'up' as const,
                  title: '8–12',
                  subtitle: '7 UP',
                  payout: '2x',
                  gradient: 'from-emerald-600 to-teal-900',
                  activeRing: 'ring-emerald-300 border-emerald-300',
                },
              ].map((zone) => {
                const userBet = bets[zone.id];
                const isWinner = phase === 'revealed' && currentOutcome === zone.id;

                return (
                  <button
                    key={zone.id}
                    type="button"
                    onClick={() => handleZoneTap(zone.id)}
                    className={`group relative flex min-h-[96px] sm:min-h-[118px] flex-col justify-between rounded-xl border-2 bg-gradient-to-b ${zone.gradient} p-2 sm:p-3 text-left transition-all active:scale-[0.98] ${
                      isWinner
                        ? `animate-arena-win ring-2 ${zone.activeRing} shadow-[0_0_24px_rgba(251,191,36,0.55)]`
                        : userBet > 0
                          ? 'border-amber-300/90'
                          : 'border-white/20 hover:border-amber-200/75'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="truncate font-mono text-[9px] sm:text-[11px] font-bold text-white/85 tabular-nums">
                        {(poolTotals[zone.id] + userBet).toLocaleString()}
                      </span>
                      <span className="rounded bg-black/35 px-1 sm:px-1.5 py-0.5 font-mono text-[10px] sm:text-[11px] font-extrabold text-amber-200 shrink-0">
                        {zone.payout}
                      </span>
                    </div>

                    <div className="my-0.5 sm:my-1.5 text-center">
                      <div className="font-display text-lg sm:text-3xl font-black tracking-tight text-white drop-shadow leading-tight">
                        {zone.title}
                      </div>
                      <div className="text-[9px] sm:text-[11px] font-extrabold uppercase tracking-wider text-amber-100/90">
                        {zone.subtitle}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[9px] sm:text-[10px] font-semibold text-white/75">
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

        {/* Result Banner */}
        {statusBanner && phase !== 'rolling' && (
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
                : `Sum ${statusBanner.sum} · ${formatCurrency(statusBanner.net)} DC`}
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
                7U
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
                      ? 'scale-110 ring-2 ring-white ring-offset-2 ring-offset-[#150D30]'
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
              disabled={phase === 'rolling' || totalBet === 0}
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-bold text-white hover:bg-white/20 disabled:opacity-40"
            >
              <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Clear</span>
            </button>

            <button
              type="button"
              onClick={handleRepeat}
              disabled={phase === 'rolling' || !lastBets}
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
