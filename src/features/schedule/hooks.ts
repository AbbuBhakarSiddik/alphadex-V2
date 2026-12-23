import { useState, useEffect, useCallback, useMemo } from "react";
import type { StudyScheduleItem } from "./types";
import {
  fetchSchedule,
  addScheduleItem,
  toggleComplete,
  deleteScheduleItem,
  generatePlan,
} from "./api";

/**
 * Parses a YYYY-MM-DD date string in LOCAL time so dates never shift by 1 day
 * due to UTC midnight interpretation.
 */
export function parseLocalDate(dateString?: string | null): Date | null {
  if (!dateString || !/^\d{4}-\d{2}-\d{2}$/.test(dateString)) return null;
  const [y, m, d] = dateString.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  if (
    Number.isNaN(dt.getTime()) ||
    dt.getFullYear() !== y ||
    dt.getMonth() !== m - 1 ||
    dt.getDate() !== d
  ) {
    return null;
  }
  return dt;
}

export function formatLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function useSchedule() {
  const [items, setItems] = useState<StudyScheduleItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadSchedule = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await fetchSchedule();
      setItems(data);
    } catch (err: any) {
      setError(err?.message || "Failed to load study schedule");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSchedule();
  }, [loadSchedule]);

  const groupedByDate = useMemo(() => {
    const map: Record<string, StudyScheduleItem[]> = {};
    for (const item of items) {
      const date = item.scheduled_date || "Undated";
      if (!map[date]) {
        map[date] = [];
      }
      map[date].push(item);
    }
    return map;
  }, [items]);

  const sortedDates = useMemo(() => Object.keys(groupedByDate).sort(), [groupedByDate]);

  const upcomingThisWeekCount = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const endOfWeek = new Date(today);
    endOfWeek.setDate(today.getDate() + 7);

    return items.filter((item) => {
      if (item.completed) return false;
      const d = parseLocalDate(item.scheduled_date);
      return d !== null && d >= today && d <= endOfWeek;
    }).length;
  }, [items]);

  const completedCount = useMemo(
    () => items.filter((i) => i.completed).length,
    [items]
  );

  const nextSession = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const upcoming = items
      .filter((i) => {
        if (i.completed) return false;
        const d = parseLocalDate(i.scheduled_date);
        return d !== null && d >= today;
      })
      .sort((a, b) => a.scheduled_date.localeCompare(b.scheduled_date));
    return upcoming[0] ?? items.find((i) => !i.completed) ?? null;
  }, [items]);

  const add = useCallback(
    async (
      title: string,
      topic: string,
      scheduledDate: string,
      durationMinutes: number
    ) => {
      try {
        const newItem = await addScheduleItem(
          title,
          topic,
          scheduledDate,
          durationMinutes
        );
        setItems((prev) =>
          [...prev, newItem].sort((a, b) => {
            const cmp = a.scheduled_date.localeCompare(b.scheduled_date);
            if (cmp !== 0) return cmp;
            return (a.created_at || "").localeCompare(b.created_at || "");
          })
        );
        return newItem;
      } catch (err: any) {
        setError(err?.message || "Failed to add study session");
        throw err;
      }
    },
    []
  );

  const toggle = useCallback(
    async (id: string) => {
      const target = items.find((i) => i.id === id);
      if (!target) return;

      const newCompleted = !target.completed;
      setItems((prev) =>
        prev.map((item) =>
          item.id === id ? { ...item, completed: newCompleted } : item
        )
      );

      try {
        await toggleComplete(id, newCompleted);
      } catch (err: any) {
        setItems((prev) =>
          prev.map((item) =>
            item.id === id ? { ...item, completed: target.completed } : item
          )
        );
        setError(err?.message || "Failed to update item status");
        throw err;
      }
    },
    [items]
  );

  const remove = useCallback(
    async (id: string) => {
      const previous = items;
      setItems((prev) => prev.filter((i) => i.id !== id));

      try {
        await deleteScheduleItem(id);
      } catch (err: any) {
        setItems(previous);
        setError(err?.message || "Failed to delete item");
        throw err;
      }
    },
    [items]
  );

  const generateAIPlan = useCallback(
    async (daysAhead = 7, goal?: string) => {
      setIsGenerating(true);
      setError(null);
      try {
        const res = await generatePlan(daysAhead, goal);
        if (!res.success || !res.items) {
          throw new Error(res.reason || "Couldn't generate a plan, try again");
        }
        await loadSchedule();
        return res.items;
      } catch (err: any) {
        const msg = err?.message || "Couldn't generate a plan, try again";
        setError(msg);
        throw err;
      } finally {
        setIsGenerating(false);
      }
    },
    [loadSchedule]
  );

  return {
    items,
    groupedByDate,
    sortedDates,
    upcomingThisWeekCount,
    completedCount,
    nextSession,
    isLoading,
    isGenerating,
    error,
    add,
    toggle,
    remove,
    generateAIPlan,
    refresh: loadSchedule,
  };
}
