import React, { useEffect } from 'react';
import { Bell, X, ArrowLeft, Volume2, Sparkles } from 'lucide-react';

export interface ToastItem {
  id: string;
  title: string;
  body: string;
  type: 'period' | 'duty' | 'system';
  time: string;
}

interface NotificationToastProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
  onNavigateToTab?: (tab: string) => void;
}

export const NotificationToast: React.FC<NotificationToastProps> = ({
  toasts,
  onDismiss,
  onNavigateToTab,
}) => {
  if (toasts.length === 0) return null;

  return (
    <div className="fixed top-20 left-4 z-50 flex flex-col gap-2.5 max-w-sm w-full pointer-events-none print:hidden">
      {toasts.map((toast, idx) => (
        <div
          key={`${toast.id}-${idx}`}
          className="pointer-events-auto bg-slate-900/95 dark:bg-slate-900/95 text-white p-4 rounded-2xl shadow-2xl border border-emerald-500/40 backdrop-blur-md animate-slide-in-left flex items-start justify-between gap-3 text-right"
        >
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0 border border-emerald-500/30">
              <Bell className="w-5 h-5 animate-bounce" />
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-xs text-emerald-300">{toast.title}</span>
                <span className="text-[10px] text-slate-400 font-mono dir-ltr">{toast.time}</span>
              </div>
              <p className="text-xs text-slate-200 leading-relaxed font-medium">{toast.body}</p>
              
              {toast.type === 'period' && onNavigateToTab && (
                <button
                  onClick={() => {
                    onNavigateToTab('timetable');
                    onDismiss(toast.id);
                  }}
                  className="mt-1 text-[11px] font-bold text-emerald-400 hover:text-emerald-300 flex items-center gap-1"
                >
                  <span>عرض الجدول المدرسي</span>
                  <ArrowLeft className="w-3 h-3" />
                </button>
              )}

              {toast.type === 'duty' && onNavigateToTab && (
                <button
                  onClick={() => {
                    onNavigateToTab('supervision');
                    onDismiss(toast.id);
                  }}
                  className="mt-1 text-[11px] font-bold text-amber-400 hover:text-amber-300 flex items-center gap-1"
                >
                  <span>عرض الجدول الإشرافي</span>
                  <ArrowLeft className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>

          <button
            onClick={() => onDismiss(toast.id)}
            className="p-1 hover:bg-white/10 rounded-lg text-slate-400 hover:text-white transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ))}
    </div>
  );
};
