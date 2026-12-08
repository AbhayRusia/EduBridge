import React from 'react';
import {
  Bot,
  CheckCircle2,
  Cpu,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Wrench,
} from 'lucide-react';
import type { AgentLogEntry, AgentLogType } from '../types/edubridge';

interface AgentActivityLogProps {
  logs: AgentLogEntry[];
  isRunning?: boolean;
  batchProgress?: { completed: number; total: number; label: string } | null;
}

const BADGE_MAP: Record<
  AgentLogType,
  { label: string; classes: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  plan: {
    label: 'PLAN',
    classes: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
    Icon: Sparkles,
  },
  tool_call: {
    label: 'TOOL',
    classes: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
    Icon: Wrench,
  },
  constraint_check: {
    label: 'CHECK',
    classes: 'bg-slate-700/60 text-slate-200 border-slate-600',
    Icon: Cpu,
  },
  error_recovery: {
    label: 'RECOVERED',
    classes: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    Icon: RefreshCw,
  },
  adaptation: {
    label: 'ADAPT',
    classes: 'bg-purple-500/15 text-purple-300 border-purple-500/30',
    Icon: Bot,
  },
  approval_gate: {
    label: 'APPROVAL GATE',
    classes: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    Icon: ShieldAlert,
  },
  success: {
    label: 'DONE',
    classes: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    Icon: CheckCircle2,
  },
};

export const AgentActivityLog: React.FC<AgentActivityLogProps> = ({
  logs,
  isRunning = false,
  batchProgress = null,
}) => {
  return (
    <aside
      aria-label="Live Agent Activity and Decision Log"
      className="flex flex-col rounded-2xl border border-slate-800 bg-slate-900/80 shadow-xl backdrop-blur"
    >
      <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <span
            className={`inline-flex h-2.5 w-2.5 rounded-full ${
              isRunning ? 'animate-pulse bg-emerald-400' : 'bg-indigo-400'
            }`}
            aria-hidden="true"
          />
          <div>
            <h2 className="text-sm font-semibold text-slate-100">
              Agent Activity &amp; Decision Log
            </h2>
            <p className="text-xs text-slate-400">
              {isRunning ? 'Autonomous execution active…' : `${logs.length} autonomous trace events`}
            </p>
          </div>
        </div>
        <span className="rounded-full border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 text-[11px] font-medium text-indigo-300">
          Stateful Agent
        </span>
      </div>

      {batchProgress && batchProgress.total > 0 && (
        <div className="border-b border-slate-800 bg-slate-950/60 px-4 py-2.5">
          <div className="mb-1 flex items-center justify-between text-xs">
            <span className="font-medium text-slate-300">{batchProgress.label}</span>
            <span className="tabular-nums text-indigo-300">
              {batchProgress.completed}/{batchProgress.total}
            </span>
          </div>
          <div
            role="progressbar"
            aria-valuenow={batchProgress.completed}
            aria-valuemin={0}
            aria-valuemax={batchProgress.total}
            className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800"
          >
            <div
              className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-emerald-400 transition-all duration-300"
              style={{
                width: `${Math.round((batchProgress.completed / batchProgress.total) * 100)}%`,
              }}
            />
          </div>
        </div>
      )}

      <div
        aria-live="polite"
        aria-relevant="additions"
        className="max-h-[580px] overflow-y-auto p-3"
      >
        {logs.length === 0 ? (
          <p className="py-8 text-center text-xs text-slate-400">
            Complete or load a student profile to watch EduBridge plan, match, validate, and recover autonomously.
          </p>
        ) : (
          <ol className="space-y-2.5">
            {logs.map((entry) => {
              const meta = BADGE_MAP[entry.type];
              const Icon = meta.Icon;
              return (
                <li
                  key={entry.id}
                  className="rounded-xl border border-slate-800/90 bg-slate-950/70 p-3 text-xs transition hover:border-slate-700"
                >
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold tracking-wide ${meta.classes}`}
                    >
                      <Icon className="h-3 w-3" aria-hidden="true" />
                      {meta.label}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      Stage {entry.stage} · {entry.timestamp}
                    </span>
                  </div>
                  <p className="font-semibold text-slate-100">{entry.title}</p>
                  <p className="mt-1 leading-relaxed text-slate-300">{entry.detail}</p>
                  {entry.toolName && (
                    <p className="mt-1.5 font-mono text-[11px] text-sky-300/90">
                      fn: {entry.toolName}()
                    </p>
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </aside>
  );
};
