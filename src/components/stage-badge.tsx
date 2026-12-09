import type { ApplicationStage } from '@/modules/ledger';

const STAGE_STYLES: Record<ApplicationStage, string> = {
  applied: 'bg-slate-100 text-slate-700 ring-slate-200',
  interviewing: 'bg-sky-50 text-sky-700 ring-sky-200',
  offer: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  rejected: 'bg-rose-50 text-rose-700 ring-rose-200',
  withdrawn: 'bg-zinc-100 text-zinc-600 ring-zinc-200',
};

/** Pill badge displaying the application's current stage. */
export function StageBadge({ stage }: { stage: ApplicationStage }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ring-1 ring-inset ${STAGE_STYLES[stage]}`}
    >
      {stage}
    </span>
  );
}
