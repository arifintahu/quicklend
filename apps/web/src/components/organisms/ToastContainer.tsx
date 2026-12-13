'use client';

import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useToast } from '@/contexts/ToastContext';
import { CheckCircle, Loader2, XCircle, Info, X } from 'lucide-react';

const ICONS: Record<string, React.ReactNode> = {
    pending: <Loader2 size={18} className="animate-spin text-ink" aria-hidden="true" />,
    success: <CheckCircle size={18} className="text-earn" aria-hidden="true" />,
    error: <XCircle size={18} className="text-risk" aria-hidden="true" />,
    info: <Info size={18} className="text-ink" aria-hidden="true" />,
};

const EDGE: Record<string, string> = {
    pending: 'border-l-ink',
    success: 'border-l-earn',
    error: 'border-l-risk',
    info: 'border-l-ink',
};

export const ToastContainer: React.FC = () => {
    const { toasts, removeToast } = useToast();

    return (
        <div
            aria-live="polite"
            className="pointer-events-none fixed bottom-20 right-4 z-[200] flex flex-col gap-3 md:bottom-6 md:right-6"
        >
            <AnimatePresence>
                {toasts.map((toast) => (
                    <motion.div
                        key={toast.id}
                        initial={{ opacity: 0, x: 100 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: 100 }}
                        transition={{ duration: 0.2 }}
                        role={toast.type === 'error' ? 'alert' : 'status'}
                        className={`pointer-events-auto flex min-w-[280px] max-w-[360px] items-start gap-3 rounded-xl border border-l-4 border-line bg-card p-4 text-ink shadow-[0_8px_24px_rgba(16,24,20,0.12)] ${EDGE[toast.type]}`}
                    >
                        <div className="mt-0.5 shrink-0">{ICONS[toast.type]}</div>
                        <div className="min-w-0 flex-1">
                            <div className="text-sm font-semibold">{toast.title}</div>
                            {toast.message && <div className="mt-1 text-[13px] text-ink-muted">{toast.message}</div>}
                        </div>
                        <button
                            type="button"
                            onClick={() => removeToast(toast.id)}
                            aria-label="Dismiss"
                            className="-m-2 inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-ink-muted hover:text-ink focus-visible:outline-3 focus-visible:outline-ink"
                        >
                            <X size={16} aria-hidden="true" />
                        </button>
                    </motion.div>
                ))}
            </AnimatePresence>
        </div>
    );
};
