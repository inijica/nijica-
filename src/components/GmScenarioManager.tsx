import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  Megaphone,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import {
  MISSION_STATUS_LABELS,
  MISSION_TYPE_LABELS,
  MissionItem,
  MissionStatus,
  MissionType,
  SCENARIO_TEMPLATES,
  ScenarioData,
} from '../types';
import { formatTime, saveScenario } from '../lib/supabase';
import { ScenarioBriefing } from './ScenarioBriefing';

interface GmScenarioManagerProps {
  scenario: ScenarioData;
  onScenarioSaved: (next: ScenarioData) => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

function createEmptyMission(): MissionItem {
  return {
    id: `m-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    type: 'main',
    title: '',
    description: '',
    reward: '',
    penalty: '抹杀',
    status: 'active',
  };
}

export function GmScenarioManager({
  scenario,
  onScenarioSaved,
  onNotify,
}: GmScenarioManagerProps) {
  const [draft, setDraft] = useState<ScenarioData>(scenario);
  const [saving, setSaving] = useState(false);
  const [showPreview, setShowPreview] = useState(true);
  const [dirty, setDirty] = useState(false);

  // Sync incoming remote updates only when GM isn't actively editing unsaved changes
  useEffect(() => {
    if (!dirty) {
      setDraft(scenario);
    }
  }, [scenario, dirty]);

  const updateField = <K extends keyof ScenarioData>(key: K, value: ScenarioData[K]) => {
    setDirty(true);
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const updateMission = (idx: number, patch: Partial<MissionItem>) => {
    setDirty(true);
    setDraft((prev) => ({
      ...prev,
      missions: prev.missions.map((m, i) => (i === idx ? { ...m, ...patch } : m)),
    }));
  };

  const addMission = () => {
    setDirty(true);
    setDraft((prev) => ({
      ...prev,
      missions: [...prev.missions, createEmptyMission()],
    }));
  };

  const removeMission = (idx: number) => {
    setDirty(true);
    setDraft((prev) => ({
      ...prev,
      missions: prev.missions.filter((_, i) => i !== idx),
    }));
  };

  const moveMission = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= draft.missions.length) return;
    setDirty(true);
    setDraft((prev) => {
      const next = [...prev.missions];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return { ...prev, missions: next };
    });
  };

  const applyTemplate = (templateId: string) => {
    const tpl = SCENARIO_TEMPLATES.find((t) => t.id === templateId);
    if (!tpl) return;
    setDirty(true);
    setDraft({
      ...tpl.data,
      missions: tpl.data.missions.map((m) => ({
        ...m,
        id: `m-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      })),
      updatedAt: draft.updatedAt,
    });
    onNotify('info', `已载入模板「${tpl.label}」，点击保存后同步给轮回者`);
  };

  const handleSave = async (broadcast: boolean) => {
    setSaving(true);
    try {
      const cleanedMissions = draft.missions.filter(
        (m) => m.title.trim() || m.description.trim()
      );
      const payload = {
        title: draft.title.trim(),
        worldType: draft.worldType.trim(),
        difficulty: draft.difficulty.trim(),
        timeLimit: draft.timeLimit.trim(),
        location: draft.location.trim(),
        background: draft.background,
        missions: cleanedMissions,
      };

      const announcementText = broadcast
        ? `【剧本与任务同步】当前副本：${payload.title || '新副本'}（共 ${cleanedMissions.length} 项任务），请轮回者立即查看腕表「当前剧本与任务」面板。`
        : undefined;

      const { data, error } = await saveScenario(payload, announcementText);
      if (error || !data) {
        onNotify('error', `保存剧本失败：${error || '未知错误'}`);
        return;
      }

      setDirty(false);
      setDraft(data);
      onScenarioSaved(data);
      onNotify(
        'success',
        broadcast
          ? '剧本与任务已同步给所有轮回者，并发送了主神通告'
          : '剧本、背景与任务信息已实时同步给所有轮回者'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Editor Card */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              当前剧本、剧本背景与任务信息设置
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              保存后会通过实时通道推送至全部轮回者终端
              {scenario.updatedAt ? ` · 上次同步 ${formatTime(scenario.updatedAt)}` : ''}
              {dirty ? ' · 有未保存修改' : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="载入剧本模板"
              defaultValue=""
              onChange={(e) => {
                if (e.target.value) {
                  applyTemplate(e.target.value);
                  e.target.value = '';
                }
              }}
              className="max-w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-700 focus:outline-none focus:border-sky-600 cursor-pointer"
            >
              <option value="" disabled>
                快速载入预设模板...
              </option>
              {SCENARIO_TEMPLATES.map((tpl) => (
                <option key={tpl.id} value={tpl.id}>
                  {tpl.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setShowPreview((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {showPreview ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              {showPreview ? '隐藏玩家预览' : '显示玩家预览'}
            </button>
          </div>
        </div>

        {/* Scenario Basic Metadata */}
        <div className="mt-5 grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              当前剧本名称
            </label>
            <input
              type="text"
              value={draft.title}
              onChange={(e) => updateField('title', e.target.value)}
              placeholder="例如：《生化危机Ⅰ · 蜂巢深渊》"
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              剧本类型
            </label>
            <input
              type="text"
              value={draft.worldType}
              onChange={(e) => updateField('worldType', e.target.value)}
              placeholder="如：科技恐怖 / 灵异规则"
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              难度评级
            </label>
            <input
              type="text"
              value={draft.difficulty}
              onChange={(e) => updateField('difficulty', e.target.value)}
              placeholder="如：B 级 / 团战模式"
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              初始地点 / 当前副本区域
            </label>
            <input
              type="text"
              value={draft.location}
              onChange={(e) => updateField('location', e.target.value)}
              placeholder="如：浣熊市地下蜂巢 · B区列车站台"
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              副本时限 / 倒计时说明
            </label>
            <input
              type="text"
              value={draft.timeLimit}
              onChange={(e) => updateField('timeLimit', e.target.value)}
              placeholder="如：存活 72 小时 / 距离封锁剩余 4 小时"
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
            />
          </div>
        </div>

        {/* Scenario Background */}
        <div className="mt-5">
          <label className="block text-xs font-medium text-slate-700 mb-1">
            剧本背景（支持多段换行）
          </label>
          <textarea
            rows={5}
            value={draft.background}
            onChange={(e) => updateField('background', e.target.value)}
            placeholder="输入世界观设定、当前局势、开场情景与环境规则..."
            className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 leading-relaxed focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600 resize-y"
          />
        </div>

        {/* Missions Editor */}
        <div className="mt-6 pt-5 border-t border-slate-200">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">任务信息列表</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                可配置主线、支线、特殊或生存任务，并实时切换进行中 / 已完成 / 已失败状态
              </p>
            </div>
            <button
              type="button"
              onClick={addMission}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-sky-700 bg-sky-50 border border-sky-200 hover:bg-sky-100 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              新增任务
            </button>
          </div>

          {draft.missions.length === 0 ? (
            <div className="mt-4 py-8 px-4 text-center bg-slate-50 border border-dashed border-slate-300 rounded-lg">
              <p className="text-sm text-slate-500">当前尚无任务条目</p>
              <button
                type="button"
                onClick={addMission}
                className="mt-3 inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-sky-600 hover:bg-sky-700 rounded-lg transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                添加第一条任务
              </button>
            </div>
          ) : (
            <div className="mt-4 divide-y divide-slate-200 border border-slate-200 rounded-lg bg-slate-50/40">
              {draft.missions.map((mission, idx) => (
                <div key={mission.id} className="p-3.5 sm:p-4 space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label="任务类型"
                      value={mission.type}
                      onChange={(e) =>
                        updateMission(idx, { type: e.target.value as MissionType })
                      }
                      className="px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-md text-slate-800 focus:outline-none focus:border-sky-600"
                    >
                      {(Object.keys(MISSION_TYPE_LABELS) as MissionType[]).map((key) => (
                        <option key={key} value={key}>
                          {MISSION_TYPE_LABELS[key]}
                        </option>
                      ))}
                    </select>

                    <input
                      type="text"
                      value={mission.title}
                      onChange={(e) => updateMission(idx, { title: e.target.value })}
                      placeholder="任务标题（如：活着逃出蜂巢）"
                      className="w-full sm:w-auto sm:flex-1 min-w-0 px-3 py-1.5 text-sm font-medium bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-sky-600"
                    />

                    <select
                      aria-label="任务状态"
                      value={mission.status}
                      onChange={(e) =>
                        updateMission(idx, { status: e.target.value as MissionStatus })
                      }
                      className="px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-md text-slate-800 focus:outline-none focus:border-sky-600"
                    >
                      {(Object.keys(MISSION_STATUS_LABELS) as MissionStatus[]).map((key) => (
                        <option key={key} value={key}>
                          {MISSION_STATUS_LABELS[key]}
                        </option>
                      ))}
                    </select>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => moveMission(idx, -1)}
                        disabled={idx === 0}
                        title="上移"
                        className="p-1.5 text-slate-500 hover:text-slate-900 disabled:opacity-30 bg-white border border-slate-200 rounded-md cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveMission(idx, 1)}
                        disabled={idx === draft.missions.length - 1}
                        title="下移"
                        className="p-1.5 text-slate-500 hover:text-slate-900 disabled:opacity-30 bg-white border border-slate-200 rounded-md cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeMission(idx)}
                        title="删除此任务"
                        className="p-1.5 text-red-600 hover:bg-red-50 bg-white border border-slate-200 rounded-md cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <textarea
                    rows={2}
                    value={mission.description}
                    onChange={(e) => updateMission(idx, { description: e.target.value })}
                    placeholder="任务详细目标、触发条件或注意事项..."
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-sky-600 resize-y"
                  />

                  <div className="grid sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      value={mission.reward}
                      onChange={(e) => updateMission(idx, { reward: e.target.value })}
                      placeholder="完成奖励（如：2000 奖励点数 + C级支线剧情）"
                      className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-sky-600"
                    />
                    <input
                      type="text"
                      value={mission.penalty}
                      onChange={(e) => updateMission(idx, { penalty: e.target.value })}
                      placeholder="失败惩罚（如：抹杀 / 扣除 1000 奖励点数）"
                      className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-sky-600"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Save Actions */}
        <div className="mt-6 pt-4 border-t border-slate-200 flex flex-wrap items-center justify-end gap-3">
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave(false)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Save className="w-4 h-4" />
            {saving ? '同步中...' : '保存并同步给轮回者'}
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-sky-600 hover:bg-sky-700 disabled:opacity-60 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Megaphone className="w-4 h-4" />
            保存并全队广播通告
          </button>
        </div>
      </section>

      {/* Live Player Preview */}
      {showPreview && (
        <div className="space-y-2">
          <div className="text-xs font-medium text-slate-500 px-1">
            轮回者端效果实时预览
          </div>
          <ScenarioBriefing scenario={draft} />
        </div>
      )}
    </div>
  );
}
