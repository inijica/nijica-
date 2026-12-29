import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  Dices,
  Eraser,
  Globe,
  KeyRound,
  LogOut,
  Megaphone,
  Plus,
  Scale,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Users,
  Zap,
} from 'lucide-react';
import {
  EMPTY_SCENARIO,
  LogEntry,
  PLAYER_PRESETS,
  Player,
  PlayerPresetKey,
  PublicClearState,
  ScenarioData,
} from '../types';
import {
  DEFAULT_CLEAR_STATE,
  GM_PASSWORD,
  UNIFIED_JUDGMENT_NAME,
  UNIFIED_SETTLED_MARKER,
  clearPublicChannel,
  fetchClearState,
  fetchPlayersList,
  fetchRegularLogs,
  fetchScenario,
  filterPublicLogs,
  formatTime,
  hideSinglePublicLog,
  normalizeSkills,
  normalizeStats,
  packStatsAndSkills,
  supabase,
} from '../lib/supabase';
import { ConfirmDialogConfig } from './UiFeedback';
import { GmScenarioManager } from './GmScenarioManager';
import { GmPlayerCard } from './GmPlayerCard';

interface GmConsoleProps {
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
  onConfirm: (config: ConfirmDialogConfig) => void;
}

type GmSection = 'control' | 'scenario' | 'channel' | 'players';

export function GmConsole({ onNotify, onConfirm }: GmConsoleProps) {
  const [authed, setAuthed] = useState(
    () => localStorage.getItem('rpg_gm_auth') === GM_PASSWORD
  );
  const [pwdInput, setPwdInput] = useState('');
  const [pwdError, setPwdError] = useState('');

  const [section, setSection] = useState<GmSection>('control');

  const [players, setPlayers] = useState<Player[]>([]);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [scenario, setScenario] = useState<ScenarioData>(EMPTY_SCENARIO);
  const [clearState, setClearState] = useState<PublicClearState>(DEFAULT_CLEAR_STATE);
  const [loading, setLoading] = useState(false);

  // Dice state
  const [lastRoll, setLastRoll] = useState<{ sides: number; baseVal: number } | null>(null);
  const [diceModifier, setDiceModifier] = useState<string>('0');
  const [diceReason, setDiceReason] = useState<string>(
    () => localStorage.getItem('rpg_gm_dice_reason_draft') || ''
  );
  const [diceTarget, setDiceTarget] = useState('ALL');
  const [diceAutoSend, setDiceAutoSend] = useState<boolean>(
    () => localStorage.getItem('rpg_gm_dice_auto_send') !== 'false'
  );

  // World announcement state
  const [worldNews, setWorldNews] = useState<string>(
    () => localStorage.getItem('rpg_gm_world_news_draft') || ''
  );
  const [sendingNews, setSendingNews] = useState(false);
  const [clearingPublic, setClearingPublic] = useState(false);

  // Pending action resolution map (auto-cached in localStorage)
  const [resolveDrafts, setResolveDrafts] = useState<
    Record<number, { result: string; isPublic: boolean }>
  >(() => {
    try {
      const raw = localStorage.getItem('rpg_gm_resolve_drafts');
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('rpg_gm_resolve_drafts', JSON.stringify(resolveDrafts));
    } catch {
      // Ignore storage quota errors
    }
  }, [resolveDrafts]);

  useEffect(() => {
    localStorage.setItem('rpg_gm_world_news_draft', worldNews);
  }, [worldNews]);

  useEffect(() => {
    localStorage.setItem('rpg_gm_dice_reason_draft', diceReason);
  }, [diceReason]);

  // Unified judgment state (auto-cached in localStorage)
  const [unifiedResult, setUnifiedResult] = useState<string>(
    () => localStorage.getItem('rpg_gm_unified_judgment_draft') || ''
  );
  const [unifiedSelectionMap, setUnifiedSelectionMap] = useState<
    Record<number, boolean>
  >({});
  const [submittingUnified, setSubmittingUnified] = useState(false);

  useEffect(() => {
    localStorage.setItem('rpg_gm_unified_judgment_draft', unifiedResult);
  }, [unifiedResult]);

  // Batch add stat
  const [batchKey, setBatchKey] = useState('');
  const [batchVal, setBatchVal] = useState('');

  // Create player
  const [newName, setNewName] = useState('');
  const [newCode, setNewCode] = useState('');
  const [newPreset, setNewPreset] = useState<PlayerPresetKey>('rookie');

  const loadAll = useCallback(async () => {
    const [fetchedPlayers, fetchedLogs, fetchedScenario, fetchedClear] =
      await Promise.all([
        fetchPlayersList(),
        fetchRegularLogs(100),
        fetchScenario(),
        fetchClearState(),
      ]);
    setPlayers(fetchedPlayers);
    setLogs(fetchedLogs);
    setScenario(fetchedScenario);
    setClearState(fetchedClear.state);
  }, []);

  useEffect(() => {
    if (!authed) return;
    setLoading(true);
    void loadAll().finally(() => setLoading(false));

    const channel = supabase
      .channel('gm-console-sync')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'logs' },
        () => {
          void loadAll();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'players' },
        () => {
          void loadAll();
        }
      )
      .subscribe();

    const timer = window.setInterval(() => {
      if (!document.hidden) {
        void loadAll();
      }
    }, 30_000);

    const handleVisibilityOrFocus = () => {
      if (!document.hidden) {
        void loadAll();
      }
    };

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      void supabase.removeChannel(channel);
    };
  }, [authed, loadAll]);

  const pendingLogs = useMemo(
    () =>
      logs
        .filter((l) => l.status === 'pending')
        .sort((a, b) => a.id - b.id),
    [logs]
  );

  const visiblePublicLogs = useMemo(
    () => filterPublicLogs(logs, clearState),
    [logs, clearState]
  );

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (pwdInput === GM_PASSWORD) {
      localStorage.setItem('rpg_gm_auth', GM_PASSWORD);
      setPwdError('');
      setAuthed(true);
    } else {
      setPwdError('主神权限密码错误');
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('rpg_gm_auth');
    setAuthed(false);
    setPwdInput('');
  };

  const parseDiceModifier = (raw: string): number => {
    const parsed = parseInt(raw.trim(), 10);
    return Number.isNaN(parsed) ? 0 : parsed;
  };

  const formatDiceRoll = (sides: number, baseVal: number, mod: number): string => {
    let tag = '';
    if (sides === 100 && baseVal >= 96) tag = ' · 大成功';
    else if (sides === 100 && baseVal <= 5) tag = ' · 大失败';

    if (mod === 0) {
      return `1D${sides} = ${baseVal}${tag}`;
    }
    const sign = mod > 0 ? '+' : '-';
    const absMod = Math.abs(mod);
    const total = baseVal + mod;
    return `1D${sides}${sign}${absMod} = ${baseVal}${sign}${absMod} = ${total}${tag}`;
  };

  const parsedDiceModifier = parseDiceModifier(diceModifier);
  const lastDiceText = lastRoll
    ? formatDiceRoll(lastRoll.sides, lastRoll.baseVal, parsedDiceModifier)
    : '';

  const adjustDiceModifier = (delta: number) => {
    const next = parseDiceModifier(diceModifier) + delta;
    setDiceModifier(next > 0 ? `+${next}` : String(next));
  };

  const sendDiceResult = async (overrideText?: string, isAuto = false) => {
    const diceVal = overrideText ?? lastDiceText;
    if (!diceVal) {
      onNotify('error', '请先点击骰子按钮掷骰');
      return;
    }
    const reason = diceReason.trim();
    const content = reason ? `【${reason}】 ${diceVal}` : diceVal;

    if (diceTarget === 'ALL') {
      const { error } = await supabase.from('logs').insert([
        {
          player_name: '【主神骰子】',
          action_text: content,
          gm_result: content,
          is_secret_action: false,
          is_public_result: true,
          status: 'resolved',
        },
      ]);
      if (error) {
        onNotify('error', `播报失败：${error.message}`);
        return;
      }
      if (!isAuto) onNotify('success', '骰子结果已公开播报给全队');
    } else {
      const { error } = await supabase.from('logs').insert([
        {
          player_name: diceTarget,
          action_text: '【主神暗骰反馈】',
          gm_result: content,
          is_secret_action: true,
          is_public_result: false,
          status: 'resolved',
        },
      ]);
      if (error) {
        onNotify('error', `发送失败：${error.message}`);
        return;
      }
      if (!isAuto) onNotify('success', `暗骰结果已私密发送给「${diceTarget}」`);
    }
    await loadAll();
  };

  const rollDice = (sides: number) => {
    const baseVal = Math.floor(Math.random() * sides) + 1;
    setLastRoll({ sides, baseVal });
    const text = formatDiceRoll(sides, baseVal, parsedDiceModifier);
    if (diceAutoSend) {
      void sendDiceResult(text, true);
    }
  };

  const handleResolveLog = async (log: LogEntry) => {
    const draft = resolveDrafts[log.id];
    const resultText = (draft?.result || '').trim();
    if (!resultText) {
      onNotify('error', '请先填写主神判定结果');
      return;
    }
    const isPublic = draft?.isPublic ?? !log.is_secret_action;
    const { error } = await supabase
      .from('logs')
      .update({
        gm_result: resultText,
        is_public_result: isPublic,
        status: 'resolved',
      })
      .eq('id', log.id);

    if (error) {
      onNotify('error', `结算失败：${error.message}`);
      return;
    }

    setResolveDrafts((prev) => {
      const copy = { ...prev };
      delete copy[log.id];
      return copy;
    });
    onNotify('success', `已结算「${log.player_name}」的行动`);
    await loadAll();
  };

  const isPendingSelected = (log: LogEntry) =>
    unifiedSelectionMap[log.id] ?? !log.is_secret_action;

  const selectedPendingLogs = pendingLogs.filter(isPendingSelected);

  const handleUnifiedResolve = async () => {
    const text = unifiedResult.trim();
    if (!text) {
      onNotify('error', '请先填写统一判定内容');
      return;
    }
    if (submittingUnified) return;

    setSubmittingUnified(true);
    try {
      const targetLogs = pendingLogs.filter(isPendingSelected);
      const actionSummary = targetLogs
        .map((l) =>
          l.is_secret_action
            ? `${l.player_name}：（暗中行动）`
            : `${l.player_name}：${l.action_text}`
        )
        .join('\n');

      // Insert exactly ONE unified judgment entry visible on everyone's public channel
      const { error: insertError } = await supabase.from('logs').insert([
        {
          player_name: UNIFIED_JUDGMENT_NAME,
          action_text: actionSummary,
          gm_result: text,
          is_secret_action: false,
          is_public_result: true,
          status: 'resolved',
        },
      ]);

      if (insertError) {
        onNotify('error', `发布统一判定失败：${insertError.message}`);
        return;
      }

      // Mark included pending actions as resolved without duplicating them on public channel
      if (targetLogs.length > 0) {
        const ids = targetLogs.map((l) => l.id);
        const { error: updateError } = await supabase
          .from('logs')
          .update({
            gm_result: UNIFIED_SETTLED_MARKER,
            is_public_result: false,
            status: 'resolved',
          })
          .in('id', ids);

        if (updateError) {
          onNotify('error', `已发布统一判定，但部分行动状态更新失败：${updateError.message}`);
        }

        setResolveDrafts((prev) => {
          const copy = { ...prev };
          ids.forEach((id) => delete copy[id]);
          return copy;
        });
        setUnifiedSelectionMap((prev) => {
          const copy = { ...prev };
          ids.forEach((id) => delete copy[id]);
          return copy;
        });
      }

      setUnifiedResult('');
      onNotify(
        'success',
        targetLogs.length > 0
          ? `已发布 1 条全员统一判定，并结算所选 ${targetLogs.length} 条待判定行动`
          : '已发布 1 条全员统一判定至副本公共频道'
      );
      await loadAll();
    } finally {
      setSubmittingUnified(false);
    }
  };

  const handlePublishWorldEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = worldNews.trim();
    if (!text) {
      onNotify('error', '请输入主神通告内容');
      return;
    }
    setSendingNews(true);
    try {
      const { error } = await supabase.from('logs').insert([
        {
          player_name: '【主神公告】',
          action_text: text,
          gm_result: text,
          is_secret_action: false,
          is_public_result: true,
          status: 'resolved',
        },
      ]);
      if (error) {
        onNotify('error', `发送通告失败：${error.message}`);
        return;
      }
      setWorldNews('');
      onNotify('success', '主神通告已实时广播给所有轮回者');
      await loadAll();
    } finally {
      setSendingNews(false);
    }
  };

  const requestClearPublicChannel = (scope: 'all' | 'announcements') => {
    const isAll = scope === 'all';
    onConfirm({
      title: isAll
        ? '清除玩家端副本公共频道与主神通告'
        : '仅清除主神通告与公开骰子',
      description: isAll
        ? '此操作将立即清空所有轮回者端的「副本公共频道与主神通告」列表（包括历史主神公告、公开掷骰与已公开的行动记录），同时保留每位轮回者右侧的个人行动记录。确定执行吗？'
        : '此操作将清除所有轮回者端公共频道中的历史主神通告与公开掷骰，保留玩家们的公开行动记录。确定执行吗？',
      confirmLabel: isAll ? '确认全部清除' : '确认清除通告',
      danger: true,
      onConfirm: async () => {
        setClearingPublic(true);
        try {
          const { error } = await clearPublicChannel(scope);
          if (error) {
            onNotify('error', `清除失败：${error}`);
            return;
          }
          onNotify(
            'success',
            isAll
              ? '已清除所有玩家端的副本公共频道与主神通告'
              : '已清除所有玩家端的主神通告与公开骰子'
          );
          await loadAll();
        } finally {
          setClearingPublic(false);
        }
      },
    });
  };

  const handleHideSingleLog = async (logId: number) => {
    const { error } = await hideSinglePublicLog(logId);
    if (error) {
      onNotify('error', `移除记录失败：${error}`);
      return;
    }
    onNotify('success', '已从玩家端公共频道移除该条记录');
    await loadAll();
  };

  const handleBatchAddStat = async (e: React.FormEvent) => {
    e.preventDefault();
    const key = batchKey.trim();
    const val = batchVal.trim();
    if (!key) {
      onNotify('error', '请填写需要追加的属性名');
      return;
    }
    if (!players.length) {
      onNotify('error', '当前小队暂无轮回者');
      return;
    }
    for (const p of players) {
      const list = normalizeStats(p.stats, p.hp);
      const existingSkills = normalizeSkills(p.stats);
      const existing = list.find((x) => x.k === key);
      if (existing) existing.v = val;
      else list.push({ k: key, v: val });
      await supabase
        .from('players')
        .update({ stats: packStatsAndSkills(list, existingSkills) })
        .eq('id', p.id);
    }
    setBatchKey('');
    setBatchVal('');
    onNotify('success', `已为全体 ${players.length} 名轮回者追加属性「${key}」`);
    await loadAll();
  };

  const handleCreatePlayer = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = newName.trim();
    const passcode = newCode.trim();
    if (!name || !passcode) {
      onNotify('error', '请填写轮回者姓名与专属编号');
      return;
    }
    const { error } = await supabase.from('players').insert([
      {
        name,
        passcode,
        public_status: '',
        inventory: '',
        stats: PLAYER_PRESETS[newPreset].stats,
      },
    ]);
    if (error) {
      onNotify('error', `招募失败（可能是姓名或编号重复）：${error.message}`);
      return;
    }
    setNewName('');
    setNewCode('');
    onNotify('success', `轮回者「${name}」已加入小队`);
    await loadAll();
  };

  const requestDeletePlayer = (player: Player) => {
    onConfirm({
      title: `抹杀轮回者「${player.name}」`,
      description: `确认永久删除轮回者「${player.name}」（编号 ${player.passcode}）吗？此操作不可撤销。`,
      confirmLabel: '确认抹杀',
      danger: true,
      onConfirm: async () => {
        const { error } = await supabase
          .from('players')
          .delete()
          .eq('id', player.id);
        if (error) {
          onNotify('error', `删除失败：${error.message}`);
          return;
        }
        onNotify('success', `已移除轮回者「${player.name}」`);
        await loadAll();
      },
    });
  };

  const requestUpgradeAll = () => {
    if (!players.length) {
      onNotify('error', '目前还没有轮回者');
      return;
    }
    onConfirm({
      title: '切换为无限流标准属性面板',
      description:
        '将把小队内所有现有角色的属性更新为无限流标准面板（会保留已有的生命值、体魄、速度、精神力等数值）。确认执行吗？',
      confirmLabel: '确认切换',
      danger: false,
      onConfirm: async () => {
        for (const p of players) {
          const curList = normalizeStats(p.stats, p.hp);
          const existingSkills = normalizeSkills(p.stats);
          const curMap = Object.fromEntries(curList.map((x) => [x.k, x.v]));
          const nextStats = [
            { k: '生命值', v: curMap['生命值'] || `${p.hp ?? 100}%` },
            { k: '体魄', v: curMap['体魄'] || '10' },
            { k: '速度', v: curMap['速度'] || '10' },
            { k: '精神力', v: curMap['精神力'] || '10' },
            { k: '基因锁', v: curMap['基因锁'] || '未开启' },
            { k: '传承', v: curMap['传承'] || '无' },
            {
              k: '血统',
              v:
                curMap['血统'] ||
                (curMap['血统 / 强化'] && curMap['血统 / 强化'] !== '普通人类'
                  ? curMap['血统 / 强化']
                  : '人类（0%）'),
            },
            { k: '奖励点数', v: curMap['奖励点数'] || '1000 点' },
            { k: '支线剧情', v: curMap['支线剧情'] || '无' },
          ];
          await supabase
            .from('players')
            .update({ stats: packStatsAndSkills(nextStats, existingSkills) })
            .eq('id', p.id);
        }
        onNotify('success', '已全部切换为无限流属性面板并实时同步');
        await loadAll();
      },
    });
  };

  const handleCopyLink = async (passcode: string) => {
    const url = `${window.location.origin}${window.location.pathname}?code=${encodeURIComponent(passcode)}`;
    try {
      await navigator.clipboard.writeText(url);
      onNotify('success', `专属免密链接已复制：\n${url}`);
    } catch {
      onNotify('info', `请复制此专属链接：\n${url}`);
    }
  };

  // GM Login Screen
  if (!authed) {
    return (
      <div className="max-w-md mx-auto mt-16 px-4">
        <div className="bg-white border border-slate-200 rounded-xl p-8">
          <div className="w-11 h-11 rounded-lg bg-slate-900 text-white flex items-center justify-center mb-5">
            <KeyRound className="w-5 h-5" />
          </div>
          <h1 className="text-xl font-bold text-slate-900">主神核心控制台</h1>
          <p className="mt-1.5 text-sm text-slate-500">
            主神 / GM 专属后台，请输入权限密码接入。
          </p>

          <form className="mt-6 space-y-4" onSubmit={handleLogin}>
            <div>
              <label
                htmlFor="gm-pwd-input"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                主神权限密码
              </label>
              <input
                id="gm-pwd-input"
                type="password"
                value={pwdInput}
                onChange={(e) => setPwdInput(e.target.value)}
                placeholder="请输入权限密码"
                autoComplete="current-password"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
              />
            </div>
            {pwdError && (
              <p className="text-sm text-red-600" role="alert">
                {pwdError}
              </p>
            )}
            <button
              type="submit"
              className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg transition-colors cursor-pointer"
            >
              接入主神权限
            </button>
          </form>
        </div>
      </div>
    );
  }

  const navItems: {
    id: GmSection;
    label: string;
    icon: React.ReactNode;
    count?: number;
  }[] = [
    {
      id: 'control',
      label: '总控与行动判定',
      icon: <SlidersHorizontal className="w-4 h-4" />,
      count: pendingLogs.length || undefined,
    },
    {
      id: 'scenario',
      label: '剧本与任务管理',
      icon: <BookOpen className="w-4 h-4" />,
      count: scenario.missions.length || undefined,
    },
    {
      id: 'channel',
      label: '公共频道与通告管理',
      icon: <Globe className="w-4 h-4" />,
      count: visiblePublicLogs.length || undefined,
    },
    {
      id: 'players',
      label: '轮回小队面板',
      icon: <Users className="w-4 h-4" />,
      count: players.length || undefined,
    },
  ];

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-6">
      <div className="grid grid-cols-1 lg:grid-cols-[240px_minmax(0,1fr)] gap-4 sm:gap-6 items-start">
        {/* Sidebar Navigation */}
        <aside className="min-w-0 w-full bg-white border border-slate-200 rounded-xl p-3 lg:sticky lg:top-20">
          <div className="px-2 sm:px-3 py-1.5 sm:py-2 border-b border-slate-100 mb-2 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-sm font-bold text-slate-900">GM 控制台</div>
              <div className="text-xs text-slate-500 mt-0.5 truncate">
                {scenario.title || '未配置当前剧本'}
              </div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="lg:hidden inline-flex items-center gap-1 px-2.5 py-1 text-xs text-slate-600 hover:text-slate-900 bg-slate-50 border border-slate-200 rounded-md cursor-pointer shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              退出
            </button>
          </div>

          <nav className="grid grid-cols-2 gap-1.5 lg:flex lg:flex-col lg:gap-1">
            {navItems.map((item) => {
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className={`flex items-center justify-between gap-1.5 px-2.5 sm:px-3 py-2 sm:py-2.5 text-xs sm:text-sm font-medium rounded-lg transition-colors cursor-pointer min-w-0 lg:w-full text-left ${
                    active
                      ? 'bg-sky-50 text-sky-800 border border-sky-200/70 lg:border-transparent'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 border border-transparent'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5 sm:gap-2.5 min-w-0">
                    <span className="shrink-0">{item.icon}</span>
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.count !== undefined && (
                    <span
                      className={`text-xs font-mono tabular-nums shrink-0 ${
                        active ? 'text-sky-700 font-semibold' : 'text-slate-400'
                      }`}
                    >
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="mt-3 pt-3 border-t border-slate-100 px-1 hidden lg:block">
            <button
              type="button"
              onClick={handleLogout}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              退出 GM 登录
            </button>
          </div>
        </aside>

        {/* Main Workspace */}
        <div className="min-w-0 w-full space-y-4 sm:space-y-6">
          {/* SECTION 1: CONTROL & RESOLUTION */}
          {section === 'control' && (
            <>
              {/* Dice Roller Panel */}
              <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <Dices className="w-4 h-4 text-sky-600" />
                    <h2 className="text-sm font-semibold text-slate-900">
                      主神掷骰与实时播报
                    </h2>
                  </div>
                  <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={diceAutoSend}
                      onChange={(e) => {
                        const next = e.target.checked;
                        setDiceAutoSend(next);
                        localStorage.setItem('rpg_gm_dice_auto_send', String(next));
                      }}
                      className="w-3.5 h-3.5 rounded border-slate-300 text-sky-600"
                    />
                    掷骰后自动发送
                  </label>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2.5">
                  <div className="flex items-center gap-1.5">
                    {[100, 20, 6].map((sides) => (
                      <button
                        key={sides}
                        type="button"
                        onClick={() => rollDice(sides)}
                        className="px-3 py-2 text-xs font-semibold font-mono text-slate-800 bg-slate-50 hover:bg-slate-100 border border-slate-300 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                      >
                        1D{sides}
                      </button>
                    ))}
                  </div>

                  {/* Dice Modifier (+ / -) */}
                  <div className="inline-flex items-center border border-slate-300 rounded-lg bg-white overflow-hidden shrink-0">
                    <span className="px-2 py-2 text-xs text-slate-500 bg-slate-50 border-r border-slate-200 select-none whitespace-nowrap">
                      加减值
                    </span>
                    <button
                      type="button"
                      onClick={() => adjustDiceModifier(-1)}
                      aria-label="减值"
                      className="px-2.5 py-2 text-xs font-mono font-bold text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                    >
                      −
                    </button>
                    <input
                      type="text"
                      inputMode="numeric"
                      aria-label="骰子加减修正值"
                      value={diceModifier}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (/^[+-]?\d*$/.test(val)) {
                          setDiceModifier(val);
                        }
                      }}
                      onBlur={() => {
                        const n = parseDiceModifier(diceModifier);
                        setDiceModifier(n > 0 ? `+${n}` : String(n));
                      }}
                      placeholder="0"
                      className={`w-14 py-2 text-center text-xs font-mono font-semibold tabular-nums bg-white focus:outline-none ${
                        parsedDiceModifier > 0
                          ? 'text-emerald-700'
                          : parsedDiceModifier < 0
                            ? 'text-red-700'
                            : 'text-slate-700'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => adjustDiceModifier(1)}
                      aria-label="加值"
                      className="px-2.5 py-2 text-xs font-mono font-bold text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                    >
                      +
                    </button>
                    {parsedDiceModifier !== 0 && (
                      <button
                        type="button"
                        onClick={() => setDiceModifier('0')}
                        title="重置修正值为 0"
                        className="px-2 py-2 text-xs text-slate-400 hover:text-slate-700 hover:bg-slate-50 border-l border-slate-200 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        归零
                      </button>
                    )}
                  </div>

                  <div className="w-full sm:w-auto px-3.5 py-2 text-xs font-semibold font-mono text-sky-800 bg-sky-50 border border-sky-200 rounded-lg sm:min-w-[150px] text-center tabular-nums break-words">
                    {lastDiceText || '骰子待命'}
                  </div>

                  <input
                    type="text"
                    value={diceReason}
                    onChange={(e) => setDiceReason(e.target.value)}
                    placeholder="备注（如：侦查检定 / 闪避判定）"
                    className="w-full sm:w-auto sm:flex-1 min-w-0 px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-sky-600"
                  />

                  <select
                    aria-label="骰子播报对象"
                    value={diceTarget}
                    onChange={(e) => setDiceTarget(e.target.value)}
                    className="w-full sm:w-auto max-w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:border-sky-600"
                  >
                    <option value="ALL">播报给：全员公开</option>
                    {players.map((p) => (
                      <option key={p.id} value={p.name}>
                        暗骰仅发送给：{p.name}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() => void sendDiceResult()}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Send className="w-3.5 h-3.5" />
                    发送结果
                  </button>
                </div>
              </section>

              {/* Current Scenario Quick Summary Strip */}
              <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 sm:gap-4">
                <div className="min-w-0">
                  <div className="text-xs text-slate-500">当前同步剧本</div>
                  <div className="mt-0.5 text-base font-bold text-slate-900 break-words">
                    {scenario.title || '尚未设置剧本信息'}
                  </div>
                  <div className="mt-1 text-xs text-slate-500 tabular-nums">
                    进行中任务 {scenario.missions.filter((m) => m.status === 'active').length} 项
                    <span className="mx-1.5 text-slate-300">·</span>
                    总任务 {scenario.missions.length} 项
                    {scenario.timeLimit && (
                      <>
                        <span className="mx-1.5 text-slate-300">·</span>
                        时限：{scenario.timeLimit}
                      </>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSection('scenario')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-sky-700 bg-sky-50 border border-sky-200 hover:bg-sky-100 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  编辑剧本与任务
                </button>
              </section>

              {/* Broadcast Announcement + Clear Public Channel */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 sm:gap-6 items-stretch">
                {/* Publish Main God Announcement */}
                <section className="min-w-0 xl:col-span-7 bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <Megaphone className="w-4 h-4 text-red-600" />
                      <h2 className="text-sm font-semibold text-slate-900">
                        发布主神任务 / 副本通告
                      </h2>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      发布后将立即置顶推送至所有轮回者的「副本公共频道与主神通告」
                    </p>
                  </div>
                  <form
                    onSubmit={handlePublishWorldEvent}
                    className="mt-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
                  >
                    <input
                      type="text"
                      value={worldNews}
                      onChange={(e) => setWorldNews(e.target.value)}
                      placeholder="如：主线任务发布！存活 72 小时，失败抹杀！"
                      className="w-full sm:flex-1 min-w-0 px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-red-500"
                    />
                    <button
                      type="submit"
                      disabled={sendingNews}
                      className="w-full sm:w-auto px-4 py-2 text-sm font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-60 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      {sendingNews ? '发送中...' : '全队广播'}
                    </button>
                  </form>
                </section>

                {/* Clear Player Public Channel & Announcements */}
                <section className="min-w-0 xl:col-span-5 bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Eraser className="w-4 h-4 text-red-600" />
                        <h2 className="text-sm font-semibold text-slate-900">
                          清除玩家端公共频道与通告
                        </h2>
                      </div>
                      <span className="text-xs font-mono text-slate-500 tabular-nums">
                        当前 {visiblePublicLogs.length} 条
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      切换新副本或清屏时，一键清除玩家端公共频道与主神通告（保留玩家个人记录）
                    </p>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={clearingPublic}
                      onClick={() => requestClearPublicChannel('all')}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-60 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      全部清除
                    </button>
                    <button
                      type="button"
                      disabled={clearingPublic}
                      onClick={() => requestClearPublicChannel('announcements')}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 disabled:opacity-60 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                    >
                      仅清通告与骰子
                    </button>
                    <button
                      type="button"
                      onClick={() => setSection('channel')}
                      className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                    >
                      逐条管理
                    </button>
                  </div>
                </section>
              </div>

              {/* Pending Actions Queue & Unified Judgment */}
              <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
                  <h2 className="text-base font-semibold text-slate-900">
                    待判定的轮回者行动与统一判定
                  </h2>
                  <span className="text-xs text-slate-500 tabular-nums">
                    {pendingLogs.length} 条待结算
                  </span>
                </div>

                {/* Unified Judgment Box (Always 1 single public entry) */}
                <div className="mt-4 p-3.5 sm:p-4 rounded-lg bg-indigo-50/60 border border-indigo-200">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Scale className="w-4 h-4 text-indigo-700 shrink-0" />
                      <h3 className="text-sm font-semibold text-indigo-950">
                        统一判定（全员公屏仅生成 1 条）
                      </h3>
                    </div>
                    {pendingLogs.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="text-indigo-800 font-mono tabular-nums">
                          已纳入 {selectedPendingLogs.length} / {pendingLogs.length} 条
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const next: Record<number, boolean> = {};
                            pendingLogs.forEach((l) => {
                              next[l.id] = !l.is_secret_action;
                            });
                            setUnifiedSelectionMap(next);
                          }}
                          className="text-indigo-700 hover:underline cursor-pointer"
                        >
                          仅选公开
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const next: Record<number, boolean> = {};
                            pendingLogs.forEach((l) => {
                              next[l.id] = true;
                            });
                            setUnifiedSelectionMap(next);
                          }}
                          className="text-indigo-700 hover:underline cursor-pointer"
                        >
                          全选
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const next: Record<number, boolean> = {};
                            pendingLogs.forEach((l) => {
                              next[l.id] = false;
                            });
                            setUnifiedSelectionMap(next);
                          }}
                          className="text-slate-500 hover:underline cursor-pointer"
                        >
                          清空勾选
                        </button>
                      </div>
                    )}
                  </div>

                  <p className="mt-1 text-xs text-indigo-900/75 leading-relaxed">
                    勾选下方需要合并结算的行动后提交，公屏仅显示 1 条主神统一判定，不会重复生成多条记录（未勾选任何行动时也可直接发布公屏判定）。
                  </p>

                  <textarea
                    rows={3}
                    value={unifiedResult}
                    onChange={(e) => setUnifiedResult(e.target.value)}
                    placeholder="输入本回合全员统一判定内容（自动缓存，切换页面不清空）..."
                    className="mt-3 w-full px-3 py-2 text-sm bg-white border border-indigo-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-indigo-500 resize-y"
                  />

                  <div className="mt-3 flex justify-end">
                    <button
                      type="button"
                      disabled={submittingUnified}
                      onClick={() => void handleUnifiedResolve()}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Scale className="w-3.5 h-3.5" />
                      {submittingUnified
                        ? '发布中...'
                        : selectedPendingLogs.length > 0
                          ? `发布统一判定并结算所选 (${selectedPendingLogs.length})`
                          : '直接发布统一判定至公屏'}
                    </button>
                  </div>
                </div>

                {loading ? (
                  <p className="py-8 text-center text-sm text-slate-400">正在同步行动队列...</p>
                ) : pendingLogs.length === 0 ? (
                  <p className="py-6 text-center text-sm text-slate-400">
                    目前没有待判定的轮回者行动
                  </p>
                ) : (
                  <div className="mt-4 space-y-4">
                    {pendingLogs.map((log) => {
                      const draft = resolveDrafts[log.id] ?? {
                        result: '',
                        isPublic: !log.is_secret_action,
                      };
                      const checkedForUnified = isPendingSelected(log);
                      return (
                        <div
                          key={log.id}
                          className={`p-3.5 sm:p-4 rounded-lg border transition-colors min-w-0 ${
                            checkedForUnified
                              ? 'bg-indigo-50/25 border-indigo-200'
                              : 'bg-slate-50 border-slate-200'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 text-xs">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
                              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none text-indigo-700 font-medium whitespace-nowrap">
                                <input
                                  type="checkbox"
                                  checked={checkedForUnified}
                                  onChange={(e) =>
                                    setUnifiedSelectionMap((prev) => ({
                                      ...prev,
                                      [log.id]: e.target.checked,
                                    }))
                                  }
                                  className="w-4 h-4 rounded border-slate-300 text-indigo-600"
                                />
                                纳入统一判定
                              </label>
                              <span className="text-slate-300" aria-hidden="true">
                                ·
                              </span>
                              <strong className="text-sm text-slate-900 break-words">
                                {log.player_name}
                              </strong>
                              <span className="text-slate-300" aria-hidden="true">
                                ·
                              </span>
                              <span
                                className={
                                  log.is_secret_action
                                    ? 'font-medium text-purple-700 whitespace-nowrap'
                                    : 'font-medium text-emerald-700 whitespace-nowrap'
                                }
                              >
                                {log.is_secret_action ? '暗中行动' : '公开行动'}
                              </span>
                            </div>
                            <span className="text-slate-400 font-mono whitespace-nowrap">
                              {formatTime(log.created_at)}
                            </span>
                          </div>

                          <div className="mt-2.5 p-3 rounded-md bg-white border border-slate-200/80 text-sm text-slate-900 whitespace-pre-wrap break-words [overflow-wrap:anywhere] leading-relaxed">
                            <span className="text-xs font-semibold text-slate-500 block mb-1">
                              申报行动
                            </span>
                            {log.action_text}
                          </div>

                          <textarea
                            rows={2}
                            value={draft.result}
                            onChange={(e) =>
                              setResolveDrafts((prev) => ({
                                ...prev,
                                [log.id]: { ...draft, result: e.target.value },
                              }))
                            }
                            placeholder="输入主神判定结果（如：触发D级支线剧情，奖励1000点 / 受到轻伤生命值-15%）..."
                            className="mt-3 w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-sky-600 resize-y"
                          />

                          <div className="mt-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                            <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                              <input
                                type="checkbox"
                                checked={draft.isPublic}
                                onChange={(e) =>
                                  setResolveDrafts((prev) => ({
                                    ...prev,
                                    [log.id]: { ...draft, isPublic: e.target.checked },
                                  }))
                                }
                                className="w-4 h-4 rounded border-slate-300 text-sky-600"
                              />
                              判定结果公开至副本频道
                            </label>

                            <button
                              type="button"
                              onClick={() => void handleResolveLog(log)}
                              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 sm:py-1.5 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                            >
                              <Check className="w-3.5 h-3.5" />
                              确认结算
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </>
          )}

          {/* SECTION 2: SCENARIO & MISSIONS MANAGEMENT */}
          {section === 'scenario' && (
            <GmScenarioManager
              scenario={scenario}
              onScenarioSaved={(next) => setScenario(next)}
              onNotify={onNotify}
            />
          )}

          {/* SECTION 3: PUBLIC CHANNEL & ANNOUNCEMENTS MANAGEMENT */}
          {section === 'channel' && (
            <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3 sm:gap-4 pb-4 border-b border-slate-200">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    玩家端「副本公共频道与主神通告」实时内容
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    当前共展示 {visiblePublicLogs.length} 条记录
                    {clearState.updatedAt
                      ? ` · 上次清屏时间 ${formatTime(clearState.updatedAt)}`
                      : ''}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                  <button
                    type="button"
                    disabled={clearingPublic}
                    onClick={() => requestClearPublicChannel('announcements')}
                    className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 disabled:opacity-60 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Eraser className="w-3.5 h-3.5" />
                    仅清通告与骰子
                  </button>
                  <button
                    type="button"
                    disabled={clearingPublic}
                    onClick={() => requestClearPublicChannel('all')}
                    className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-60 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    全部清除
                  </button>
                </div>
              </div>

              {visiblePublicLogs.length === 0 ? (
                <div className="py-12 text-center">
                  <ShieldCheck className="w-8 h-8 text-emerald-600 mx-auto mb-2" />
                  <p className="text-sm font-medium text-slate-700">
                    玩家端副本公共频道与主神通告当前为空
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    新发布的主神通告、公开骰子或公开行动判定将在此处实时出现
                  </p>
                </div>
              ) : (
                <div className="mt-2 divide-y divide-slate-100">
                  {visiblePublicLogs.map((log) => {
                    const isAnnouncement =
                      log.player_name === '【主神公告】' ||
                      log.player_name === '【大陆公告】';
                    const isDice = log.player_name === '【主神骰子】';
                    const isUnified = log.player_name === UNIFIED_JUDGMENT_NAME;

                    return (
                      <div key={log.id} className="py-3.5 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs min-w-0">
                            {isAnnouncement ? (
                              <span className="inline-flex items-center gap-1 font-semibold text-red-700">
                                <AlertTriangle className="w-3.5 h-3.5" />
                                主神通告
                              </span>
                            ) : isDice ? (
                              <span className="inline-flex items-center gap-1 font-semibold text-sky-700">
                                <Dices className="w-3.5 h-3.5" />
                                公开掷骰
                              </span>
                            ) : isUnified ? (
                              <span className="inline-flex items-center gap-1 font-semibold text-indigo-700">
                                <Scale className="w-3.5 h-3.5" />
                                主神统一判定
                              </span>
                            ) : (
                              <strong className="text-sm text-slate-900 break-words">
                                {log.player_name}
                              </strong>
                            )}
                            <span className="text-slate-300" aria-hidden="true">
                              ·
                            </span>
                            <span className="text-slate-400 font-mono">
                              #{log.id} · {formatTime(log.created_at)}
                            </span>
                          </div>

                          <button
                            type="button"
                            onClick={() => void handleHideSingleLog(log.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-600 hover:text-red-700 hover:bg-red-50 border border-slate-200 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            移除
                          </button>
                        </div>

                        <div className="text-sm text-slate-800 whitespace-pre-wrap break-words [overflow-wrap:anywhere] leading-relaxed">
                          {isAnnouncement || isDice
                            ? log.gm_result || log.action_text
                            : isUnified
                              ? log.gm_result || log.action_text
                              : !log.is_secret_action
                                ? `行动：${log.action_text}`
                                : '（暗中行动）'}
                        </div>

                        {isUnified && log.action_text && (
                          <div className="text-xs text-slate-600 bg-indigo-50/50 border border-indigo-100 rounded-md px-3 py-2 whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                            纳入行动：{'\n'}{log.action_text}
                          </div>
                        )}

                        {!isAnnouncement && !isDice && !isUnified && log.gm_result && (
                          <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200/80 rounded-md px-3 py-2 whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                            主神判定：{log.gm_result}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* SECTION 4: PLAYERS MANAGEMENT */}
          {section === 'players' && (
            <>
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 sm:gap-6">
                {/* Recruit Player */}
                <section className="min-w-0 bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
                  <h2 className="text-sm font-semibold text-slate-900">
                    招募新轮回者（自动填入无限流属性）
                  </h2>
                  <form
                    onSubmit={handleCreatePlayer}
                    className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5"
                  >
                    <input
                      type="text"
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      placeholder="轮回者代号 / 姓名"
                      className="w-full min-w-0 px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-sky-600"
                    />
                    <input
                      type="text"
                      value={newCode}
                      onChange={(e) => setNewCode(e.target.value)}
                      placeholder="专属编号（如：3333）"
                      className="w-full min-w-0 px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-sky-600"
                    />
                    <select
                      value={newPreset}
                      onChange={(e) => setNewPreset(e.target.value as PlayerPresetKey)}
                      className="w-full min-w-0 px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:border-sky-600"
                    >
                      {(Object.keys(PLAYER_PRESETS) as PlayerPresetKey[]).map((key) => (
                        <option key={key} value={key}>
                          {PLAYER_PRESETS[key].label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="submit"
                      className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      加入小队
                    </button>
                  </form>
                </section>

                {/* Batch Add Stat */}
                <section className="min-w-0 bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
                  <h2 className="text-sm font-semibold text-slate-900">
                    给全体轮回者批量追加 / 更新属性
                  </h2>
                  <form
                    onSubmit={handleBatchAddStat}
                    className="mt-3 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
                  >
                    <input
                      type="text"
                      value={batchKey}
                      onChange={(e) => setBatchKey(e.target.value)}
                      placeholder="属性名（如：污染度 / 恐怖片倒计时）"
                      className="w-full sm:flex-1 min-w-0 px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-sky-600"
                    />
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={batchVal}
                        onChange={(e) => setBatchVal(e.target.value)}
                        placeholder="初始值"
                        className="flex-1 sm:w-28 min-w-0 px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-sky-600"
                      />
                      <button
                        type="submit"
                        className="px-4 py-2 text-sm font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        全体添加
                      </button>
                    </div>
                  </form>

                  <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
                    <span className="text-xs text-slate-500">
                      一键将旧面板统一转换为标准无限流属性结构
                    </span>
                    <button
                      type="button"
                      onClick={requestUpgradeAll}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Zap className="w-3.5 h-3.5" />
                      全员切换标准面板
                    </button>
                  </div>
                </section>
              </div>

              {/* Player Cards Grid */}
              <section className="space-y-4">
                <div className="flex items-center justify-between px-1">
                  <h2 className="text-base font-semibold text-slate-900">
                    轮回小队与动态属性面板
                  </h2>
                  <span className="text-xs text-slate-500 tabular-nums">
                    共 {players.length} 名成员
                  </span>
                </div>

                {players.length === 0 ? (
                  <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-400">
                    小队暂无成员，请在上方招募新轮回者。
                  </div>
                ) : (
                  <div className="grid md:grid-cols-2 gap-5">
                    {players.map((p) => (
                      <GmPlayerCard
                        key={p.id}
                        player={p}
                        onUpdated={() => void loadAll()}
                        onRequestDelete={requestDeletePlayer}
                        onCopyLink={(code) => void handleCopyLink(code)}
                        onNotify={onNotify}
                      />
                    ))}
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
