import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/**
 * Formats ISO date strings (D1), Date instances, epoch timestamps, or Firestore Timestamps.
 */
export function formatDisplayDate(value: unknown, fallback = ''): string {
  if (!value) return fallback;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? fallback : value.toLocaleDateString();
  }
  if (typeof value === 'string' || typeof value === 'number') {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? fallback : parsed.toLocaleDateString();
  }
  if (typeof value === 'object') {
    const record = value as { seconds?: unknown; toDate?: () => Date };
    if (typeof record.toDate === 'function') {
      const date = record.toDate();
      return Number.isNaN(date.getTime()) ? fallback : date.toLocaleDateString();
    }
    if (typeof record.seconds === 'number') {
      const date = new Date(record.seconds * 1000);
      return Number.isNaN(date.getTime()) ? fallback : date.toLocaleDateString();
    }
  }
  return fallback;
}
