/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useMemo, useState } from 'react';
import { PlayerTerminal } from './components/PlayerTerminal';
import { GmConsole } from './components/GmConsole';
import {
  ConfirmDialog,
  ConfirmDialogConfig,
  ToastContainer,
  ToastItem,
} from './components/UiFeedback';

type AppMode = 'player' | 'gm';

function getInitialRoute(): { mode: AppMode; code: string | null } {
  const params = new URLSearchParams(window.location.search);
  const code = params.get('code');
  const modeParam = params.get('mode');
  if (code) return { mode: 'player', code };
  if (modeParam === 'gm') return { mode: 'gm', code: null };
  return { mode: 'player', code: null };
}

export default function App() {
  const initial = useMemo(() => getInitialRoute(), []);
  const [mode, setMode] = useState<AppMode>(initial.mode);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [confirmConfig, setConfirmConfig] = useState<ConfirmDialogConfig | null>(
    null
  );

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback(
    (type: 'success' | 'error' | 'info', message: string) => {
      const id = Date.now() + Math.floor(Math.random() * 1000);
      setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4000);
    },
    []
  );

  const switchMode = (next: AppMode) => {
    setMode(next);
    const url = new URL(window.location.href);
    if (next === 'gm') {
      url.searchParams.set('mode', 'gm');
    } else {
      url.searchParams.delete('mode');
    }
    window.history.replaceState({}, '', url.pathname + url.search);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#f4f7fa] text-slate-900 overflow-x-hidden">
      {/* 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-3 sm:gap-8">
          {/* Zone 1: Single-line Wordmark */}
          <a
            href={window.location.pathname}
            onClick={(e) => {
              e.preventDefault();
              switchMode('player');
            }}
            className="text-sm sm:text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            主神空间
          </a>

          {/* Zone 2: Clean Single-Line Text Navigation */}
          <nav
            className="flex items-center gap-3.5 sm:gap-6 text-xs sm:text-sm font-medium"
            aria-label="主导航"
          >
            <button
              type="button"
              onClick={() => switchMode('player')}
              className={`py-1 border-b-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                mode === 'player'
                  ? 'border-sky-600 text-slate-900'
                  : 'border-transparent text-slate-500 hover:text-slate-900'
              }`}
            >
              轮回者终端
            </button>
            <button
              type="button"
              onClick={() => switchMode('gm')}
              className={`py-1 border-b-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                mode === 'gm'
                  ? 'border-sky-600 text-slate-900'
                  : 'border-transparent text-slate-500 hover:text-slate-900'
              }`}
            >
              GM 控制台
            </button>
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="hidden sm:block shrink-0">
            <button
              type="button"
              onClick={() => switchMode(mode === 'player' ? 'gm' : 'player')}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {mode === 'player' ? 'GM 后台' : '轮回者端'}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 pb-12">
        {mode === 'player' ? (
          <PlayerTerminal initialCode={initial.code} onNotify={notify} />
        ) : (
          <GmConsole onNotify={notify} onConfirm={setConfirmConfig} />
        )}
      </main>

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      <ConfirmDialog
        config={confirmConfig}
        onClose={() => setConfirmConfig(null)}
      />
    </div>
  );
}
