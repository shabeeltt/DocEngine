import { useRef, useState } from "react";

// undo and redo for one value, used by the editor for the whole template

export interface History<T> {
  past: T[];
  present: T;
  future: T[];
}

const MAX_STEPS = 50;

// record a change. when merge is true the change joins the last step (typing in one field)
export function pushHistory<T>(history: History<T>, next: T, merge: boolean): History<T> {
  if (next === history.present) return history;
  return {
    past: merge ? history.past : [...history.past, history.present].slice(-MAX_STEPS),
    present: next,
    future: [],
  };
}

export function undoHistory<T>(history: History<T>): History<T> {
  if (history.past.length === 0) return history;
  return {
    past: history.past.slice(0, -1),
    present: history.past[history.past.length - 1],
    future: [history.present, ...history.future],
  };
}

export function redoHistory<T>(history: History<T>): History<T> {
  if (history.future.length === 0) return history;
  return {
    past: [...history.past, history.present],
    present: history.future[0],
    future: history.future.slice(1),
  };
}

// changes with the same group key less than a second apart become one undo step
const MERGE_WINDOW_MS = 1000;

export function useUndoHistory<T>(initial: T) {
  const [history, setHistory] = useState<History<T>>({ past: [], present: initial, future: [] });
  const lastChange = useRef({ group: "", time: 0 });

  const set = (update: T | ((previous: T) => T), group = "") => {
    const now = Date.now();
    const merge = group !== "" && group === lastChange.current.group && now - lastChange.current.time < MERGE_WINDOW_MS;
    lastChange.current = { group, time: now };
    setHistory((h) => {
      const next = typeof update === "function" ? (update as (previous: T) => T)(h.present) : update;
      return pushHistory(h, next, merge);
    });
  };

  const undo = () => {
    lastChange.current = { group: "", time: 0 };
    setHistory(undoHistory);
  };

  const redo = () => {
    lastChange.current = { group: "", time: 0 };
    setHistory(redoHistory);
  };

  return {
    value: history.present,
    set,
    undo,
    redo,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
  };
}
