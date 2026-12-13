import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import {
  ArrowLeft,
  Ban,
  CheckCircle2,
  Coins,
  Copy,
  Eye,
  EyeOff,
  History,
  KeyRound,
  MinusCircle,
  PlusCircle,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  Users,
  Wallet,
  Zap,
} from 'lucide-react';
import { auth, db } from '../firebase';
import type {
  AdminTransactionRecord,
  AdminUserSummary,
  WalletTransaction,
} from '../types/trading';
import { ApiError, apiRequest } from '../utils/apiClient';
import { MAX_WALLET_BALANCE, formatCurrency } from '../utils/tradingEngine';

interface AdminPanelProps {
  adminUid: string;
  adminPublicUid?: string;
  adminEmail: string;
  adminVerified?: boolean;
  onBackToGames: () => void;
  onToast?: (msg: string) => void;
}

const QUICK_AMOUNTS = [1_000, 10_000, 100_000, 1_000_000, 10_000_000, 5_000_000_000];
const QUICK_REASONS = [
  'Bonus Reward',
  'Event Prize Credit',
  'Balance Correction',
  'Admin Deduction',
];

function formatDateTime(ms?: number): string {
  if (!ms || !Number.isFinite(ms)) return '—';
  return new Date(ms).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

function extractMobileDigits(
  u: Pick<AdminUserSummary, 'email' | 'mobile' | 'phoneNumber'>
): string {
  if (u.mobile && /^\d{10}$/.test(u.mobile.trim())) {
    return u.mobile.trim();
  }
  if (u.phoneNumber) {
    const mPhone = /^\+91(\d{10})$/.exec(u.phoneNumber.trim());
    if (mPhone) return mPhone[1];
  }
  if (u.email) {
    const mAlias = /^m91(\d{10})@mobile\.ogtrade\.app$/i.exec(u.email.trim());
    if (mAlias) return mAlias[1];
  }
  return '';
}

function formatUserContact(
  u: Pick<AdminUserSummary, 'email' | 'mobile' | 'phoneNumber' | 'authMethod'>,
  withMethodLabel = false
): string {
  const digits = extractMobileDigits(u);
  if (digits) {
    return withMethodLabel ? `+91 ${digits} · Mobile (+91)` : `+91 ${digits}`;
  }
  if (u.phoneNumber) {
    return withMethodLabel ? `${u.phoneNumber} · Mobile (+91)` : u.phoneNumber;
  }
  return u.email || 'No email';
}

export const AdminPanel: React.FC<AdminPanelProps> = ({
  adminUid,
  adminPublicUid,
  adminEmail,
  adminVerified = false,
  onBackToGames,
  onToast,
}) => {
  const [users, setUsers] = useState<AdminUserSummary[]>([]);
  const [adminTransactions, setAdminTransactions] = useState<AdminTransactionRecord[]>([]);
  const [selectedUserTransactions, setSelectedUserTransactions] = useState<WalletTransaction[]>([]);
  const [loadingUsers, setLoadingUsers] = useState<boolean>(true);
  const [loadingTx, setLoadingTx] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [userTxError, setUserTxError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedUid, setSelectedUid] = useState<string>('');
  const selectedUidRef = useRef<string>('');
  selectedUidRef.current = selectedUid;

  const [operation, setOperation] = useState<'add' | 'deduct'>('add');
  const [amountInput, setAmountInput] = useState<string>('10000');
  const [reasonInput, setReasonInput] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [adjustError, setAdjustError] = useState<string | null>(null);
  const [adjustSuccess, setAdjustSuccess] = useState<string | null>(null);
  const [historyView, setHistoryView] = useState<'admin' | 'user'>('admin');
  const [showTransactionHistory, setShowTransactionHistory] = useState<boolean>(true);
  const [copiedUid, setCopiedUid] = useState<string | null>(null);

  const [newPasswordInput, setNewPasswordInput] = useState<string>('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState<string>('');
  const [showNewPassword, setShowNewPassword] = useState<boolean>(false);
  const [passwordSubmitting, setPasswordSubmitting] = useState<boolean>(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);

  const [suspendReasonInput, setSuspendReasonInput] = useState<string>('');
  const [statusSubmitting, setStatusSubmitting] = useState<boolean>(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [statusSuccess, setStatusSuccess] = useState<string | null>(null);

  const [betLimitSubmitting, setBetLimitSubmitting] = useState<boolean>(false);
  const [betLimitError, setBetLimitError] = useState<string | null>(null);
  const [betLimitSuccess, setBetLimitSuccess] = useState<string | null>(null);

  const fetchAdminData = useCallback(
    async (targetUidForTx?: string, silent = false) => {
      if (!adminVerified || !adminUid) {
        setLoadingUsers(false);
        setLoadingTx(false);
        return;
      }

      await auth.authStateReady();
      if (!auth.currentUser || auth.currentUser.uid !== adminUid) {
        setLoadingUsers(false);
        setLoadingTx(false);
        setLoadError('Please sign in with your verified admin Firebase account.');
        return;
      }

      if (!silent) {
        setLoadingUsers(true);
        setLoadingTx(true);
      }
      setLoadError(null);
      try {
        const uidParam = targetUidForTx || selectedUidRef.current || undefined;
        const txQuery = uidParam
          ? `/api/admin/transactions?uid=${encodeURIComponent(uidParam)}`
          : '/api/admin/transactions';

        const [usersRes, txRes] = await Promise.all([
          apiRequest<{ ok?: boolean; users?: AdminUserSummary[] }>('/api/admin/users', {
            method: 'GET',
          }),
          apiRequest<{
            ok?: boolean;
            adminTransactions?: AdminTransactionRecord[];
            userTransactions?: WalletTransaction[];
          }>(txQuery, { method: 'GET' }),
        ]);

        const safeUsers = Array.isArray(usersRes?.users)
          ? usersRes.users.filter(
              (u): u is AdminUserSummary =>
                Boolean(u && typeof u === 'object' && typeof u.uid === 'string' && u.uid.length > 0)
            )
          : [];
        const safeAdminTx = Array.isArray(txRes?.adminTransactions)
          ? txRes.adminTransactions
          : [];
        const safeUserTx = Array.isArray(txRes?.userTransactions)
          ? txRes.userTransactions
          : [];

        setUsers(safeUsers);
        setAdminTransactions(safeAdminTx);
        if (uidParam) {
          setSelectedUserTransactions(safeUserTx);
        }

        const nextSelectedUid =
          selectedUidRef.current && safeUsers.some((u) => u.uid === selectedUidRef.current)
            ? selectedUidRef.current
            : (safeUsers[0]?.uid ?? '');
        setSelectedUid(nextSelectedUid);
      } catch (err) {
        const msg =
          err instanceof ApiError || err instanceof Error
            ? err.message
            : 'Failed to load Admin Panel data.';
        setLoadError(msg);
      } finally {
        setLoadingUsers(false);
        setLoadingTx(false);
      }
    },
    [adminVerified, adminUid]
  );

  useEffect(() => {
    if (!adminVerified || !adminUid) return;
    void fetchAdminData(selectedUidRef.current || undefined, false);
  }, [fetchAdminData, adminVerified, adminUid]);

  // Real-time refresh interval for registered user list & global ledger
  useEffect(() => {
    if (!adminVerified || !adminUid) return;
    const id = window.setInterval(() => {
      void fetchAdminData(selectedUidRef.current || undefined, true);
    }, 10000);
    return () => window.clearInterval(id);
  }, [fetchAdminData, adminVerified, adminUid]);

  // Real-time Firestore listener for the currently selected user's wallet balance
  useEffect(() => {
    if (!adminVerified || !adminUid || !selectedUid) {
      setSelectedUserTransactions([]);
      return;
    }

    let cancelled = false;
    const userDocRef = doc(db, 'users', selectedUid);
    const unsub = onSnapshot(
      userDocRef,
      (snap) => {
        if (cancelled || !snap.exists()) return;
        const data = snap.data() ?? {};
        const liveBalance =
          typeof data.balance === 'number' && Number.isFinite(data.balance) ? data.balance : 0;
        setUsers((prev) =>
          prev.map((u) =>
            u.uid === selectedUid
              ? {
                  ...u,
                  balance: liveBalance,
                  publicUid:
                    typeof data.publicUid === 'string' && data.publicUid
                      ? data.publicUid
                      : u.publicUid,
                  displayName: String(data.displayName || u.displayName || 'Player'),
                  email: String(data.email || u.email || ''),
                  mobile:
                    typeof data.mobile === 'string' && data.mobile ? data.mobile : u.mobile,
                  phoneNumber:
                    typeof data.phoneNumber === 'string' && data.phoneNumber
                      ? data.phoneNumber
                      : u.phoneNumber,
                  authMethod:
                    data.authMethod === 'mobile' || data.authMethod === 'email'
                      ? data.authMethod
                      : u.authMethod,
                  suspended: typeof data.suspended === 'boolean' ? data.suspended : u.suspended,
                  suspendedReason:
                    typeof data.suspendedReason === 'string' && data.suspendedReason.trim()
                      ? data.suspendedReason.trim()
                      : data.suspended === false
                        ? undefined
                        : u.suspendedReason,
                  suspendedAtMs:
                    typeof data.suspendedAtMs === 'number'
                      ? data.suspendedAtMs
                      : data.suspended === false
                        ? undefined
                        : u.suspendedAtMs,
                  noBetLimit:
                    typeof data.noBetLimit === 'boolean' ? data.noBetLimit : u.noBetLimit,
                }
              : u
          )
        );
      },
      () => {
        // Ignore snapshot error if selected user only exists in Auth without Firestore wallet yet
      }
    );

    void auth.authStateReady().then(() => {
      if (cancelled || auth.currentUser?.uid !== adminUid) return;
      setUserTxError(null);
      return apiRequest<{
        ok?: boolean;
        adminTransactions?: AdminTransactionRecord[];
        userTransactions?: WalletTransaction[];
      }>(`/api/admin/transactions?uid=${encodeURIComponent(selectedUid)}`, { method: 'GET' })
        .then((res) => {
          if (!cancelled) {
            setSelectedUserTransactions(
              Array.isArray(res?.userTransactions) ? res.userTransactions : []
            );
          }
        })
        .catch((err) => {
          if (!cancelled) {
            setSelectedUserTransactions([]);
            setUserTxError(
              err instanceof ApiError || err instanceof Error
                ? err.message
                : 'Failed to load user transaction ledger.'
            );
          }
        });
    });

    return () => {
      cancelled = true;
      unsub();
    };
  }, [adminVerified, adminUid, selectedUid]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return users;
    const compactQ = q.replace(/[\s-]/g, '');
    return users.filter(
      (u) =>
        (u.publicUid || '').toLowerCase().includes(q) ||
        (u.mobile || '').toLowerCase().includes(compactQ) ||
        (u.phoneNumber || '').toLowerCase().includes(compactQ) ||
        (u.email || '').toLowerCase().includes(q) ||
        (u.displayName || '').toLowerCase().includes(q) ||
        (u.uid || '').toLowerCase().includes(q)
    );
  }, [users, searchQuery]);

  const selectedUser = useMemo(
    () => users.find((u) => u.uid === selectedUid) || null,
    [users, selectedUid]
  );

  useEffect(() => {
    setNewPasswordInput('');
    setConfirmPasswordInput('');
    setPasswordError(null);
    setPasswordSuccess(null);
    setSuspendReasonInput('');
    setStatusError(null);
    setStatusSuccess(null);
    setBetLimitError(null);
    setBetLimitSuccess(null);
  }, [selectedUid]);

  const totalCoinsAcrossUsers = useMemo(
    () => users.reduce((sum, u) => sum + (Number.isFinite(u?.balance) ? u.balance : 0), 0),
    [users]
  );

  const parsedAmount = Number(amountInput);
  const isValidAmount = Number.isFinite(parsedAmount) && parsedAmount > 0;
  const selectedBalance =
    selectedUser && Number.isFinite(selectedUser.balance) ? selectedUser.balance : 0;
  const previewBalance = selectedUser
    ? operation === 'add'
      ? selectedBalance + (isValidAmount ? parsedAmount : 0)
      : selectedBalance - (isValidAmount ? parsedAmount : 0)
    : 0;

  const handleCopyUid = async (uid: string) => {
    try {
      await navigator.clipboard.writeText(uid);
      setCopiedUid(uid);
      window.setTimeout(() => setCopiedUid((cur) => (cur === uid ? null : cur)), 1500);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleWalletAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdjustError(null);
    setAdjustSuccess(null);

    if (!selectedUser) {
      setAdjustError('Select a registered user first.');
      return;
    }
    if (!isValidAmount) {
      setAdjustError('Enter a valid positive coin amount.');
      return;
    }
    const cleanReason = reasonInput.trim();
    if (cleanReason.length < 3) {
      setAdjustError('Enter a reason (at least 3 characters).');
      return;
    }
    if (operation === 'deduct' && previewBalance < 0) {
      setAdjustError(
        `Cannot deduct ${formatCurrency(parsedAmount)} DC — user balance is ${formatCurrency(selectedUser.balance)} DC.`
      );
      return;
    }
    if (operation === 'add' && previewBalance > MAX_WALLET_BALANCE) {
      setAdjustError(
        `Max wallet limit is 1000Cr DC — user already has ${formatCurrency(selectedUser.balance)} DC.`
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest<{
        ok: boolean;
        balance: number;
        transaction: AdminTransactionRecord;
      }>('/api/admin/wallet-adjust', {
        method: 'POST',
        body: {
          targetUid: selectedUser.uid,
          operation,
          amount: parsedAmount,
          reason: cleanReason,
        },
      });

      setUsers((prev) =>
        prev.map((u) =>
          u.uid === selectedUser.uid ? { ...u, balance: res.balance, updatedAtMs: Date.now() } : u
        )
      );
      if (res?.transaction) {
        setAdminTransactions((prev) => [res.transaction, ...prev]);
      }
      setReasonInput('');
      const updatedBalance =
        typeof res?.balance === 'number' && Number.isFinite(res.balance) ? res.balance : selectedBalance;
      const targetLabel = formatUserContact(selectedUser, false);
      const msg = `${operation === 'add' ? 'Added' : 'Deducted'} ${formatCurrency(parsedAmount)} DC ${operation === 'add' ? 'to' : 'from'} ${targetLabel !== 'No email' ? targetLabel : selectedUser.displayName}. New balance: ${formatCurrency(updatedBalance)} DC`;
      setAdjustSuccess(msg);
      onToast?.(msg);
      void fetchAdminData(selectedUser.uid, true);
    } catch (err) {
      const msg =
        err instanceof ApiError || err instanceof Error
          ? err.message
          : 'Failed to update wallet balance.';
      setAdjustError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdminPasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(null);

    if (!selectedUser) {
      setPasswordError('Select a registered user first.');
      return;
    }
    if (selectedUser.isAdmin && selectedUser.uid !== adminUid) {
      setPasswordError('Cannot change another administrator account password.');
      return;
    }
    if (newPasswordInput.length < 6 || newPasswordInput.length > 128) {
      setPasswordError('New password must be between 6 and 128 characters.');
      return;
    }
    if (newPasswordInput !== confirmPasswordInput) {
      setPasswordError('New password and confirm password do not match.');
      return;
    }

    setPasswordSubmitting(true);
    try {
      await apiRequest<{ ok: boolean; uid: string }>('/api/admin/user-password', {
        method: 'POST',
        body: {
          targetUid: selectedUser.uid,
          newPassword: newPasswordInput,
        },
      });
      const label = formatUserContact(selectedUser, false);
      const msg = `Password updated for ${label !== 'No email' ? label : selectedUser.displayName}.`;
      setNewPasswordInput('');
      setConfirmPasswordInput('');
      setPasswordSuccess(msg);
      onToast?.(msg);
    } catch (err) {
      const msg =
        err instanceof ApiError || err instanceof Error
          ? err.message
          : 'Failed to update user password.';
      setPasswordError(msg);
    } finally {
      setPasswordSubmitting(false);
    }
  };

  const handleToggleSuspendUser = async (nextSuspended: boolean) => {
    setStatusError(null);
    setStatusSuccess(null);

    if (!selectedUser) {
      setStatusError('Select a registered user first.');
      return;
    }
    if (selectedUser.uid === adminUid || selectedUser.isAdmin) {
      setStatusError('Administrator accounts cannot be suspended.');
      return;
    }

    setStatusSubmitting(true);
    try {
      const res = await apiRequest<{
        ok: boolean;
        uid: string;
        suspended: boolean;
        suspendedReason?: string;
        suspendedAtMs?: number;
      }>('/api/admin/user-status', {
        method: 'POST',
        body: {
          targetUid: selectedUser.uid,
          suspended: nextSuspended,
          reason: nextSuspended ? suspendReasonInput.trim() : '',
        },
      });

      setUsers((prev) =>
        prev.map((u) =>
          u.uid === selectedUser.uid
            ? {
                ...u,
                suspended: res.suspended,
                suspendedReason: res.suspended ? res.suspendedReason : undefined,
                suspendedAtMs: res.suspended ? res.suspendedAtMs : undefined,
                updatedAtMs: Date.now(),
              }
            : u
        )
      );
      setSuspendReasonInput('');
      const label = formatUserContact(selectedUser, false);
      const targetName = label !== 'No email' ? label : selectedUser.displayName;
      const msg = res.suspended
        ? `User ${targetName} has been suspended.`
        : `User ${targetName} has been reactivated.`;
      setStatusSuccess(msg);
      onToast?.(msg);
      void fetchAdminData(selectedUser.uid, true);
    } catch (err) {
      const msg =
        err instanceof ApiError || err instanceof Error
          ? err.message
          : 'Failed to update user account status.';
      setStatusError(msg);
    } finally {
      setStatusSubmitting(false);
    }
  };

  const handleToggleBetLimit = async (nextNoBetLimit: boolean) => {
    setBetLimitError(null);
    setBetLimitSuccess(null);

    if (!selectedUser) {
      setBetLimitError('Select a registered user first.');
      return;
    }

    setBetLimitSubmitting(true);
    try {
      const res = await apiRequest<{
        ok: boolean;
        uid: string;
        noBetLimit: boolean;
      }>('/api/admin/user-bet-limit', {
        method: 'POST',
        body: {
          targetUid: selectedUser.uid,
          noBetLimit: nextNoBetLimit,
        },
      });

      setUsers((prev) =>
        prev.map((u) =>
          u.uid === selectedUser.uid
            ? {
                ...u,
                noBetLimit: res.noBetLimit,
                updatedAtMs: Date.now(),
              }
            : u
        )
      );
      const label = formatUserContact(selectedUser, false);
      const targetName = label !== 'No email' ? label : selectedUser.displayName;
      const uidSuffix = selectedUser.publicUid ? ` (ID: ${selectedUser.publicUid})` : '';
      const msg = res.noBetLimit
        ? `No Bet Limit enabled for ${targetName}${uidSuffix}.`
        : `Standard 25K max bet limit restored for ${targetName}${uidSuffix}.`;
      setBetLimitSuccess(msg);
      onToast?.(msg);
      void fetchAdminData(selectedUser.uid, true);
    } catch (err) {
      const msg =
        err instanceof ApiError || err instanceof Error
          ? err.message
          : 'Failed to update bet limit setting.';
      setBetLimitError(msg);
    } finally {
      setBetLimitSubmitting(false);
    }
  };

  if (!adminVerified || !adminUid) {
    return (
      <section className="rounded-xl border border-slate-200 bg-white p-6 text-center text-xs font-semibold text-slate-600">
        Verifying administrator permissions...
      </section>
    );
  }

  return (
    <section id="admin-panel" className="space-y-4">
      {/* Header Banner — Soft Sky / Lavender / Mint Light Surface */}
      <div className="flex flex-col gap-3 rounded-2xl border border-sky-200 bg-gradient-to-r from-sky-50 via-indigo-50/90 to-emerald-50 p-4 text-slate-900 shadow-xs sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-700">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
            <span>Verified Admin Panel · Server-Validated</span>
          </div>
          <h1 className="font-display text-lg font-extrabold tracking-tight text-slate-900 sm:text-xl">
            Wallet &amp; User Administration
          </h1>
          <p className="text-xs text-slate-600 flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>
              Signed in as <span className="font-semibold text-slate-900">{adminEmail || adminUid}</span>
            </span>
            {adminPublicUid && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-[11px] font-bold text-indigo-700">
                  ID: {adminPublicUid}
                </span>
              </>
            )}
            <span className="text-slate-500">
              · Auth UID: <span className="font-mono text-[11px] text-slate-700">{adminUid}</span>
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void fetchAdminData(selectedUid || undefined, false)}
            disabled={loadingUsers}
            className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-white px-3.5 py-2 text-xs font-bold text-sky-900 shadow-2xs transition-colors hover:bg-sky-50 disabled:opacity-60 whitespace-nowrap"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-sky-600 ${loadingUsers ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Refresh Live Data</span>
          </button>

          <button
            type="button"
            onClick={onBackToGames}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-indigo-700 whitespace-nowrap"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to Games</span>
          </button>
        </div>
      </div>

      {loadError && (
        <div
          role="alert"
          className="flex flex-col gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs font-semibold text-rose-800 sm:flex-row sm:items-center sm:justify-between"
        >
          <span>{loadError}</span>
          <button
            type="button"
            onClick={() => void fetchAdminData(selectedUid || undefined, false)}
            disabled={loadingUsers}
            className="inline-flex w-fit shrink-0 items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-[11px] font-bold text-rose-800 hover:bg-rose-100 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingUsers ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* KPI Summary Cards — Distinct Light Pastel Tints */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-sky-200 bg-gradient-to-br from-sky-50 via-white to-blue-50/70 p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-sky-900/75">Registered Users</span>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-sky-100 text-sky-700">
              <Users className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-1.5 font-mono text-2xl font-extrabold text-sky-950 tabular-nums">
            {loadError && users.length === 0 ? '—' : users.length.toLocaleString()}
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50 via-white to-teal-50/70 p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-emerald-900/75">Total User Balances</span>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
              <Wallet className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-1.5 font-mono text-2xl font-extrabold text-emerald-800 tabular-nums">
            {loadError && users.length === 0 ? '—' : `${formatCurrency(totalCoinsAcrossUsers)} DC`}
          </p>
        </div>

        <div className="rounded-2xl border border-violet-200 bg-gradient-to-br from-violet-50 via-white to-indigo-50/70 p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-violet-900/75">Admin Adjustments</span>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-violet-100 text-violet-700">
              <History className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-1.5 font-mono text-2xl font-extrabold text-violet-800 tabular-nums">
            {loadError && adminTransactions.length === 0 ? '—' : adminTransactions.length.toLocaleString()}
          </p>
        </div>
      </div>

      {/* Main Responsive Grid: Users Directory + Coin Adjustment Form */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left: Registered Users List & Search — Cool Ice-Sky Light Card */}
        <div className="rounded-2xl border border-sky-200/90 bg-gradient-to-b from-white via-sky-50/30 to-indigo-50/35 p-4 shadow-2xs lg:col-span-7">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                Registered Users
              </h2>
              <p className="text-xs text-slate-600">
                Tap any user to view live balance and manage coins, limits, or status.
              </p>
            </div>
            <span className="font-mono text-xs font-bold text-sky-800 tabular-nums">
              {filteredUsers.length} shown
            </span>
          </div>

          <div className="relative mt-3">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-sky-500"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by 6-digit UID, mobile (+91), email, name, or Auth UID..."
              aria-label="Search registered users"
              className="h-10 w-full rounded-lg border border-sky-200 bg-white pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/15"
            />
          </div>

          <div className="mt-3 max-h-[420px] space-y-2 overflow-y-auto pr-1">
            {loadingUsers && users.length === 0 ? (
              <p className="py-8 text-center text-xs font-medium text-slate-500">
                Loading registered users...
              </p>
            ) : filteredUsers.length === 0 ? (
              <p className="py-8 text-center text-xs font-medium text-slate-500">
                {users.length === 0 ? 'No registered users yet.' : 'No matching users found.'}
              </p>
            ) : (
              filteredUsers.map((u) => {
                const isSelected = u.uid === selectedUid;
                return (
                  <div
                    key={u.uid}
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      setSelectedUid(u.uid);
                      setAdjustError(null);
                      setAdjustSuccess(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedUid(u.uid);
                      }
                    }}
                    className={`flex flex-col gap-2 rounded-xl border p-3 transition-colors cursor-pointer sm:flex-row sm:items-center sm:justify-between ${
                      isSelected
                        ? 'border-indigo-400 bg-indigo-50/90 ring-1 ring-indigo-300'
                        : u.suspended
                          ? 'border-rose-200 bg-rose-50/70 hover:border-rose-300 hover:bg-rose-100/60'
                          : u.noBetLimit
                            ? 'border-amber-200 bg-amber-50/60 hover:border-amber-300 hover:bg-amber-50/90'
                            : 'border-slate-200/90 bg-white hover:border-sky-300 hover:bg-sky-50/55'
                    }`}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-bold text-slate-900 truncate">
                          {u.displayName || 'OG Player'}
                        </span>
                        {u.publicUid && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-extrabold text-slate-900 tabular-nums">
                            <span>ID: {u.publicUid}</span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleCopyUid(u.publicUid!);
                              }}
                              title="Copy 6-digit UID"
                              className="inline-flex items-center text-slate-500 hover:text-slate-900"
                            >
                              <Copy className="h-3 w-3" aria-hidden="true" />
                            </button>
                            {copiedUid === u.publicUid && (
                              <span className="font-sans text-[10px] font-bold text-emerald-700">
                                Copied
                              </span>
                            )}
                          </span>
                        )}
                        {u.isAdmin && (
                          <span className="inline-flex items-center gap-1 rounded bg-indigo-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                            <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                            ADMIN
                          </span>
                        )}
                        {u.suspended && (
                          <span className="inline-flex items-center gap-1 rounded bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                            <Ban className="h-3 w-3" aria-hidden="true" />
                            SUSPENDED
                          </span>
                        )}
                        {u.noBetLimit && (
                          <span className="inline-flex items-center gap-1 rounded border border-amber-300 bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                            <Zap className="h-3 w-3 text-amber-600" aria-hidden="true" />
                            NO BET LIMIT
                          </span>
                        )}
                        {isSelected && (
                          <span className="inline-flex items-center gap-1 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">
                            <UserCheck className="h-3 w-3" aria-hidden="true" />
                            Selected
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-medium text-slate-600 truncate">
                        {formatUserContact(u, true)}
                      </p>
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-400 font-mono">
                        <span className="truncate max-w-[180px] sm:max-w-[230px]">Auth: {u.uid}</span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleCopyUid(u.uid);
                          }}
                          title="Copy Firebase Auth UID"
                          className="inline-flex items-center gap-0.5 rounded px-1 py-0.5 text-[10px] font-sans font-semibold text-slate-500 hover:bg-slate-200 hover:text-slate-900"
                        >
                          <Copy className="h-3 w-3" aria-hidden="true" />
                          <span>{copiedUid === u.uid ? 'Copied' : 'Copy'}</span>
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-2 sm:border-t-0 sm:pt-0 sm:text-right">
                      <div>
                        <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                          Wallet Balance
                        </div>
                        <div className="font-mono text-sm font-extrabold text-emerald-700 tabular-nums">
                          {formatCurrency(u.balance)} DC
                        </div>
                        <div className="font-mono text-[10px] text-slate-400 tabular-nums">
                          {u.balance.toLocaleString('en-US', { maximumFractionDigits: 2 })} DC
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Atomic Coin Add / Deduct + User Security Controls */}
        <div className="space-y-4 lg:col-span-5">
          {/* Card 1: Adjust User Wallet — Soft Mint / Seafoam Light Card */}
          <div className="rounded-2xl border border-emerald-200/90 bg-gradient-to-br from-emerald-50/75 via-white to-teal-50/50 p-4 shadow-2xs">
            <div className="flex items-center gap-2 border-b border-emerald-200/70 pb-3">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
                <Coins className="h-4 w-4" aria-hidden="true" />
              </span>
              <h2 className="font-display text-base font-bold text-slate-900">
                Adjust User Wallet
              </h2>
            </div>

            {!selectedUser ? (
              <p className="py-10 text-center text-xs text-slate-500">
                Select a user from the list to add or deduct coins.
              </p>
            ) : (
              <form onSubmit={handleWalletAdjust} className="mt-3 space-y-3.5" noValidate>
                <div className="rounded-xl border border-emerald-200/80 bg-white/95 p-3">
                  <div className="text-[11px] font-semibold text-slate-500">Selected User</div>
                  <div className="mt-0.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-bold text-slate-900 truncate">
                          {selectedUser.displayName}
                        </span>
                        {selectedUser.publicUid && (
                          <span className="rounded bg-slate-200 px-1.5 py-0.5 font-mono text-[11px] font-bold text-slate-800 tabular-nums">
                            ID: {selectedUser.publicUid}
                          </span>
                        )}
                        {selectedUser.suspended && (
                          <span className="inline-flex items-center gap-1 rounded bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                            SUSPENDED
                          </span>
                        )}
                        {selectedUser.noBetLimit && (
                          <span className="inline-flex items-center gap-1 rounded border border-amber-300 bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                            <Zap className="h-3 w-3 text-amber-600" aria-hidden="true" />
                            NO BET LIMIT
                          </span>
                        )}
                      </div>
                    <div className="text-xs text-slate-600 truncate">
                      {formatUserContact(selectedUser, true)}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-[10px] font-semibold text-slate-400">Live Balance</div>
                    <div className="font-mono text-sm font-extrabold text-emerald-700 tabular-nums">
                      {formatCurrency(selectedUser.balance)} DC
                    </div>
                  </div>
                </div>
              </div>

              {/* Operation Selector */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setOperation('add');
                    setAdjustError(null);
                  }}
                  className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border text-xs font-bold transition-colors ${
                    operation === 'add'
                      ? 'border-emerald-600 bg-emerald-600 text-white shadow-xs'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <PlusCircle className="h-4 w-4" aria-hidden="true" />
                  <span>Add Coins</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setOperation('deduct');
                    setAdjustError(null);
                  }}
                  className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border text-xs font-bold transition-colors ${
                    operation === 'deduct'
                      ? 'border-rose-600 bg-rose-600 text-white shadow-xs'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <MinusCircle className="h-4 w-4" aria-hidden="true" />
                  <span>Deduct Coins</span>
                </button>
              </div>

              {/* Amount Input + Quick Chips */}
              <div>
                <label htmlFor="admin-coin-amount" className="block text-xs font-semibold text-slate-700">
                  Coin Amount (DC · Max Wallet 1000Cr)
                </label>
                <input
                  id="admin-coin-amount"
                  type="number"
                  min={1}
                  max={MAX_WALLET_BALANCE}
                  step="any"
                  value={amountInput}
                  onChange={(e) => {
                    setAmountInput(e.target.value);
                    if (adjustError) setAdjustError(null);
                    if (adjustSuccess) setAdjustSuccess(null);
                  }}
                  disabled={submitting}
                  placeholder="Enter amount (e.g. 10000)"
                  className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm font-bold text-slate-900 tabular-nums focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                />
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {QUICK_AMOUNTS.map((amt) => {
                    const isActiveAmt = Number(amountInput) === amt;
                    return (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => {
                          setAmountInput(String(amt));
                          setAdjustError(null);
                        }}
                        className={`rounded-md border px-2.5 py-1 font-mono text-[11px] font-bold transition-colors ${
                          isActiveAmt
                            ? 'border-emerald-600 bg-emerald-600 text-white shadow-xs'
                            : 'border-emerald-200 bg-white text-emerald-900 hover:bg-emerald-50'
                        }`}
                      >
                        {formatCurrency(amt)}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Reason Input */}
              <div>
                <label htmlFor="admin-coin-reason" className="block text-xs font-semibold text-slate-700">
                  Transaction Reason (Required)
                </label>
                <input
                  id="admin-coin-reason"
                  type="text"
                  maxLength={200}
                  value={reasonInput}
                  onChange={(e) => {
                    setReasonInput(e.target.value);
                    if (adjustError) setAdjustError(null);
                  }}
                  disabled={submitting}
                  placeholder="e.g. Bonus reward, manual adjustment..."
                  className="mt-1.5 h-10 w-full rounded-lg border border-emerald-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/15"
                />
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {QUICK_REASONS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        setReasonInput(preset);
                        setAdjustError(null);
                      }}
                      className="rounded-md border border-teal-200 bg-white px-2 py-1 text-[11px] font-semibold text-teal-800 hover:bg-teal-50"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              {/* Balance Preview */}
              <div className="flex items-center justify-between rounded-lg border border-emerald-200/80 bg-white/90 px-3 py-2 text-xs">
                <span className="font-semibold text-slate-600">New Balance Preview:</span>
                <span
                  className={`font-mono font-extrabold tabular-nums ${
                    previewBalance < 0 || (operation === 'add' && previewBalance > MAX_WALLET_BALANCE)
                      ? 'text-rose-600'
                      : 'text-emerald-800'
                  }`}
                >
                  {formatCurrency(previewBalance)} DC
                  {operation === 'add' && previewBalance > MAX_WALLET_BALANCE
                    ? ' (Exceeds 1000Cr limit)'
                    : ''}
                </span>
              </div>

              {adjustError && (
                <p
                  role="alert"
                  className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700"
                >
                  {adjustError}
                </p>
              )}

              {adjustSuccess && (
                <p
                  role="status"
                  className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800"
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 mt-0.5" aria-hidden="true" />
                  <span>{adjustSuccess}</span>
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className={`inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg px-4 text-sm font-bold text-white transition-colors disabled:opacity-60 ${
                  operation === 'add'
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                {operation === 'add' ? (
                  <PlusCircle className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <MinusCircle className="h-4 w-4" aria-hidden="true" />
                )}
                <span>
                  {submitting
                    ? 'Processing Atomic Update...'
                    : operation === 'add'
                      ? 'Confirm Add Coins'
                      : 'Confirm Deduct Coins'}
                </span>
              </button>
              </form>
            )}
          </div>

          {selectedUser && (
            <div className="rounded-2xl border border-amber-200/90 bg-gradient-to-br from-amber-50/85 via-white to-orange-50/55 p-4 shadow-2xs space-y-3">
              <div className="flex items-center justify-between gap-2 border-b border-amber-200/70 pb-3">
                <div className="flex items-center gap-2">
                  <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
                    <Zap className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <h2 className="font-display text-base font-bold text-slate-900">
                    Bet Limit Control
                  </h2>
                </div>
                <span
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold ${
                    selectedUser.noBetLimit
                      ? 'border border-amber-300 bg-amber-100 text-amber-900'
                      : 'border border-slate-200 bg-white text-slate-700'
                  }`}
                >
                  {selectedUser.noBetLimit ? 'No Bet Limit' : 'Max 25K / Round'}
                </span>
              </div>

              <p className="text-xs text-slate-700">
                {selectedUser.noBetLimit
                  ? 'Unlimited betting is active for this ID across all 5 games (up to full wallet balance).'
                  : 'Currently capped at 25K DC per round. Enable No Bet Limit to allow unlimited bets for this ID.'}
              </p>

              {betLimitError && (
                <p
                  role="alert"
                  className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700"
                >
                  {betLimitError}
                </p>
              )}

              {betLimitSuccess && (
                <p
                  role="status"
                  className="flex items-start gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800"
                >
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600 mt-0.5" aria-hidden="true" />
                  <span>{betLimitSuccess}</span>
                </p>
              )}

              <button
                type="button"
                disabled={betLimitSubmitting}
                onClick={() => void handleToggleBetLimit(!selectedUser.noBetLimit)}
                className={`inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-bold transition-colors disabled:opacity-60 ${
                  selectedUser.noBetLimit
                    ? 'border border-amber-300 bg-white text-slate-900 hover:bg-amber-50'
                    : 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                }`}
              >
                <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {betLimitSubmitting
                    ? 'Updating Bet Limit...'
                    : selectedUser.noBetLimit
                      ? 'Restore 25K Bet Limit'
                      : 'Enable No Bet Limit'}
                </span>
              </button>
            </div>
          )}

          {selectedUser && (
            <div className="rounded-2xl border border-violet-200/90 bg-gradient-to-br from-violet-50/70 via-white to-rose-50/45 p-4 shadow-2xs space-y-4">
              <div className="flex items-center justify-between border-b border-violet-200/70 pb-3">
                <div className="flex items-center gap-2">
                  <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-violet-100 text-violet-700">
                    <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <h2 className="font-display text-base font-bold text-slate-900">
                    Account Status &amp; Password
                  </h2>
                </div>
                <span
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold ${
                    selectedUser.suspended
                      ? 'bg-rose-100 text-rose-800 border border-rose-200'
                      : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                  }`}
                >
                  {selectedUser.suspended ? 'Suspended' : 'Active'}
                </span>
              </div>

              {/* Suspend / Unsuspend Section — Soft Rose Light Tint */}
              <div className="space-y-2.5 rounded-xl border border-rose-200/80 bg-rose-50/55 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-800">
                    {selectedUser.suspended ? 'User Account Suspended' : 'Suspend User Account'}
                  </span>
                  {selectedUser.suspended && selectedUser.suspendedAtMs && (
                    <span className="font-mono text-[10px] text-slate-500">
                      {formatDateTime(selectedUser.suspendedAtMs)}
                    </span>
                  )}
                </div>

                {selectedUser.suspended && selectedUser.suspendedReason && (
                  <p className="rounded border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-medium text-rose-800">
                    Reason: {selectedUser.suspendedReason}
                  </p>
                )}

                {selectedUser.uid === adminUid || selectedUser.isAdmin ? (
                  <p className="text-[11px] font-medium text-slate-500">
                    Administrator accounts cannot be suspended.
                  </p>
                ) : (
                  <>
                    {!selectedUser.suspended && (
                      <input
                        type="text"
                        maxLength={200}
                        value={suspendReasonInput}
                        onChange={(e) => {
                          setSuspendReasonInput(e.target.value);
                          if (statusError) setStatusError(null);
                        }}
                        disabled={statusSubmitting}
                        placeholder="Suspension reason (optional, e.g. Violation)"
                        aria-label="Suspension reason"
                        className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                      />
                    )}

                    {statusError && (
                      <p
                        role="alert"
                        className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700"
                      >
                        {statusError}
                      </p>
                    )}

                    {statusSuccess && (
                      <p
                        role="status"
                        className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800"
                      >
                        {statusSuccess}
                      </p>
                    )}

                    <button
                      type="button"
                      disabled={statusSubmitting}
                      onClick={() => void handleToggleSuspendUser(!selectedUser.suspended)}
                      className={`inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-bold text-white transition-colors disabled:opacity-60 ${
                        selectedUser.suspended
                          ? 'bg-emerald-600 hover:bg-emerald-700'
                          : 'bg-rose-600 hover:bg-rose-700'
                      }`}
                    >
                      <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {statusSubmitting
                          ? 'Updating Account Status...'
                          : selectedUser.suspended
                            ? 'Unsuspend (Reactivate User)'
                            : 'Suspend User'}
                      </span>
                    </button>
                  </>
                )}
              </div>

              {/* Change User Password Section */}
              <form onSubmit={handleAdminPasswordChange} className="space-y-2.5" noValidate>
                <div className="flex items-center gap-1.5">
                  <KeyRound className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
                  <span className="text-xs font-bold text-slate-800">Change User Password</span>
                </div>

                {selectedUser.isAdmin && selectedUser.uid !== adminUid ? (
                  <p className="text-[11px] font-medium text-slate-500">
                    Cannot change another administrator account password.
                  </p>
                ) : (
                  <>
                    <div className="relative flex items-center">
                      <input
                        type={showNewPassword ? 'text' : 'password'}
                        maxLength={128}
                        value={newPasswordInput}
                        onChange={(e) => {
                          setNewPasswordInput(e.target.value);
                          if (passwordError) setPasswordError(null);
                          if (passwordSuccess) setPasswordSuccess(null);
                        }}
                        disabled={passwordSubmitting}
                        placeholder="New password (min 6 chars)"
                        aria-label="New user password"
                        className="h-10 w-full rounded-lg border border-slate-300 bg-white pl-3 pr-10 font-mono text-xs font-bold text-slate-900 placeholder:font-sans placeholder:font-normal placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword((prev) => !prev)}
                        aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2 inline-flex h-7 w-7 items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                      >
                        {showNewPassword ? (
                          <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                      </button>
                    </div>

                    <input
                      type={showNewPassword ? 'text' : 'password'}
                      maxLength={128}
                      value={confirmPasswordInput}
                      onChange={(e) => {
                        setConfirmPasswordInput(e.target.value);
                        if (passwordError) setPasswordError(null);
                        if (passwordSuccess) setPasswordSuccess(null);
                      }}
                      disabled={passwordSubmitting}
                      placeholder="Confirm new password"
                      aria-label="Confirm new user password"
                      className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-xs font-bold text-slate-900 placeholder:font-sans placeholder:font-normal placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                    />

                    {passwordError && (
                      <p
                        role="alert"
                        className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700"
                      >
                        {passwordError}
                      </p>
                    )}

                    {passwordSuccess && (
                      <p
                        role="status"
                        className="flex items-start gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600 mt-0.5" aria-hidden="true" />
                        <span>{passwordSuccess}</span>
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={passwordSubmitting}
                      className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 text-xs font-bold text-white transition-colors hover:bg-indigo-700 disabled:opacity-60"
                    >
                      <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {passwordSubmitting ? 'Updating Password...' : 'Update User Password'}
                      </span>
                    </button>
                  </>
                )}
              </form>
            </div>
          )}
        </div>
      </div>

      {/* Transaction History Ledger — Soft Champagne & Sky Light Card */}
      <div className="rounded-2xl border border-indigo-200/80 bg-gradient-to-b from-white via-slate-50/40 to-indigo-50/25 p-4 shadow-2xs">
        <div
          className={`flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between ${
            showTransactionHistory ? 'border-b border-indigo-100 pb-3' : ''
          }`}
        >
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-100 text-indigo-700">
              <History className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                Transaction History
              </h2>
              <p className="text-xs text-slate-600">
                {showTransactionHistory
                  ? 'Immutable ledger recording amount, reason, timestamp, and admin UID.'
                  : `Hidden · ${adminTransactions.length} admin adjustments, ${selectedUserTransactions.length} user ledger entries.`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {showTransactionHistory && (
              <div className="grid flex-1 grid-cols-2 gap-1 rounded-lg bg-indigo-100/75 p-1 sm:flex sm:flex-none sm:items-center">
                <button
                  type="button"
                  onClick={() => setHistoryView('admin')}
                  className={`rounded-md px-3 py-1.5 text-xs font-bold transition-colors ${
                    historyView === 'admin'
                      ? 'bg-white text-indigo-800 shadow-xs'
                      : 'text-slate-700 hover:text-indigo-900'
                  }`}
                >
                  Admin Adjustments ({adminTransactions.length})
                </button>
                <button
                  type="button"
                  onClick={() => setHistoryView('user')}
                  className={`rounded-md px-3 py-1.5 text-xs font-bold transition-colors ${
                    historyView === 'user'
                      ? 'bg-white text-indigo-800 shadow-xs'
                      : 'text-slate-700 hover:text-indigo-900'
                  }`}
                >
                  Selected User Ledger ({selectedUserTransactions.length})
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowTransactionHistory((prev) => !prev)}
              aria-expanded={showTransactionHistory}
              className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-bold transition-colors ${
                showTransactionHistory
                  ? 'border-indigo-200 bg-white text-indigo-800 hover:bg-indigo-50'
                  : 'border-indigo-600 bg-indigo-600 text-white hover:bg-indigo-700'
              }`}
            >
              {showTransactionHistory ? (
                <>
                  <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Hide History</span>
                </>
              ) : (
                <>
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Show History</span>
                </>
              )}
            </button>
          </div>
        </div>

        {showTransactionHistory && (historyView === 'admin' ? (
          loadingTx && adminTransactions.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">Loading transaction history...</p>
          ) : adminTransactions.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">
              No admin coin adjustments recorded yet.
            </p>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-xs">
                <thead>
                  <tr className="border-b border-sky-200/80 bg-sky-50/90 text-slate-700">
                    <th className="px-3 py-2.5 font-bold">Time</th>
                    <th className="px-3 py-2.5 font-bold">User</th>
                    <th className="px-3 py-2.5 font-bold">Amount</th>
                    <th className="px-3 py-2.5 font-bold">Balance Before → After</th>
                    <th className="px-3 py-2.5 font-bold">Reason</th>
                    <th className="px-3 py-2.5 font-bold">Admin UID</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {adminTransactions.map((tx) => (
                    <tr key={tx.id} className="hover:bg-sky-50/50">
                      <td className="px-3 py-2.5 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                        {formatDateTime(tx.createdAtMs)}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-slate-900">{tx.targetName || 'Player'}</span>
                          {tx.targetPublicUid && (
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-700 tabular-nums">
                              ID: {tx.targetPublicUid}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500">{tx.targetEmail}</div>
                      </td>
                      <td
                        className={`px-3 py-2.5 font-mono font-extrabold whitespace-nowrap tabular-nums ${
                          tx.type === 'add' ? 'text-emerald-700' : 'text-rose-600'
                        }`}
                      >
                        {tx.type === 'add' ? '+' : '-'}
                        {formatCurrency(tx.amount)} DC
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[11px] text-slate-700 whitespace-nowrap tabular-nums">
                        {formatCurrency(tx.balanceBefore)} →{' '}
                        <span className="font-bold text-slate-900">
                          {formatCurrency(tx.balanceAfter)} DC
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-slate-800">{tx.reason}</td>
                      <td className="px-3 py-2.5 font-mono text-[11px] text-slate-500">
                        {tx.adminUid}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : userTxError ? (
          <p role="alert" className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-semibold text-rose-700">
            {userTxError}
          </p>
        ) : selectedUserTransactions.length === 0 ? (
          <p className="py-8 text-center text-xs text-slate-500">
            No transactions found for the selected user.
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto rounded-lg border border-sky-100">
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead>
                <tr className="border-b border-sky-200/80 bg-sky-50/90 text-slate-700">
                  <th className="px-3 py-2.5 font-bold">Time</th>
                  <th className="px-3 py-2.5 font-bold">Type</th>
                  <th className="px-3 py-2.5 font-bold">Amount</th>
                  <th className="px-3 py-2.5 font-bold">Balance Before → After</th>
                  <th className="px-3 py-2.5 font-bold">Description / Reason</th>
                  <th className="px-3 py-2.5 font-bold">Admin UID</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {selectedUserTransactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-sky-50/50">
                    <td className="px-3 py-2.5 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                      {formatDateTime(tx.createdAtMs)}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[11px] font-semibold text-slate-700">
                      {tx.type}
                    </td>
                    <td
                      className={`px-3 py-2.5 font-mono font-extrabold whitespace-nowrap tabular-nums ${
                        tx.amount >= 0 ? 'text-emerald-700' : 'text-rose-600'
                      }`}
                    >
                      {tx.amount >= 0 ? '+' : ''}
                      {formatCurrency(tx.amount)} DC
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[11px] text-slate-700 whitespace-nowrap tabular-nums">
                      {formatCurrency(tx.balanceBefore)} →{' '}
                      <span className="font-bold text-slate-900">
                        {formatCurrency(tx.balanceAfter)} DC
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-slate-800">{tx.reason || tx.description}</td>
                    <td className="px-3 py-2.5 font-mono text-[11px] text-slate-500">
                      {tx.adminUid || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </div>
    </section>
  );
};
