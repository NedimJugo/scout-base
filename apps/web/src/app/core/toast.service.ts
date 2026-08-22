import { Injectable, signal } from '@angular/core';

export type ToastVariant = 'success' | 'warning' | 'error';

export interface ToastItem {
  id: string;
  variant: ToastVariant;
  stamp: string;
  message: string;
}

const DEFAULT_STAMPS: Record<ToastVariant, string> = {
  success: 'EVIDENTIRANO',
  warning: 'NAPOMENA',
  error: 'GREŠKA',
};

@Injectable({ providedIn: 'root' })
export class ToastService {
  readonly toasts = signal<ToastItem[]>([]);

  show(message: string, variant: ToastVariant = 'success', stamp?: string): void {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    this.toasts.update((prev) => [
      ...prev,
      { id, variant, stamp: stamp ?? DEFAULT_STAMPS[variant], message },
    ]);
    window.setTimeout(() => this.remove(id), 4500);
  }

  remove(id: string): void {
    this.toasts.update((prev) => prev.filter((t) => t.id !== id));
  }
}
