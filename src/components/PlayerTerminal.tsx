import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  EyeOff,
  LogOut,
  Package,
  MapPin,
  Lock,
  Send,
  Globe,
  Shield,
  Dices,
  AlertTriangle,
  LayoutGrid,
  User,
  Zap,
  Scale,
} from 'lucide-react';
import {
  EMPTY_SCENARIO,
  LogEntry,
  Player,
  PublicClearState,
  ScenarioData,
} from '../types';
import {
  DEFAULT_CLEAR_STATE,
  UNIFIED_JUDGMENT_NAME,
  UNIFIED_SETTLED_MARKER,
  fetchClearState,
  fetchRegularLogs,
  fetchScenario,
  filterPublicLogs,
  formatTime,
  normalizeSkills,
  normalizeStats,
  supabase,
} from '../lib/supabase';
import { ScenarioBriefing } from './ScenarioBriefing';

interface PlayerTerminalProps {
  initialCode?: string | null;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

type PlayerTab = 'overview' | 'scenario' | 'actions';

export function PlayerTerminal({ initialCode, onNotify }: PlayerTerminalProps) {
  const [passcodeInput, setPasscodeInput] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);

  const [currentPlayer, setCurrentPlayer] = useState<Player | null>(null);
  const [activeTab, setActiveTab] = useState<PlayerTab>('overview');

  const [scenario, setScenario] = useState<ScenarioData>(EMPTY_SCENARIO);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [clearState, setClearState] = useState<PublicClearState>(DEFAULT_CLEAR_STATE);
  const [loadingData, setLoadingData] = useState(false);

  const [actionText, setActionText] = useState('');
  const [isSecretAction, setIsSecretAction] = useState(false);
  const [submittingAction, setSubmittingAction] = useState(false);

  const getActionDraftKey = (playerId: number) =>
    `rpg_player_action_draft_${playerId}`;

  const persistActionDraft = useCallback(
    (playerId: number, text: string, isSecret: boolean) => {
      try {
        if (!text && !isSecret) {
          localStorage.removeItem(getActionDraftKey(playerId));
        } else {
          localStorage.setItem(
            getActionDraftKey(playerId),
            JSON.stringify({ text, isSecret })
          );
        }
      } catch {
        // Ignore storage errors
      }
    },
    []
  );

  // Restore cached action draft whenever logged-in player changes
  useEffect(() => {
    if (!currentPlayer) {
      setActionText('');
      setIsSecretAction(false);
      return;
    }
    try {
      const raw = localStorage.getItem(getActionDraftKey(currentPlayer.id));
      if (raw) {
        const parsed = JSON.parse(raw) as { text?: string; isSecret?: boolean };
        setActionText(typeof parsed.text === 'string' ? parsed.text : '');
        setIsSecretAction(Boolean(parsed.isSecret));
      } else {
        setActionText('');
        setIsSecretAction(false);
      }
    } catch {
      setActionText('');
      setIsSecretAction(false);
    }
  }, [currentPlayer?.id]);

  const loadSyncData = useCallback(async (playerId?: number) => {
    const tasks: [
      Promise<LogEntry[]>,
      Promise<ScenarioData>,
      Promise<{ rowId: number | null; state: PublicClearState }>,
    ] = [fetchRegularLogs(80), fetchScenario(), fetchClearState()];

    const [fetchedLogs, fetchedScenario, fetchedClear] = await Promise.all(tasks);
    setLogs(fetchedLogs);
    setScenario(fetchedScenario);
    setClearState(fetchedClear.state);

    if (playerId !== undefined) {
      const { data: latestPlayer, error } = await supabase
        .from('players')
        .select('*')
        .eq('id', playerId)
        .maybeSingle();

      if (!error) {
        if (latestPlayer) {
          setCurrentPlayer(latestPlayer as Player);
        } else {
          localStorage.removeItem('rpg_passcode');
          setCurrentPlayer(null);
          onNotify('error', '该轮回者记录已被主神移除，已断开连接');
        }
      }
    }
  }, [onNotify]);

  const performLogin = useCallback(
    async (rawCode: string, silentError = false) => {
      const code = rawCode.trim();
      if (!code) {
        if (!silentError) setLoginError('请输入轮回者专属编号');
        return;
      }
      setLoggingIn(true);
      setLoginError('');
      try {
        const { data, error } = await supabase
          .from('players')
          .select('*')
          .eq('passcode', code)
          .single();

        if (error || !data) {
          localStorage.removeItem('rpg_passcode');
          if (!silentError) {
            setLoginError('编号无效，主神空间未检索到该轮回者');
          }
          return;
        }

        localStorage.setItem('rpg_passcode', code);
        setCurrentPlayer(data as Player);
        setLoadingData(true);
        await loadSyncData();
        setLoadingData(false);
      } finally {
        setLoggingIn(false);
      }
    },
    [loadSyncData]
  );

  // Auto login via URL ?code=... or localStorage
  useEffect(() => {
    const saved = localStorage.getItem('rpg_passcode');
    if (initialCode) {
      performLogin(initialCode, false);
    } else if (saved) {
      performLogin(saved, true);
    }
  }, [initialCode, performLogin]);

  // Realtime subscriptions when logged in
  useEffect(() => {
    if (!currentPlayer) return;

    const channel = supabase
      .channel(`player-sync-${currentPlayer.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'logs' },
        () => {
          void loadSyncData();
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'players',
          filter: `id=eq.${currentPlayer.id}`,
        },
        (payload) => {
          setCurrentPlayer(payload.new as Player);
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'DELETE',
          schema: 'public',
          table: 'players',
          filter: `id=eq.${currentPlayer.id}`,
        },
        () => {
          localStorage.removeItem('rpg_passcode');
          setCurrentPlayer(null);
          onNotify('error', '该轮回者记录已被主神移除，已断开连接');
        }
      )
      .subscribe();

    const playerId = currentPlayer.id;

    const timer = window.setInterval(() => {
      if (!document.hidden) {
        void loadSyncData(playerId);
      }
    }, 30_000);

    const handleVisibilityOrFocus = () => {
      if (!document.hidden) {
        void loadSyncData(playerId);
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
  }, [currentPlayer?.id, loadSyncData, onNotify]);

  const handleLogout = () => {
    localStorage.removeItem('rpg_passcode');
    setCurrentPlayer(null);
    setPasscodeInput('');
    setLoginError('');
    if (window.location.search.includes('code=')) {
      const url = new URL(window.location.href);
      url.searchParams.delete('code');
      window.history.replaceState({}, '', url.pathname + url.search);
    }
  };

  const handleSubmitAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPlayer) return;
    const text = actionText.trim();
    if (!text) {
      onNotify('error', '请先输入本回合行动内容');
      return;
    }

    setSubmittingAction(true);
    try {
      const { error } = await supabase.from('logs').insert([
        {
          player_name: currentPlayer.name,
          action_text: text,
          is_secret_action: isSecretAction,
          status: 'pending',
        },
      ]);

      if (error) {
        onNotify('error', `提交失败：${error.message}`);
        return;
      }

      setActionText('');
      setIsSecretAction(false);
      localStorage.removeItem(getActionDraftKey(currentPlayer.id));
      onNotify('success', isSecretAction ? '暗中行动已私密提交至主神' : '行动已提交，等待主神判定');
      await loadSyncData();
    } finally {
      setSubmittingAction(false);
    }
  };

  const publicLogs = useMemo(
    () => filterPublicLogs(logs, clearState),
    [logs, clearState]
  );

  const privateLogs = useMemo(() => {
    if (!currentPlayer) return [];
    return logs.filter(
      (l) =>
        l.player_name === currentPlayer.name &&
        (l.is_secret_action ||
          (l.status === 'resolved' &&
            !l.is_public_result &&
            l.gm_result !== UNIFIED_SETTLED_MARKER))
    );
  }, [logs, currentPlayer]);

  const statsList = useMemo(
    () => (currentPlayer ? normalizeStats(currentPlayer.stats, currentPlayer.hp) : []),
    [currentPlayer]
  );

  const skillsList = useMemo(
    () => (currentPlayer ? normalizeSkills(currentPlayer.stats) : []),
    [currentPlayer]
  );

  // Login screen
  if (!currentPlayer) {
    return (
      <div className="max-w-md mx-auto mt-16 px-4">
        <div className="bg-white border border-slate-200 rounded-xl p-8">
          <div className="w-11 h-11 rounded-lg bg-sky-50 border border-sky-200 flex items-center justify-center text-sky-700 mb-5">
            <Shield className="w-5 h-5" />
          </div>
          <h1 className="text-xl font-bold text-slate-900">轮回者腕表终端</h1>
          <p className="mt-1.5 text-sm text-slate-500 leading-relaxed">
            输入主神分配的轮回者专属编号接入当前副本，实时查看剧本档案、任务目标与频道同步。
          </p>

          <form
            className="mt-6 space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              void performLogin(passcodeInput, false);
            }}
          >
            <div>
              <label
                htmlFor="player-passcode"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                轮回者编号 / 暗号
              </label>
              <input
                id="player-passcode"
                type="password"
                value={passcodeInput}
                onChange={(e) => setPasscodeInput(e.target.value)}
                placeholder="请输入轮回者专属编号"
                autoComplete="off"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
              />
            </div>

            {loginError && (
              <p className="text-sm text-red-600" role="alert">
                {loginError}
              </p>
            )}

            <button
              type="submit"
              disabled={loggingIn}
              className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-sky-600 hover:bg-sky-700 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
            >
              {loggingIn ? '正在验证编号...' : '接入副本'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Player identity strip & workspace view switcher */}
      <div className="bg-white border border-slate-200 rounded-xl px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h1 className="text-lg font-bold text-slate-900 truncate">
              轮回者：{currentPlayer.name}
            </h1>
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              编号 {currentPlayer.passcode}
            </span>
            {scenario.title && (
              <>
                <span className="text-slate-300" aria-hidden="true">
                  ·
                </span>
                <span className="text-xs font-medium text-sky-700 truncate">
                  当前副本：{scenario.title}
                </span>
              </>
            )}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            主神腕表已实时连接 · 数据与副本任务同步中
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Interactive View Filter Tabs */}
          <div
            className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg"
            role="tablist"
            aria-label="终端视图切换"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'overview'}
              onClick={() => setActiveTab('overview')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === 'overview'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              综合视图
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'scenario'}
              onClick={() => setActiveTab('scenario')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === 'scenario'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              当前剧本与任务
              {scenario.missions.filter((m) => m.status === 'active').length > 0 && (
                <span className="font-mono text-sky-700">
                  ({scenario.missions.filter((m) => m.status === 'active').length})
                </span>
              )}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'actions'}
              onClick={() => setActiveTab('actions')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === 'actions'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <User className="w-3.5 h-3.5" />
              个人数据与频道
            </button>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            断开连接
          </button>
        </div>
      </div>

      {/* Scenario & Missions Section (Always visible in Overview & dedicated Scenario tab) */}
      {(activeTab === 'overview' || activeTab === 'scenario') && (
        <ScenarioBriefing
          scenario={scenario}
          loading={loadingData}
          compact={activeTab === 'overview'}
          onOpenFullView={() => setActiveTab('scenario')}
        />
      )}

      {/* Personal Stats + Action Submission + Two-Column Logs */}
      {(activeTab === 'overview' || activeTab === 'actions') && (
        <>
          {/* Personal Stats & Character Sheet */}
          <section className="bg-white border border-slate-200 rounded-xl p-6">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200">
              <h2 className="text-base font-semibold text-slate-900">个人强化与身体数据</h2>
              <span className="text-xs text-slate-500 tabular-nums">
                共 {statsList.length} 项属性
              </span>
            </div>

            {statsList.length > 0 ? (
              <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                {statsList.map((stat, idx) => (
                  <div
                    key={`${stat.k}-${idx}`}
                    className="px-3.5 py-2.5 bg-slate-50 border border-slate-200/80 rounded-lg"
                  >
                    <div className="text-xs text-slate-500 truncate">{stat.k}</div>
                    <div className="mt-0.5 text-sm font-semibold text-slate-900 tabular-nums break-words">
                      {stat.v || '—'}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-4 text-sm text-slate-400">暂无强化数据</p>
            )}

            {/* Skills Panel */}
            <div className="mt-5 pt-4 border-t border-slate-100">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                  <Zap className="w-4 h-4 text-sky-600 shrink-0" />
                  <span>技能栏</span>
                </div>
                <span className="text-xs text-slate-500 tabular-nums">
                  共 {skillsList.length} 项技能
                </span>
              </div>

              {skillsList.length > 0 ? (
                <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {skillsList.map((skill, idx) => (
                    <div
                      key={`${skill.name}-${idx}`}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 bg-sky-50/50 border border-sky-200/70 rounded-lg"
                    >
                      <span className="text-sm font-medium text-slate-900 truncate">
                        {skill.name}
                      </span>
                      <span className="text-xs font-semibold font-mono text-sky-800 tabular-nums whitespace-nowrap shrink-0">
                        {skill.level || '—'}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-2.5 text-sm text-slate-400">暂无已习得技能</p>
              )}
            </div>

            <div className="mt-5 pt-4 border-t border-slate-100 grid md:grid-cols-2 gap-4 text-sm">
              <div className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
                <div>
                  <div className="text-xs font-medium text-slate-500">当前位置 / 公开状态</div>
                  <div className="mt-0.5 text-slate-800">
                    {currentPlayer.public_status || '主神广场待命'}
                  </div>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <Package className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
                <div>
                  <div className="text-xs font-medium text-slate-500">储物空间 / 装备道具</div>
                  <div className="mt-0.5 text-slate-800">
                    {currentPlayer.inventory || '空'}
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-4 p-4 rounded-lg bg-purple-50/60 border border-purple-200/80">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-purple-900">
                <Lock className="w-3.5 h-3.5" />
                隐藏支线 / 私人提示（仅你与主神可见）
              </div>
              <div className="mt-1.5 text-sm text-purple-950 whitespace-pre-wrap leading-relaxed">
                {currentPlayer.secret_note || '暂无隐藏提示'}
              </div>
            </div>
          </section>

          {/* Action Submission */}
          <section className="bg-white border border-slate-200 rounded-xl p-6">
            <h2 className="text-base font-semibold text-slate-900 pb-3 border-b border-slate-200">
              提交本回合行动
            </h2>
            <form className="mt-4" onSubmit={handleSubmitAction}>
              <textarea
                rows={3}
                value={actionText}
                onChange={(e) => {
                  const next = e.target.value;
                  setActionText(next);
                  persistActionDraft(currentPlayer.id, next, isSecretAction);
                }}
                placeholder="输入你的行动（如：开启基因锁一阶迎战 / 使用精神力扫描周围 / 暗中触发支线剧情）..."
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600 resize-y"
              />
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={isSecretAction}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setIsSecretAction(next);
                      persistActionDraft(currentPlayer.id, actionText, next);
                    }}
                    className="w-4 h-4 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                  />
                  <EyeOff className="w-4 h-4 text-purple-700" />
                  <span>暗中行动（背刺 / 隐秘探索，其他轮回者不可见）</span>
                </label>

                <button
                  type="submit"
                  disabled={submittingAction}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-sky-600 hover:bg-sky-700 disabled:opacity-60 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Send className="w-4 h-4" />
                  {submittingAction ? '提交中...' : '提交行动'}
                </button>
              </div>
            </form>
          </section>

          {/* Two-Column Logs */}
          <div className="grid lg:grid-cols-2 gap-6 items-start">
            {/* Public Channel & Announcements */}
            <section className="bg-white border border-slate-200 rounded-xl p-6">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200">
                <div className="flex items-center gap-2">
                  <Globe className="w-4 h-4 text-sky-600" />
                  <h2 className="text-base font-semibold text-slate-900">
                    副本公共频道与主神通告
                  </h2>
                </div>
                <span className="text-xs text-slate-500 tabular-nums">
                  {publicLogs.length} 条记录
                </span>
              </div>

              <div className="mt-2 divide-y divide-slate-100">
                {publicLogs.length === 0 ? (
                  <p className="py-8 text-center text-sm text-slate-400">
                    当前副本暂无公共记录或主神通告
                  </p>
                ) : (
                  publicLogs.map((log) => {
                    if (
                      log.player_name === '【主神公告】' ||
                      log.player_name === '【大陆公告】'
                    ) {
                      return (
                        <div key={log.id} className="py-3.5">
                          <div className="p-3.5 rounded-lg bg-red-50/70 border border-red-200">
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="inline-flex items-center gap-1.5 font-semibold text-red-700">
                                <AlertTriangle className="w-3.5 h-3.5" />
                                主神任务 / 副本通告
                              </span>
                              <span className="text-red-600/70 font-mono">
                                {formatTime(log.created_at)}
                              </span>
                            </div>
                            <div className="mt-1.5 text-sm font-medium text-slate-900 whitespace-pre-wrap leading-relaxed">
                              {log.gm_result || log.action_text}
                            </div>
                          </div>
                        </div>
                      );
                    }

                    if (log.player_name === '【主神骰子】') {
                      return (
                        <div key={log.id} className="py-3.5">
                          <div className="p-3.5 rounded-lg bg-sky-50/70 border border-sky-200">
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="inline-flex items-center gap-1.5 font-semibold text-sky-800">
                                <Dices className="w-3.5 h-3.5" />
                                主神公开掷骰
                              </span>
                              <span className="text-sky-700/70 font-mono">
                                {formatTime(log.created_at)}
                              </span>
                            </div>
                            <div className="mt-1.5 text-sm font-semibold text-sky-900 font-mono whitespace-pre-wrap">
                              {log.gm_result || log.action_text}
                            </div>
                          </div>
                        </div>
                      );
                    }

                    if (log.player_name === UNIFIED_JUDGMENT_NAME) {
                      const hasActionSummary =
                        Boolean(log.action_text?.trim()) &&
                        log.action_text.trim() !== (log.gm_result || '').trim();
                      return (
                        <div key={log.id} className="py-3.5">
                          <div className="p-3.5 rounded-lg bg-indigo-50/70 border border-indigo-200">
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="inline-flex items-center gap-1.5 font-semibold text-indigo-800">
                                <Scale className="w-3.5 h-3.5" />
                                主神统一判定
                              </span>
                              <span className="text-indigo-700/70 font-mono">
                                {formatTime(log.created_at)}
                              </span>
                            </div>
                            {hasActionSummary && (
                              <div className="mt-2 px-3 py-2 rounded-md bg-white/80 border border-indigo-100 text-xs text-slate-600 whitespace-pre-wrap leading-relaxed">
                                {log.action_text}
                              </div>
                            )}
                            <div className="mt-2 text-sm text-slate-900 whitespace-pre-wrap leading-relaxed">
                              {log.gm_result || log.action_text}
                            </div>
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div key={log.id} className="py-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="flex items-center gap-2">
                            <strong className="text-sm text-slate-900">
                              {log.player_name}
                            </strong>
                            <span className="text-slate-300" aria-hidden="true">
                              ·
                            </span>
                            <span
                              className={
                                log.status === 'pending'
                                  ? 'font-medium text-amber-700'
                                  : 'font-medium text-emerald-700'
                              }
                            >
                              {log.status === 'pending' ? '等待主神判定' : '已结算'}
                            </span>
                          </div>
                          <span className="text-slate-400 font-mono">
                            {formatTime(log.created_at)}
                          </span>
                        </div>

                        <div className="mt-1.5 text-sm text-slate-700 whitespace-pre-wrap leading-relaxed">
                          {!log.is_secret_action ? (
                            <>行动：{log.action_text}</>
                          ) : (
                            <span className="italic text-slate-400">
                              （某名轮回者在暗处采取了行动……）
                            </span>
                          )}
                        </div>

                        {log.gm_result && (
                          <div className="mt-2 p-3 rounded-lg bg-slate-50 border border-slate-200/80 text-sm text-slate-800 whitespace-pre-wrap leading-relaxed">
                            <span className="font-semibold text-sky-800">主神判定：</span>
                            {log.gm_result}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </section>

            {/* Personal Logs & Private GM Feedback */}
            <section className="bg-white border border-slate-200 rounded-xl p-6">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200">
                <div className="flex items-center gap-2">
                  <Lock className="w-4 h-4 text-purple-700" />
                  <h2 className="text-base font-semibold text-slate-900">
                    我的行动与主神私密提示
                  </h2>
                </div>
                <span className="text-xs text-slate-500 tabular-nums">
                  {privateLogs.length} 条记录
                </span>
              </div>

              <div className="mt-2 divide-y divide-slate-100">
                {privateLogs.length === 0 ? (
                  <p className="py-8 text-center text-sm text-slate-400">
                    暂无暗中行动或私密判定记录
                  </p>
                ) : (
                  privateLogs.map((log) => {
                    if (log.action_text === '【主神暗骰反馈】') {
                      return (
                        <div key={log.id} className="py-3.5">
                          <div className="p-3.5 rounded-lg bg-purple-50/70 border border-purple-200">
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="inline-flex items-center gap-1.5 font-semibold text-purple-800">
                                <Dices className="w-3.5 h-3.5" />
                                主神私密掷骰（仅你可见）
                              </span>
                              <span className="text-purple-700/70 font-mono">
                                {formatTime(log.created_at)}
                              </span>
                            </div>
                            <div className="mt-1.5 text-sm font-semibold text-purple-950 font-mono whitespace-pre-wrap">
                              {log.gm_result}
                            </div>
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div key={log.id} className="py-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="flex items-center gap-2">
                            <span
                              className={
                                log.is_secret_action
                                  ? 'font-medium text-purple-700'
                                  : 'font-medium text-sky-700'
                              }
                            >
                              {log.is_secret_action ? '暗中行动' : '公开行动'}
                            </span>
                            {log.status === 'pending' && (
                              <>
                                <span className="text-slate-300" aria-hidden="true">
                                  ·
                                </span>
                                <span className="font-medium text-amber-700">待判定</span>
                              </>
                            )}
                          </div>
                          <span className="text-slate-400 font-mono">
                            {formatTime(log.created_at)}
                          </span>
                        </div>

                        <div className="mt-1.5 text-sm text-slate-800 whitespace-pre-wrap leading-relaxed">
                          我：{log.action_text}
                        </div>

                        {log.gm_result && (
                          <div className="mt-2 p-3 rounded-lg bg-slate-50 border border-slate-200/80 text-sm text-slate-800 whitespace-pre-wrap leading-relaxed">
                            <span className="font-semibold text-sky-800">
                              腕表反馈
                              {log.gm_result === UNIFIED_SETTLED_MARKER
                                ? '（已统一结算）'
                                : log.is_public_result
                                  ? '（已全队公开）'
                                  : '（仅你可见）'}
                              ：
                            </span>
                            {log.gm_result === UNIFIED_SETTLED_MARKER
                              ? '已纳入主神统一判定，请查看左侧副本公共频道。'
                              : log.gm_result}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
