'use client';

import { createStore } from '@/store/createStore';

export type ToastType = 'info' | 'success' | 'warn' | 'error';
export interface Toast { id: number; message: string; type: ToastType }

export const toastStore = createStore<{ toasts: Toast[] }>({ toasts: [] });
let nextId = 1;

export function showToast(message: string, type: ToastType = 'info'): void {
  const id = nextId++;
  toastStore.setState(s => ({ toasts: [...s.toasts, { id, message, type }].slice(-4) }));
  setTimeout(() => {
    toastStore.setState(s => ({ toasts: s.toasts.filter(x => x.id !== id) }));
  }, 2800);
}
