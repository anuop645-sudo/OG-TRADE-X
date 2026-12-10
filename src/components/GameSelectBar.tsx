import React, { useState } from 'react';
import {
  Dices,
  KeyRound,
  LogOut,
  Music,
  Palette,
  Route,
  ShieldCheck,
  Sparkles,
  Swords,
  User,
  Volume2,
  VolumeX,
  Wallet,
} from 'lucide-react';
import colourTradeIcon from '../assets/images/icon_colour_trade_1796905688626.jpg';
import jhandiMundaIcon from '../assets/images/icon_jhandi_munda_1796905689914.jpg';
import chickenRoadIcon from '../assets/images/icon_chicken_road_1796905689110.jpg';
import sevenUpDownIcon from '../assets/images/icon_seven_up_down_1796905688157.jpg';
import dragonTigerIcon from '../assets/images/icon_dragon_tiger_1796905689495.jpg';
import type { GameId } from '../types/trading';
import { formatCurrency } from '../utils/tradingEngine';

interface GameTileConfig {
  id: GameId;
  label: string;
  imageSrc: string;
  ribbon?: 'HOT' | 'JACKPOT' | 'NEW';
  fallbackBg: string;
  FallbackIcon: React.FC<{ className?: string }>;
}

const GAME_TILES: GameTileConfig[] = [
  {
    id: 'colour',
    label: 'Colour Trade',
    imageSrc: colourTradeIcon,
    ribbon: 'HOT',
    fallbackBg: 'from-emerald-600 via-teal-700 to-slate-900',
    FallbackIcon: Palette,
  },
  {
    id: 'jhandi',
    label: 'Jhandi Munda',
    imageSrc: jhandiMundaIcon,
    ribbon: 'JACKPOT',
    fallbackBg: 'from-amber-600 via-emerald-700 to-emerald-950',
    FallbackIcon: Dices,
  },
  {
    id: 'chicken',
    label: 'Chicken Road',
    imageSrc: chickenRoadIcon,
    fallbackBg: 'from-sky-600 via-indigo-700 to-slate-900',
    FallbackIcon: Route,
  },
  {
    id: '7updown',
    label: '7 Up 7Down',
    imageSrc: sevenUpDownIcon,
    ribbon: 'NEW',
    fallbackBg: 'from-violet-600 via-indigo-700 to-slate-950',
    FallbackIcon: Sparkles,
  },
  {
    id: 'dragontiger',
    label: 'Dragon vs Tiger',
    imageSrc: dragonTigerIcon,
    ribbon: 'NEW',
    fallbackBg: 'from-rose-600 via-amber-700 to-slate-950',
    FallbackIcon: Swords,
  },
];

interface GameSelectBarProps {
  activeGame: GameId;
  adminViewOpen: boolean;
  onSelectGame: (game: GameId) => void;
  playerLabel: string;
  isFirebaseSession: boolean;
  firebasePublicUid: string;
  isMobileAccount: boolean;
  profileLoaded: boolean;
  demoBalance: number;
  soundEnabled: boolean;
  onToggleSound: () => void;
  musicEnabled: boolean;
  onToggleMusic: () => void;
  onOpenProfile: () => void;
  canAccessAdmin: boolean;
  onToggleAdmin: () => void;
  canChangePassword: boolean;
  onOpenChangePassword: () => void;
  onLogout: () => void;
}

export const GameSelectBar: React.FC<GameSelectBarProps> = ({
  activeGame,
  adminViewOpen,
  onSelectGame,
  playerLabel,
  isFirebaseSession,
  firebasePublicUid,
  isMobileAccount,
  profileLoaded,
  demoBalance,
  soundEnabled,
  onToggleSound,
  musicEnabled,
  onToggleMusic,
  onOpenProfile,
  canAccessAdmin,
  onToggleAdmin,
  canChangePassword,
  onOpenChangePassword,
  onLogout,
}) => {
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  return (
    <section
      aria-label="Game Lobby & Wallet Controls"
      className="relative overflow-hidden rounded-2xl border border-amber-500/40 bg-gradient-to-b from-[#54131B] via-[#3C0B12] to-[#26060A] p-3 text-white shadow-xl sm:p-4"
    >
      {/* Subtle casino felt vignette highlights */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-20 left-1/4 h-44 w-72 rounded-full bg-amber-400/10 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-16 right-1/4 h-40 w-72 rounded-full bg-rose-500/15 blur-3xl"
      />

      {/* Top Lobby Header Strip: Avatar/UID + Wallet Balance + Utility Controls */}
      <div className="relative flex flex-wrap items-center justify-between gap-2 border-b border-amber-300/20 pb-3">
        {/* Player Profile Card (Screenshot-inspired avatar + ID) */}
        <button
          type="button"
          onClick={onOpenProfile}
          title={
            firebasePublicUid
              ? `${playerLabel} · ID:${firebasePublicUid} (Click for Profile)`
              : `${playerLabel} (Click for Profile)`
          }
          className="group flex items-center gap-2.5 rounded-xl border border-amber-300/35 bg-black/30 px-2.5 py-1.5 text-left transition-colors hover:border-amber-300/70 hover:bg-black/45 min-w-0 max-w-[260px]"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-amber-300/70 bg-gradient-to-b from-amber-400 to-amber-700 text-slate-950 shadow-xs">
            <User className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="min-w-0 leading-tight">
            <span
              className={`block truncate text-xs font-extrabold text-amber-100 group-hover:text-white ${
                isMobileAccount ? 'font-mono tabular-nums' : ''
              }`}
            >
              {playerLabel}
            </span>
            <span className="block font-mono text-[10px] font-bold text-amber-300/90 tabular-nums">
              {isFirebaseSession && firebasePublicUid ? `ID:${firebasePublicUid}` : 'OG Player'}
            </span>
          </span>
        </button>

        {/* Wallet Coin Pill + Controls */}
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <div
            className="inline-flex items-center gap-2 rounded-full border border-amber-300/65 bg-gradient-to-r from-[#2D080D] via-[#4A1219] to-[#2D080D] px-3 py-1.5 shadow-inner"
            title={`${demoBalance.toLocaleString('en-US', { maximumFractionDigits: 2 })} DC`}
          >
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-gradient-to-b from-amber-300 to-amber-500 text-slate-950 shadow-xs">
              <Wallet className="h-3 w-3" aria-hidden="true" />
            </span>
            <span className="font-mono text-xs sm:text-sm font-extrabold text-amber-200 tabular-nums">
              {isFirebaseSession && !profileLoaded ? '...' : formatCurrency(demoBalance)}
            </span>
            <span className="rounded bg-amber-400/20 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-300">
              DC
            </span>
          </div>

          {canAccessAdmin && (
            <button
              type="button"
              onClick={onToggleAdmin}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                adminViewOpen
                  ? 'bg-amber-400 text-slate-950 shadow-xs'
                  : 'border border-amber-300/45 bg-black/30 text-amber-100 hover:bg-black/50'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{adminViewOpen ? 'Admin Panel' : 'Open Admin'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleMusic}
            aria-pressed={soundEnabled && musicEnabled}
            aria-label={
              soundEnabled && musicEnabled
                ? 'Turn off background music'
                : 'Turn on background music'
            }
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
              soundEnabled && musicEnabled
                ? 'border-amber-400/55 bg-amber-400/20 text-amber-200 hover:bg-amber-400/30'
                : 'border-amber-300/25 bg-black/30 text-amber-100/70 hover:bg-black/50'
            }`}
          >
            <Music
              className={`h-3.5 w-3.5 ${
                soundEnabled && musicEnabled ? 'text-amber-300' : 'text-slate-400'
              }`}
              aria-hidden="true"
            />
            <span className="hidden sm:inline">
              {soundEnabled && musicEnabled ? 'Music On' : 'Music Off'}
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleSound}
            aria-label={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300/35 bg-black/30 px-2.5 py-1.5 text-xs font-bold text-amber-100 hover:bg-black/50 whitespace-nowrap shrink-0"
          >
            {soundEnabled ? (
              <Volume2 className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
            ) : (
              <VolumeX className="h-3.5 w-3.5 text-rose-300" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">{soundEnabled ? 'Sound On' : 'Muted'}</span>
          </button>

          {canChangePassword && (
            <button
              type="button"
              onClick={onOpenChangePassword}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300/35 bg-black/30 px-2.5 py-1.5 text-xs font-semibold text-amber-100 hover:bg-black/50 whitespace-nowrap shrink-0"
            >
              <KeyRound className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
              <span className="hidden sm:inline">Password</span>
            </button>
          )}

          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300/35 bg-rose-950/50 px-2.5 py-1.5 text-xs font-semibold text-rose-100 hover:bg-rose-900/70 whitespace-nowrap shrink-0"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Logout</span>
          </button>
        </div>
      </div>

      {/* Screenshot-Style Square Glossy Game Icon Selector */}
      <div
        role="tablist"
        aria-label="Game Modes"
        className="relative mt-3 flex gap-3 overflow-x-auto pb-1 sm:grid sm:grid-cols-5 sm:gap-4 sm:overflow-visible sm:pb-0"
      >
        {GAME_TILES.map((game) => {
          const isActive = !adminViewOpen && activeGame === game.id;
          const imgFailed = Boolean(failedImages[game.id]);
          const FallbackIcon = game.FallbackIcon;

          return (
            <button
              key={game.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onSelectGame(game.id)}
              className="group flex min-w-[82px] flex-1 flex-col items-center gap-1.5 text-center transition-transform duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 rounded-xl p-1"
            >
              <span
                className={`relative aspect-square w-full max-w-[80px] sm:max-w-[92px] overflow-hidden rounded-2xl border-2 transition-all duration-150 ${
                  isActive
                    ? 'scale-[1.04] border-amber-300 ring-2 ring-amber-400/80 shadow-[0_8px_22px_rgba(251,191,36,0.4)]'
                    : 'border-amber-200/45 opacity-90 shadow-md group-hover:-translate-y-0.5 group-hover:border-amber-300/85 group-hover:opacity-100'
                }`}
              >
                {!imgFailed ? (
                  <img
                    src={game.imageSrc}
                    alt={game.label}
                    referrerPolicy="no-referrer"
                    onError={() =>
                      setFailedImages((prev) => ({
                        ...prev,
                        [game.id]: true,
                      }))
                    }
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span
                    className={`flex h-full w-full items-center justify-center bg-gradient-to-br ${game.fallbackBg}`}
                  >
                    <FallbackIcon className="h-9 w-9 text-amber-200" aria-hidden="true" />
                  </span>
                )}

                {/* Glossy top sheen */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 h-1/3 bg-gradient-to-b from-white/25 to-transparent"
                />

                {/* Corner Ribbon Badge matching screenshot style */}
                {game.ribbon && (
                  <span
                    className={`pointer-events-none absolute -left-5 top-1.5 w-16 -rotate-45 py-0.5 text-center text-[8px] font-black tracking-wider uppercase shadow-sm ${
                      game.ribbon === 'HOT'
                        ? 'bg-gradient-to-r from-red-600 to-orange-500 text-white'
                        : game.ribbon === 'JACKPOT'
                          ? 'bg-gradient-to-r from-amber-500 to-yellow-300 text-slate-950'
                          : 'bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950'
                    }`}
                  >
                    {game.ribbon}
                  </span>
                )}
              </span>

              <span
                className={`text-[11px] sm:text-xs font-bold tracking-tight whitespace-nowrap transition-colors ${
                  isActive
                    ? 'text-amber-300'
                    : 'text-amber-50/90 group-hover:text-white'
                }`}
              >
                {game.label}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
};
