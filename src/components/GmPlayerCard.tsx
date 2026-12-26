import React, { useEffect, useState } from 'react';
import { Copy, GripVertical, Plus, Save, Trash2, X } from 'lucide-react';
import { Player, StatItem } from '../types';
import { normalizeStats, supabase } from '../lib/supabase';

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
  const [publicStatus, setPublicStatus] = useState(player.public_status || '');
  const [inventory, setInventory] = useState(player.inventory || '');
  const [secretNote, setSecretNote] = useState(player.secret_note || '');
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);

  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null);

  useEffect(() => {
    if (dirty) return;
    setStats(normalizeStats(player.stats, player.hp));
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

  const handleSave = async () => {
    setSaving(true);
    try {
      const cleanedStats = stats
        .map((s) => ({ k: s.k.trim(), v: s.v.trim() }))
        .filter((s) => s.k.length > 0);

      const { error } = await supabase
        .from('players')
        .update({
          stats: cleanedStats,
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
      onNotify('success', `已保存「${player.name}」属性顺序与状态并同步给玩家`);
      onUpdated();
    } finally {
      setSaving(false);
    }
  };

  return (
    <article className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col">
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
              draggable
              onDragStart={() => setDragIdx(idx)}
              onDragOver={(e) => {
                e.preventDefault();
                if (dragOverIdx !== idx) setDragOverIdx(idx);
              }}
              onDragLeave={() => {
                if (dragOverIdx === idx) setDragOverIdx(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                handleDrop(idx);
              }}
              onDragEnd={() => {
                setDragIdx(null);
                setDragOverIdx(null);
              }}
              className={`flex items-center gap-1.5 rounded-md transition-colors ${
                dragIdx === idx ? 'opacity-45 bg-sky-50' : ''
              } ${dragOverIdx === idx && dragIdx !== idx ? 'border-t-2 border-sky-500 pt-1' : ''}`}
            >
              <span
                className="text-slate-400 hover:text-sky-600 cursor-grab active:cursor-grabbing p-1 shrink-0"
                title="拖拽调整顺序"
              >
                <GripVertical className="w-4 h-4" />
              </span>
              <input
                type="text"
                value={stat.k}
                onChange={(e) => handleStatChange(idx, 'k', e.target.value)}
                placeholder="属性名"
                className="w-[38%] px-2.5 py-1.5 text-xs font-semibold text-sky-900 bg-slate-50 border border-slate-200 rounded-md focus:bg-white focus:outline-none focus:border-sky-600"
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
