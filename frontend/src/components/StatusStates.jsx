import React from 'react';
import { AlertCircle, CheckCircle2, Info, Loader2 } from 'lucide-react';

export function LoadingState({ message = 'Loading your academic & career data...' }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 px-4 text-center">
      <div className="w-12 h-12 rounded-2xl bg-[#EFF6FF] border border-[#DBEAFE] flex items-center justify-center mb-4">
        <Loader2 className="w-6 h-6 text-[#2563EB] animate-spin" />
      </div>
      <p className="text-sm font-medium text-[#475569]">{message}</p>
    </div>
  );
}

export function ErrorBanner({ message, onRetry }) {
  if (!message) return null;
  return (
    <div className="rounded-xl bg-[#EFF6FF] border border-[#93C5FD] p-4 flex items-start justify-between gap-4">
      <div className="flex items-start gap-3">
        <AlertCircle className="w-5 h-5 text-[#1D4ED8] shrink-0 mt-0.5" />
        <div>
          <p className="text-sm font-semibold text-[#0F172A]">Action could not be completed</p>
          <p className="text-sm text-[#475569] mt-0.5">{message}</p>
        </div>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="px-3 py-1.5 rounded-lg bg-white border border-[#DBEAFE] text-xs font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE] transition-colors shrink-0"
        >
          Retry
        </button>
      )}
    </div>
  );
}

export function SuccessBanner({ message, onDismiss }) {
  if (!message) return null;
  return (
    <div className="rounded-xl bg-[#EFF6FF] border border-[#DBEAFE] p-4 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3">
        <CheckCircle2 className="w-5 h-5 text-[#2563EB] shrink-0" />
        <p className="text-sm font-medium text-[#0F172A]">{message}</p>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className="text-xs font-semibold text-[#475569] hover:text-[#0F172A]"
        >
          Dismiss
        </button>
      )}
    </div>
  );
}

export function EmptyState({ icon: Icon, title, description, actionLabel, onAction }) {
  return (
    <div className="sp-card p-10 text-center flex flex-col items-center justify-center">
      <div className="w-14 h-14 rounded-2xl bg-[#EFF6FF] border border-[#DBEAFE] flex items-center justify-center text-[#2563EB] mb-4">
        {Icon ? <Icon className="w-7 h-7" /> : <Info className="w-7 h-7" />}
      </div>
      <h3 className="text-base font-semibold text-[#0F172A]">{title}</h3>
      <p className="text-sm text-[#475569] max-w-md mt-1.5">{description}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-5 px-5 py-2.5 rounded-xl sp-btn-primary text-sm font-semibold cursor-pointer"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function SetupConfigAlert() {
  return (
    <div className="rounded-xl bg-[#EFF6FF] border border-[#93C5FD] p-4 text-left">
      <div className="flex items-start gap-3">
        <Info className="w-5 h-5 text-[#1D4ED8] shrink-0 mt-0.5" />
        <div className="text-xs text-[#334155] space-y-1">
          <p className="font-semibold text-[#0F172A]">Supabase configuration required</p>
          <p>
            Set <code className="px-1 py-0.5 bg-white rounded border border-[#DBEAFE]">VITE_SUPABASE_URL</code> and{' '}
            <code className="px-1 py-0.5 bg-white rounded border border-[#DBEAFE]">VITE_SUPABASE_ANON_KEY</code> in{' '}
            <code className="px-1 py-0.5 bg-white rounded border border-[#DBEAFE]">frontend/.env</code> (and matching
            backend credentials in <code className="px-1 py-0.5 bg-white rounded border border-[#DBEAFE]">backend/.env</code>)
            to enable live authentication and persistence.
          </p>
        </div>
      </div>
    </div>
  );
}
