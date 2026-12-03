import { toast } from '@/components/ui/toast';

export type ToastType = 'success' | 'info' | 'warning' | 'error';

export function notify(title: string, description?: string, type: ToastType = 'info') {
  toast.add({ title, description, type });
}
