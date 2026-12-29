import { createClient } from '@supabase/supabase-js';
import {
  EMPTY_SCENARIO,
  LogEntry,
  PLAYER_PRESETS,
  Player,
  PublicClearState,
  ScenarioData,
  SkillItem,
  StatItem,
} from '../types';

export const SUPABASE_URL = 'https://uypuyfhygturmjfaoqqr.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_Pze6WBtqqU9H9Y4ZGQkTdw_9l-EZFqW';
export const GM_PASSWORD = '352003';

export const SYS_SCENARIO_NAME = '__SYS_SCENARIO__';
export const SYS_CLEAR_PUBLIC_NAME = '__SYS_CLEAR_PUBLIC__';
export const SKILLS_STAT_KEY = '__SKILLS__';
export const UNIFIED_JUDGMENT_NAME = '【主神统一判定】';
export const UNIFIED_SETTLED_MARKER = '__UNIFIED_SETTLED__';

export const ANNOUNCEMENT_NAMES = ['【主神公告】', '【大陆公告】', '【主神骰子】'];

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

export function isSystemLog(log: Pick<LogEntry, 'player_name'>): boolean {
  return (
    log.player_name === SYS_SCENARIO_NAME ||
    log.player_name === SYS_CLEAR_PUBLIC_NAME
  );
}

export function isAnnouncementOrDice(log: Pick<LogEntry, 'player_name'>): boolean {
  return ANNOUNCEMENT_NAMES.includes(log.player_name);
}

export function normalizeStats(
  raw: StatItem[] | Record<string, string> | null | undefined,
  hpFallback?: number | null
): StatItem[] {
  if (Array.isArray(raw)) {
    return raw.filter(
      (item): item is StatItem =>
        Boolean(item && item.k && item.k !== SKILLS_STAT_KEY)
    );
  }
  if (raw && typeof raw === 'object') {
    return Object.entries(raw)
      .filter(([k]) => k !== SKILLS_STAT_KEY)
      .map(([k, v]) => ({ k, v: String(v ?? '') }));
  }
  return PLAYER_PRESETS.rookie.stats.map((item) =>
    item.k === '生命值' && hpFallback != null
      ? { k: item.k, v: `${hpFallback}%` }
      : { ...item }
  );
}

export function normalizeSkills(
  raw: StatItem[] | Record<string, string> | null | undefined
): SkillItem[] {
  let encoded: string | undefined;
  if (Array.isArray(raw)) {
    const found = raw.find((item) => item && item.k === SKILLS_STAT_KEY);
    encoded = found?.v;
  } else if (raw && typeof raw === 'object' && SKILLS_STAT_KEY in raw) {
    encoded = raw[SKILLS_STAT_KEY];
  }
  if (!encoded) return [];
  try {
    const parsed = JSON.parse(encoded);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((s) => s && typeof s === 'object')
      .map((s) => ({
        name: String(s.name ?? ''),
        level: String(s.level ?? ''),
      }))
      .filter((s) => s.name.trim().length > 0 || s.level.trim().length > 0);
  } catch {
    return [];
  }
}

export function packStatsAndSkills(
  stats: StatItem[],
  skills: SkillItem[]
): StatItem[] {
  const cleanedStats = stats
    .map((s) => ({ k: s.k.trim(), v: s.v.trim() }))
    .filter((s) => s.k.length > 0 && s.k !== SKILLS_STAT_KEY);

  const cleanedSkills = skills
    .map((s) => ({ name: s.name.trim(), level: s.level.trim() }))
    .filter((s) => s.name.length > 0);

  if (cleanedSkills.length === 0) {
    return cleanedStats;
  }

  return [
    ...cleanedStats,
    { k: SKILLS_STAT_KEY, v: JSON.stringify(cleanedSkills) },
  ];
}

export function formatTime(iso?: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const DEFAULT_CLEAR_STATE: PublicClearState = {
  allBeforeId: 0,
  announcementsBeforeId: 0,
  hiddenIds: [],
  updatedAt: '',
};

export async function fetchClearState(): Promise<{
  rowId: number | null;
  state: PublicClearState;
}> {
  const { data } = await supabase
    .from('logs')
    .select('*')
    .eq('player_name', SYS_CLEAR_PUBLIC_NAME)
    .order('id', { ascending: false })
    .limit(1);

  const row = data?.[0] as LogEntry | undefined;
  if (!row || !row.gm_result) {
    return { rowId: null, state: { ...DEFAULT_CLEAR_STATE } };
  }

  try {
    const parsed = JSON.parse(row.gm_result) as Partial<PublicClearState>;
    return {
      rowId: row.id,
      state: {
        allBeforeId: Number(parsed.allBeforeId) || 0,
        announcementsBeforeId: Number(parsed.announcementsBeforeId) || 0,
        hiddenIds: Array.isArray(parsed.hiddenIds)
          ? parsed.hiddenIds.map(Number).filter(Number.isFinite)
          : [],
        updatedAt: parsed.updatedAt || row.created_at || '',
      },
    };
  } catch {
    return {
      rowId: row.id,
      state: {
        allBeforeId: row.id,
        announcementsBeforeId: row.id,
        hiddenIds: [],
        updatedAt: row.created_at || '',
      },
    };
  }
}

export async function clearPublicChannel(
  scope: 'all' | 'announcements'
): Promise<{ error: string | null }> {
  const { state: prev } = await fetchClearState();

  // Insert a fresh system marker row to obtain an authoritative server-side monotonic ID
  const { data: inserted, error: insertError } = await supabase
    .from('logs')
    .insert([
      {
        player_name: SYS_CLEAR_PUBLIC_NAME,
        action_text: scope === 'all' ? 'CLEAR_PUBLIC_ALL' : 'CLEAR_ANNOUNCEMENTS',
        gm_result: '',
        is_secret_action: true,
        is_public_result: false,
        status: 'resolved',
      },
    ])
    .select('*')
    .single();

  if (insertError || !inserted) {
    return { error: insertError?.message || '写入清除标记失败' };
  }

  const markerId = Number(inserted.id);
  const nextState: PublicClearState = {
    allBeforeId: scope === 'all' ? markerId : prev.allBeforeId,
    announcementsBeforeId:
      scope === 'all' || scope === 'announcements'
        ? markerId
        : prev.announcementsBeforeId,
    hiddenIds: scope === 'all' ? [] : prev.hiddenIds,
    updatedAt: inserted.created_at || new Date().toISOString(),
  };

  const { error: updateError } = await supabase
    .from('logs')
    .update({ gm_result: JSON.stringify(nextState) })
    .eq('id', markerId);

  if (updateError) {
    return { error: updateError.message };
  }

  // Best-effort cleanup of older system clear markers and old announcement/dice logs
  // (gracefully ignored if RLS disables DELETE on logs; marker guarantees immediate player sync)
  await supabase
    .from('logs')
    .delete()
    .eq('player_name', SYS_CLEAR_PUBLIC_NAME)
    .lt('id', markerId);

  if (scope === 'announcements' || scope === 'all') {
    await supabase
      .from('logs')
      .delete()
      .in('player_name', ANNOUNCEMENT_NAMES)
      .lt('id', markerId);
  }

  return { error: null };
}

export async function hideSinglePublicLog(
  logId: number
): Promise<{ error: string | null }> {
  const { rowId, state: prev } = await fetchClearState();
  const nextHidden = Array.from(new Set([...prev.hiddenIds, logId]));
  const nextState: PublicClearState = {
    ...prev,
    hiddenIds: nextHidden,
    updatedAt: new Date().toISOString(),
  };

  if (rowId) {
    const { error } = await supabase
      .from('logs')
      .update({ gm_result: JSON.stringify(nextState) })
      .eq('id', rowId);
    if (error) return { error: error.message };
  } else {
    const { error } = await supabase.from('logs').insert([
      {
        player_name: SYS_CLEAR_PUBLIC_NAME,
        action_text: 'HIDE_SINGLE_PUBLIC_LOG',
        gm_result: JSON.stringify(nextState),
        is_secret_action: true,
        is_public_result: false,
        status: 'resolved',
      },
    ]);
    if (error) return { error: error.message };
  }

  // Best-effort delete if it's an announcement/dice row
  await supabase
    .from('logs')
    .delete()
    .eq('id', logId)
    .in('player_name', ANNOUNCEMENT_NAMES);

  return { error: null };
}

export function filterPublicLogs(
  logs: LogEntry[],
  clearState: PublicClearState
): LogEntry[] {
  return logs.filter((l) => {
    if (isSystemLog(l)) return false;
    const isVisibleInPublic =
      (!l.is_secret_action && l.status === 'pending') ||
      (l.status === 'resolved' && l.is_public_result);
    if (!isVisibleInPublic) return false;
    if (clearState.hiddenIds.includes(l.id)) return false;
    if (l.id <= clearState.allBeforeId) return false;
    if (isAnnouncementOrDice(l) && l.id <= clearState.announcementsBeforeId) {
      return false;
    }
    return true;
  });
}

export async function fetchScenario(): Promise<ScenarioData> {
  const { data } = await supabase
    .from('logs')
    .select('*')
    .eq('player_name', SYS_SCENARIO_NAME)
    .order('id', { ascending: false })
    .limit(1);

  const row = data?.[0] as LogEntry | undefined;
  if (!row || !row.gm_result) {
    return { ...EMPTY_SCENARIO };
  }

  try {
    const parsed = JSON.parse(row.gm_result) as Partial<ScenarioData>;
    return {
      title: parsed.title || '',
      worldType: parsed.worldType || '',
      difficulty: parsed.difficulty || '',
      timeLimit: parsed.timeLimit || '',
      location: parsed.location || '',
      background: parsed.background || '',
      missions: Array.isArray(parsed.missions) ? parsed.missions : [],
      updatedAt: parsed.updatedAt || row.created_at || '',
    };
  } catch {
    return { ...EMPTY_SCENARIO };
  }
}

export async function saveScenario(
  scenario: Omit<ScenarioData, 'updatedAt'>,
  alsoBroadcastAnnouncement?: string
): Promise<{ data: ScenarioData | null; error: string | null }> {
  const payload: ScenarioData = {
    ...scenario,
    updatedAt: new Date().toISOString(),
  };

  const { data: existingRows } = await supabase
    .from('logs')
    .select('id')
    .eq('player_name', SYS_SCENARIO_NAME)
    .order('id', { ascending: false })
    .limit(1);

  const existingId = existingRows?.[0]?.id as number | undefined;
  let errorMsg: string | null = null;

  if (existingId) {
    const { error } = await supabase
      .from('logs')
      .update({
        action_text: payload.title || 'SCENARIO_STATE',
        gm_result: JSON.stringify(payload),
      })
      .eq('id', existingId);
    if (error) errorMsg = error.message;
  } else {
    const { error } = await supabase.from('logs').insert([
      {
        player_name: SYS_SCENARIO_NAME,
        action_text: payload.title || 'SCENARIO_STATE',
        gm_result: JSON.stringify(payload),
        is_secret_action: true,
        is_public_result: false,
        status: 'resolved',
      },
    ]);
    if (error) errorMsg = error.message;
  }

  if (errorMsg) return { data: null, error: errorMsg };

  if (alsoBroadcastAnnouncement && alsoBroadcastAnnouncement.trim()) {
    await supabase.from('logs').insert([
      {
        player_name: '【主神公告】',
        action_text: alsoBroadcastAnnouncement.trim(),
        gm_result: alsoBroadcastAnnouncement.trim(),
        is_secret_action: false,
        is_public_result: true,
        status: 'resolved',
      },
    ]);
  }

  return { data: payload, error: null };
}

export async function fetchRegularLogs(limit = 80): Promise<LogEntry[]> {
  const { data } = await supabase
    .from('logs')
    .select('*')
    .neq('player_name', SYS_SCENARIO_NAME)
    .neq('player_name', SYS_CLEAR_PUBLIC_NAME)
    .order('id', { ascending: false })
    .limit(limit);

  return (data as LogEntry[]) || [];
}

export async function fetchPlayersList(): Promise<Player[]> {
  const { data } = await supabase.from('players').select('*').order('id');
  return (data as Player[]) || [];
}
