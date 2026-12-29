import React, { useEffect, useState } from 'react';
import { Copy, GripVertical, Plus, Save, Trash2, X } from 'lucide-react';
import { Player, SkillItem, StatItem } from '../types';
import {
  normalizeSkills,
  normalizeStats,
  packStatsAndSkills,
  supabase,
} from '../lib/supabase';

interface GmPlayerCardProps {
  player: Player;
  onUpdated: () => void;
  onRequestDelete: (player: Player) => void;
  onCopyLink: (passcode: string) => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

export function GmPlayerCard({
  player,
  onUpdated,
  onRequestDelete,
  onCopyLink,
  onNotify,
}: GmPlayerCardProps) {
  const [stats, setStats] = useState<StatItem[]>(() =>
    normalizeStats(player.stats, player.hp)
  );
  const [skills, setSkills] = useState<SkillItem[]>(() =>
    normalizeSkills(player.stats)
  );
  const [publicStatus, setPublicStatus] = useState(player.public_status || '');
  const [inventory, setInventory] = useState(player.inventory || '');
  const [secretNote, setSecretNote] = useState(player.secret_note || '');
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);

  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null);
  const [armedStatDragIdx, setArmedStatDragIdx] = useState<number | null>(null);
  const [skillDragIdx, setSkillDragIdx] = useState<number | null>(null);
  const [skillDragOverIdx, setSkillDragOverIdx] = useState<number | null>(null);
  const [armedSkillDragIdx, setArmedSkillDragIdx] = useState<number | null>(null);

  useEffect(() => {
    if (dirty) return;
    setStats(normalizeStats(player.stats, player.hp));
    setSkills(normalizeSkills(player.stats));
    setPublicStatus(player.public_status || '');
    setInventory(player.inventory || '');
    setSecretNote(player.secret_note || '');
  }, [player, dirty]);

  const handleStatChange = (idx: number, field: 'k' | 'v', val: string) => {
    setDirty(true);
    setStats((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, [field]: val } : item))
    );
  };

  const handleAddStat = () => {
    setDirty(true);
    setStats((prev) => [...prev, { k: '', v: '' }]);
  };

  const handleRemoveStat = (idx: number) => {
    setDirty(true);
    setStats((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleDrop = (targetIdx: number) => {
    if (dragIdx === null || dragIdx === targetIdx) {
      setDragIdx(null);
      setDragOverIdx(null);
      return;
    }
    setDirty(true);
    setStats((prev) => {
      const next = [...prev];
      const [moved] = next.splice(dragIdx, 1);
      next.splice(targetIdx, 0, moved);
      return next;
    });
    setDragIdx(null);
    setDragOverIdx(null);
  };

  const handleSkillChange = (
    idx: number,
    field: 'name' | 'level',
    val: string
  ) => {
    setDirty(true);
    setSkills((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, [field]: val } : item))
    );
  };

  const handleAddSkill = () => {
    setDirty(true);
    setSkills((prev) => [...prev, { name: '', level: 'Lv.1' }]);
  };

  const handleRemoveSkill = (idx: number) => {
    setDirty(true);
    setSkills((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSkillDrop = (targetIdx: number) => {
    if (skillDragIdx === null || skillDragIdx === targetIdx) {
      setSkillDragIdx(null);
      setSkillDragOverIdx(null);
      return;
    }
    setDirty(true);
    setSkills((prev) => {
      const next = [...prev];
      const [moved] = next.splice(skillDragIdx, 1);
      next.splice(targetIdx, 0, moved);
      return next;
    });
    setSkillDragIdx(null);
    setSkillDragOverIdx(null);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const packedStats = packStatsAndSkills(stats, skills);

      const { error } = await supabase
        .from('players')
        .update({
          stats: packedStats,
          public_status: publicStatus,
          inventory,
          secret_note: secretNote,
        })
        .eq('id', player.id);

      if (error) {
        onNotify('error', `保存「${player.name}」失败：${error.message}`);
        return;
      }

      setDirty(false);
      onNotify('success', `已保存「${player.name}」属性、技能与状态并同步给玩家`);
      onUpdated();
    } finally {
      setSaving(false);
    }
  };

  return (
    <article className="min-w-0 bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col">
      {/* Header */}
      <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-100">
        <div className="min-w-0">
          <h3 className="text-base font-bold text-slate-900 truncate">{player.name}</h3>
          <div className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
            编号：{player.passcode}
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => onCopyLink(player.passcode)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors cursor-pointer whitespace-nowrap"
          >
            <Copy className="w-3.5 h-3.5" />
            复制链接
          </button>
          <button
            type="button"
            onClick={() => onRequestDelete(player)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 rounded-md transition-colors cursor-pointer whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" />
            抹杀
          </button>
        </div>
      </div>

      {/* Draggable Stats */}
      <div className="mt-3">
        <div className="text-xs font-medium text-slate-500 mb-2">
          轮回者属性（按住左侧图标上下拖拽排序）
        </div>
        <div className="space-y-1.5">
          {stats.map((stat, idx) => (
            <div
              key={idx}
              draggable={armedStatDragIdx === idx}
              onDragStart={(e) => {
                if (armedStatDragIdx !== idx) {
                  e.preventDefault();
                  return;
                }
                setDragIdx(idx);
              }}
              onDragOver={(e) => {
                if (dragIdx === null) return;
                e.preventDefault();
                if (dragOverIdx !== idx) setDragOverIdx(idx);
              }}
              onDragLeave={() => {
                if (dragOverIdx === idx) setDragOverIdx(null);
              }}
              onDrop={(e) => {
                if (dragIdx === null) return;
                e.preventDefault();
                handleDrop(idx);
                setArmedStatDragIdx(null);
              }}
              onDragEnd={() => {
                setDragIdx(null);
                setDragOverIdx(null);
                setArmedStatDragIdx(null);
              }}
              className={`flex items-center gap-1.5 rounded-md transition-colors ${
                dragIdx === idx ? 'opacity-45 bg-sky-50' : ''
              } ${dragOverIdx === idx && dragIdx !== idx ? 'border-t-2 border-sky-500 pt-1' : ''}`}
            >
              <span
                onMouseEnter={() => setArmedStatDragIdx(idx)}
                onMouseLeave={() => {
                  if (dragIdx === null) setArmedStatDragIdx(null);
                }}
                onMouseDown={() => setArmedStatDragIdx(idx)}
                onTouchStart={() => setArmedStatDragIdx(idx)}
                className="text-slate-400 hover:text-sky-600 cursor-grab active:cursor-grabbing p-1 shrink-0 select-none"
                title="按住此处上下拖拽排序"
              >
                <GripVertical className="w-4 h-4" />
              </span>
              <input
                type="text"
                value={stat.k}
                onChange={(e) => handleStatChange(idx, 'k', e.target.value)}
                placeholder="属性名"
                className="w-[36%] sm:w-[38%] min-w-0 px-2 sm:px-2.5 py-1.5 text-xs font-semibold text-sky-900 bg-slate-50 border border-slate-200 rounded-md focus:bg-white focus:outline-none focus:border-sky-600"
              />
              <input
                type="text"
                value={stat.v}
                onChange={(e) => handleStatChange(idx, 'v', e.target.value)}
                placeholder="数值"
                className="flex-1 min-w-0 px-2.5 py-1.5 text-xs text-slate-900 bg-white border border-slate-200 rounded-md tabular-nums focus:outline-none focus:border-sky-600"
              />
              <button
                type="button"
                onClick={() => handleRemoveStat(idx)}
                title="删除此属性"
                className="p-1.5 text-slate-400 hover:text-red-600 rounded-md cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={handleAddStat}
          className="mt-2 w-full inline-flex items-center justify-center gap-1 py-1.5 text-xs font-medium text-slate-600 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-md transition-colors cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          新增一行属性
        </button>
      </div>

      {/* Skills Panel */}
      <div className="mt-4 pt-3.5 border-t border-slate-100">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-medium text-slate-500">
            技能栏（技能名称与等级）
          </span>
          <span className="text-xs text-slate-400 tabular-nums">
            {skills.length} 项
          </span>
        </div>

        {skills.length > 0 && (
          <div className="space-y-1.5">
            {skills.map((skill, idx) => (
              <div
                key={idx}
                draggable={armedSkillDragIdx === idx}
                onDragStart={(e) => {
                  if (armedSkillDragIdx !== idx) {
                    e.preventDefault();
                    return;
                  }
                  setSkillDragIdx(idx);
                }}
                onDragOver={(e) => {
                  if (skillDragIdx === null) return;
                  e.preventDefault();
                  if (skillDragOverIdx !== idx) setSkillDragOverIdx(idx);
                }}
                onDragLeave={() => {
                  if (skillDragOverIdx === idx) setSkillDragOverIdx(null);
                }}
                onDrop={(e) => {
                  if (skillDragIdx === null) return;
                  e.preventDefault();
                  handleSkillDrop(idx);
                  setArmedSkillDragIdx(null);
                }}
                onDragEnd={() => {
                  setSkillDragIdx(null);
                  setSkillDragOverIdx(null);
                  setArmedSkillDragIdx(null);
                }}
                className={`flex items-center gap-1.5 rounded-md transition-colors ${
                  skillDragIdx === idx ? 'opacity-45 bg-sky-50' : ''
                } ${skillDragOverIdx === idx && skillDragIdx !== idx ? 'border-t-2 border-sky-500 pt-1' : ''}`}
              >
                <span
                  onMouseEnter={() => setArmedSkillDragIdx(idx)}
                  onMouseLeave={() => {
                    if (skillDragIdx === null) setArmedSkillDragIdx(null);
                  }}
                  onMouseDown={() => setArmedSkillDragIdx(idx)}
                  onTouchStart={() => setArmedSkillDragIdx(idx)}
                  className="text-slate-400 hover:text-sky-600 cursor-grab active:cursor-grabbing p-1 shrink-0 select-none"
                  title="按住此处上下拖拽排序"
                >
                  <GripVertical className="w-4 h-4" />
                </span>
                <input
                  type="text"
                  value={skill.name}
                  onChange={(e) => handleSkillChange(idx, 'name', e.target.value)}
                  placeholder="技能名称（如：精神力扫描）"
                  className="flex-1 min-w-0 px-2.5 py-1.5 text-xs font-medium text-slate-900 bg-white border border-slate-200 rounded-md focus:outline-none focus:border-sky-600"
                />
                <input
                  type="text"
                  value={skill.level}
                  onChange={(e) => handleSkillChange(idx, 'level', e.target.value)}
                  placeholder="等级（如：Lv.1）"
                  className="w-20 sm:w-28 min-w-0 px-2 sm:px-2.5 py-1.5 text-xs font-mono text-sky-900 bg-sky-50/50 border border-sky-200/80 rounded-md tabular-nums focus:bg-white focus:outline-none focus:border-sky-600"
                />
                <button
                  type="button"
                  onClick={() => handleRemoveSkill(idx)}
                  title="删除此技能"
                  className="p-1.5 text-slate-400 hover:text-red-600 rounded-md cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        <button
          type="button"
          onClick={handleAddSkill}
          className="mt-2 w-full inline-flex items-center justify-center gap-1 py-1.5 text-xs font-medium text-sky-700 bg-sky-50/70 hover:bg-sky-50 border border-sky-200/80 rounded-md transition-colors cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          新增技能
        </button>
      </div>

      {/* Status, Inventory, Secret */}
      <div className="mt-4 space-y-3">
        <div>
          <label className="block text-xs font-medium text-slate-500 mb-1">
            当前位置 / 公开状态
          </label>
          <input
            type="text"
            value={publicStatus}
            onChange={(e) => {
              setDirty(true);
              setPublicStatus(e.target.value);
            }}
            className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:border-sky-600"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-500 mb-1">
            储物空间 / 装备道具
          </label>
          <input
            type="text"
            value={inventory}
            onChange={(e) => {
              setDirty(true);
              setInventory(e.target.value);
            }}
            className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:border-sky-600"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-500 mb-1">
            隐藏支线 / 私人提示（仅该玩家与 GM 可见）
          </label>
          <input
            type="text"
            value={secretNote}
            onChange={(e) => {
              setDirty(true);
              setSecretNote(e.target.value);
            }}
            className="w-full px-3 py-1.5 text-sm bg-purple-50/40 border border-purple-200 rounded-md text-slate-900 focus:bg-white focus:outline-none focus:border-purple-500"
          />
        </div>
      </div>

      <button
        type="button"
        disabled={saving}
        onClick={handleSave}
        className="mt-4 w-full inline-flex items-center justify-center gap-1.5 py-2 px-4 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
      >
        <Save className="w-4 h-4" />
        {saving ? '保存中...' : '保存顺序与修改并同步'}
      </button>
    </article>
  );
}
