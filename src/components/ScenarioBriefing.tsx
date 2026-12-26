import React from 'react';
import { BookOpen, CheckCircle2, Clock, Compass, Target, XCircle } from 'lucide-react';
import {
  MISSION_STATUS_LABELS,
  MISSION_TYPE_LABELS,
  MissionItem,
  ScenarioData,
} from '../types';
import { formatTime } from '../lib/supabase';

interface ScenarioBriefingProps {
  scenario: ScenarioData;
  loading?: boolean;
  compact?: boolean;
  onOpenFullView?: () => void;
}

function MissionStatusInline({ status }: { status: MissionItem['status'] }) {
  if (status === 'completed') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 whitespace-nowrap shrink-0">
        <CheckCircle2 className="w-3.5 h-3.5" />
        {MISSION_STATUS_LABELS[status]}
      </span>
    );
  }
  if (status === 'failed') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-red-700 whitespace-nowrap shrink-0">
        <XCircle className="w-3.5 h-3.5" />
        {MISSION_STATUS_LABELS[status]}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 whitespace-nowrap shrink-0">
      <Clock className="w-3.5 h-3.5" />
      {MISSION_STATUS_LABELS[status]}
    </span>
  );
}

export function ScenarioBriefing({
  scenario,
  loading = false,
  compact = false,
  onOpenFullView,
}: ScenarioBriefingProps) {
  const hasContent = Boolean(
    scenario.title.trim() ||
      scenario.background.trim() ||
      scenario.missions.length > 0
  );

  if (loading) {
    return (
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="h-5 w-40 bg-slate-100 rounded animate-pulse" />
        <div className="mt-3 h-4 w-72 bg-slate-100 rounded animate-pulse" />
        <div className="mt-5 h-20 w-full bg-slate-100 rounded animate-pulse" />
      </section>
    );
  }

  if (!hasContent) {
    return (
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">当前剧本与任务档案</h2>
            <p className="mt-1.5 text-sm text-slate-500 leading-relaxed">
              主神尚未下发当前副本的剧本背景与任务指令。GM 在控制台保存并同步剧本后，此处将实时更新。
            </p>
          </div>
          <BookOpen className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" />
        </div>
      </section>
    );
  }

  const activeCount = scenario.missions.filter((m) => m.status === 'active').length;
  const completedCount = scenario.missions.filter((m) => m.status === 'completed').length;

  const metaItems = [
    scenario.worldType && `类型：${scenario.worldType}`,
    scenario.difficulty && `难度：${scenario.difficulty}`,
    scenario.timeLimit && `时限：${scenario.timeLimit}`,
    scenario.location && `区域：${scenario.location}`,
    scenario.updatedAt && `更新于 ${formatTime(scenario.updatedAt)}`,
  ].filter(Boolean) as string[];

  return (
    <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      {/* Scenario Header */}
      <div className="p-6 border-b border-slate-200 bg-slate-50/70">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="text-xs font-medium text-sky-700 tracking-wide">
              当前剧本档案
            </div>
            <h2 className="mt-1 text-xl font-bold text-slate-900 text-balance leading-snug">
              {scenario.title || '未命名副本剧本'}
            </h2>
            {metaItems.length > 0 && (
              <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-600 tabular-nums">
                {metaItems.map((item, idx) => (
                  <React.Fragment key={item}>
                    {idx > 0 && (
                      <span className="text-slate-300" aria-hidden="true">
                        ·
                      </span>
                    )}
                    <span>{item}</span>
                  </React.Fragment>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <div className="text-right text-xs text-slate-500 tabular-nums">
              <div>
                进行中任务 <strong className="text-slate-900 font-mono">{activeCount}</strong>
                <span className="mx-1.5 text-slate-300">/</span>
                已完成 <strong className="text-emerald-700 font-mono">{completedCount}</strong>
              </div>
            </div>
            {compact && onOpenFullView && (
              <button
                type="button"
                onClick={onOpenFullView}
                className="px-3.5 py-1.5 text-xs font-medium text-sky-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                全屏查看剧本
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Body: Background + Missions */}
      <div className={`grid ${compact ? 'lg:grid-cols-12' : 'grid-cols-1'} divide-y lg:divide-y-0 ${compact ? 'lg:divide-x' : ''} divide-slate-200`}>
        {/* Scenario Background */}
        <div className={`${compact ? 'lg:col-span-5' : ''} p-6`}>
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Compass className="w-4 h-4 text-sky-600 shrink-0" />
            <span>剧本背景</span>
          </div>
          {scenario.background.trim() ? (
            <div className="mt-3 text-sm text-slate-700 leading-relaxed whitespace-pre-wrap max-w-[72ch]">
              {scenario.background}
            </div>
          ) : (
            <p className="mt-3 text-sm text-slate-400">暂无剧本背景说明</p>
          )}
        </div>

        {/* Missions List */}
        <div className={`${compact ? 'lg:col-span-7' : 'border-t border-slate-200'} p-6`}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Target className="w-4 h-4 text-sky-600 shrink-0" />
              <span>任务信息</span>
            </div>
            <span className="text-xs text-slate-500 tabular-nums">
              共 {scenario.missions.length} 项
            </span>
          </div>

          {scenario.missions.length === 0 ? (
            <p className="mt-3 text-sm text-slate-400">当前暂未发布明确任务目标</p>
          ) : (
            <div className="mt-3 divide-y divide-slate-100">
              {scenario.missions.map((mission, idx) => (
                <article
                  key={mission.id || idx}
                  className={`py-3.5 first:pt-1 last:pb-0 ${
                    mission.status === 'completed'
                      ? 'opacity-80'
                      : mission.status === 'failed'
                        ? 'opacity-75'
                        : ''
                  }`}
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 min-w-0">
                      <span
                        className={`text-xs font-semibold whitespace-nowrap ${
                          mission.type === 'main'
                            ? 'text-red-700'
                            : mission.type === 'survival'
                              ? 'text-amber-700'
                              : mission.type === 'hidden'
                                ? 'text-purple-700'
                                : 'text-sky-700'
                        }`}
                      >
                        [{MISSION_TYPE_LABELS[mission.type] || '任务'}]
                      </span>
                      <h3
                        className={`text-sm font-semibold text-slate-900 ${
                          mission.status === 'completed' ? 'line-through text-slate-500' : ''
                        }`}
                      >
                        {mission.title || '未命名任务'}
                      </h3>
                    </div>
                    <MissionStatusInline status={mission.status} />
                  </div>

                  {mission.description.trim() && (
                    <p className="mt-1.5 text-sm text-slate-600 leading-relaxed whitespace-pre-wrap">
                      {mission.description}
                    </p>
                  )}

                  {(mission.reward.trim() || mission.penalty.trim()) && (
                    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs tabular-nums">
                      {mission.reward.trim() && (
                        <span className="text-emerald-700">
                          奖励：<strong className="font-medium">{mission.reward}</strong>
                        </span>
                      )}
                      {mission.penalty.trim() && (
                        <span className="text-red-700">
                          惩罚：<strong className="font-medium">{mission.penalty}</strong>
                        </span>
                      )}
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
