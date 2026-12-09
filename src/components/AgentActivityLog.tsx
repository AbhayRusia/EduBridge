import React from 'react';
import {
  Bot,
  CheckCircle2,
  Cpu,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import type { AgentLogEntry, AgentLogType } from '../types/edubridge';

interface AgentActivityLogProps {
  logs: AgentLogEntry[];
  isRunning?: boolean;
  batchProgress?: { completed: number; total: number; label: string } | null;
  onClose?: () => void;
}

const BADGE_MAP: Record<
  AgentLogType,
  { label: string; classes: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  plan: {
    label: 'Plan',
    classes: 'bg-blue-50 text-blue-800 border-blue-200',
    Icon: Sparkles,
  },
  tool_call: {
    label: 'Tool',
    classes: 'bg-sky-50 text-sky-800 border-sky-200',
    Icon: Wrench,
  },
  constraint_check: {
    label: 'Check',
    classes: 'bg-slate-100 text-slate-700 border-slate-200',
    Icon: Cpu,
  },
  error_recovery: {
    label: 'Recovered',
    classes: 'bg-amber-50 text-amber-800 border-amber-200',
    Icon: RefreshCw,
  },
  adaptation: {
    label: 'Adapted',
    classes: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    Icon: Bot,
  },
  approval_gate: {
    label: 'Approval Gate',
    classes: 'bg-rose-50 text-rose-800 border-rose-200',
    Icon: ShieldAlert,
  },
  success: {
    label: 'Completed',
    classes: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    Icon: CheckCircle2,
  },
};

export const AgentActivityLog: React.FC<AgentActivityLogProps> = ({
  logs,
  isRunning = false,
  batchProgress = null,
  onClose,
}) => {
  return (
    <aside
      aria-label="Agent Activity and Decision Log"
      className="flex h-full flex-col bg-white text-slate-900"
    >
      <div className="flex items-center justify-between border-b border-slate-200 bg-[#0F2744] px-5 py-4 text-white">
        <div>
          <h2 className="text-sm font-semibold text-white">Agent Activity Log</h2>
          <p className="text-xs text-slate-300 tabular-nums">
            {isRunning ? 'Autonomous execution running…' : `${logs.length} recorded trace events`}
          </p>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close agent activity log"
            className="rounded-lg p-1.5 text-slate-300 transition hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {batchProgress && batchProgress.total > 0 && (
        <div className="border-b border-slate-200 bg-slate-50 px-5 py-3">
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <span className="font-medium text-slate-700">{batchProgress.label}</span>
            <span className="font-mono font-semibold text-blue-700 tabular-nums">
              {batchProgress.completed}/{batchProgress.total}
            </span>
          </div>
          <div
            role="progressbar"
            aria-valuenow={batchProgress.completed}
            aria-valuemin={0}
            aria-valuemax={batchProgress.total}
            className="h-2 w-full overflow-hidden rounded-full bg-slate-200"
          >
            <div
              className="h-full rounded-full bg-emerald-600 transition-all duration-300"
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
        className="flex-1 overflow-y-auto p-4"
      >
        {logs.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-600">
            Register a profile, run matching, or launch the auto-apply agent to inspect every planning, recovery, and approval decision here.
          </div>
        ) : (
          <ol className="space-y-3">
            {logs.map((entry) => {
              const meta = BADGE_MAP[entry.type];
              const Icon = meta.Icon;
              return (
                <li
                  key={entry.id}
                  className="rounded-xl border border-slate-200 bg-white p-3.5 text-xs"
                >
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${meta.classes}`}
                    >
                      <Icon className="h-3 w-3" aria-hidden="true" />
                      {meta.label}
                    </span>
                    <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                      Step {entry.stage} · {entry.timestamp}
                    </span>
                  </div>
                  <p className="font-semibold text-slate-900">{entry.title}</p>
                  <p className="mt-1 leading-relaxed text-slate-600">{entry.detail}</p>
                  {entry.toolName && (
                    <p className="mt-1.5 font-mono text-[11px] text-blue-700">
                      {entry.toolName}()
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
