/**
 * Local history — diagnoses stored in localStorage, viewable offline.
 * No network, no Firestore (stretch goal). Safe to call in Node (no-op).
 */

import type { Diagnosis } from './schema.ts';

export interface HistoryEntry {
  id: string;
  createdAt: number; // epoch ms
  imageName: string;
  /** small data-URL thumbnail (downscaled at save time by the caller) */
  imageDataUrl: string | null;
  diagnosis: Diagnosis;
  /** 'on_device' | 'in_cloud' | 'mock' | 'rules' — as reported by the AI layer */
  source: string;
  latencyMs: number;
}

export const HISTORY_KEY = 'leafdoc.history.v1';
export const MAX_ENTRIES = 50;

function storageAvailable(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage !== null;
  } catch {
    return false;
  }
}

export function loadHistory(): HistoryEntry[] {
  if (!storageAvailable()) return [];
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (e): e is HistoryEntry =>
        typeof e === 'object' && e !== null && typeof (e as HistoryEntry).id === 'string',
    );
  } catch {
    return [];
  }
}

export function saveHistory(entries: HistoryEntry[]): void {
  if (!storageAvailable()) return;
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(entries.slice(0, MAX_ENTRIES)));
  } catch {
    // Storage full / private mode — history is best-effort.
  }
}

export function addHistoryEntry(entry: HistoryEntry): HistoryEntry[] {
  const entries = [entry, ...loadHistory()].slice(0, MAX_ENTRIES);
  saveHistory(entries);
  return entries;
}

export function removeHistoryEntry(id: string): HistoryEntry[] {
  const entries = loadHistory().filter((e) => e.id !== id);
  saveHistory(entries);
  return entries;
}

export function clearHistory(): void {
  if (!storageAvailable()) return;
  try {
    localStorage.removeItem(HISTORY_KEY);
  } catch {
    // ignore
  }
}
