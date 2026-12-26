import { create } from 'zustand';

interface ToastState {
  message: string | null;
  id: number;
  show(message: string): void;
  hide(id: number): void;
}

export const useToast = create<ToastState>((set, get) => ({
  message: null,
  id: 0,
  show: (message) => set({ message, id: get().id + 1 }),
  hide: (id) => {
    if (get().id === id) set({ message: null });
  },
}));

export const toast = (message: string) => useToast.getState().show(message);
