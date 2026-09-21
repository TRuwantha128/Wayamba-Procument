import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../api/client";
import { NOTIFICATIONS_CHANGED, announceNotificationsChanged } from "../utils/notifications";

export function useUnreadCount(pollMs = 30000) {
  const [summary, setSummary] = useState({ unread: 0, byCategory: {} });

  const refresh = useCallback(async () => {
    try {
      const res = await api.get("/notifications/summary");
      setSummary({ unread: Number(res.data?.unread) || 0, byCategory: res.data?.byCategory || {} });
    } catch {}
  }, []);

  useEffect(() => {
    refresh();
    const t = setInterval(refresh, pollMs);
    const onFocus = () => refresh();
    window.addEventListener("focus", onFocus);
    window.addEventListener(NOTIFICATIONS_CHANGED, refresh);
    return () => {
      clearInterval(t);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener(NOTIFICATIONS_CHANGED, refresh);
    };
  }, [refresh, pollMs]);

  return { ...summary, refresh };
}

export function useNotificationList({ unreadOnly = false, category = "all", pageSize = 20, enabled = true } = {}) {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const req = useRef(0);

  const load = useCallback(async (silent = false) => {
    const id = ++req.current;
    if (!silent) setLoading(true);
    setError("");
    try {
      const res = await api.get("/notifications", {
        params: { limit: pageSize, unread: unreadOnly ? "true" : undefined, category },
      });
      if (id !== req.current) return;
      setItems(res.data?.items || []);
      setCursor(res.data?.nextCursor || null);
    } catch {
      if (id === req.current) setError("Couldn't load notifications");
    } finally {
      if (id === req.current) setLoading(false);
    }
  }, [unreadOnly, category, pageSize]);

  const loadMore = useCallback(async () => {
    if (!cursor) return;
    setLoadingMore(true);
    try {
      const res = await api.get("/notifications", {
        params: { limit: pageSize, before: cursor, unread: unreadOnly ? "true" : undefined, category },
      });
      setItems((prev) => [...prev, ...(res.data?.items || [])]);
      setCursor(res.data?.nextCursor || null);
    } catch {
      setError("Couldn't load more notifications");
    } finally {
      setLoadingMore(false);
    }
  }, [cursor, unreadOnly, category, pageSize]);

  useEffect(() => {
    if (enabled) load();
  }, [enabled, load]);

  useEffect(() => {
    if (!enabled) return undefined;
    const onChange = () => load(true);
    window.addEventListener(NOTIFICATIONS_CHANGED, onChange);
    return () => window.removeEventListener(NOTIFICATIONS_CHANGED, onChange);
  }, [enabled, load]);

  const open = useCallback(async (n, after) => {
    let link = n.link;
    setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, is_read: true } : x)));
    try {
      const res = await api.post(`/notifications/${n.id}/open`);
      link = res.data?.link || link;
    } catch {}
    announceNotificationsChanged();
    if (after) after();
    if (link) navigate(link);
  }, [navigate]);

  const toggleRead = useCallback(async (n) => {
    const next = !n.is_read;
    setItems((prev) =>
      unreadOnly && next
        ? prev.filter((x) => x.id !== n.id)
        : prev.map((x) => (x.id === n.id ? { ...x, is_read: next } : x))
    );
    try {
      await api.patch(`/notifications/${n.id}/${next ? "read" : "unread"}`);
    } catch {}
    announceNotificationsChanged();
  }, [unreadOnly]);

  const remove = useCallback(async (n) => {
    setItems((prev) => prev.filter((x) => x.id !== n.id));
    try {
      await api.delete(`/notifications/${n.id}`);
    } catch {}
    announceNotificationsChanged();
  }, []);

  const markAllRead = useCallback(async () => {
    setItems((prev) => (unreadOnly ? [] : prev.map((x) => ({ ...x, is_read: true }))));
    try {
      await api.patch("/notifications/read-all");
    } catch {}
    announceNotificationsChanged();
  }, [unreadOnly]);

  return { items, loading, loadingMore, error, hasMore: !!cursor, load, loadMore, open, toggleRead, remove, markAllRead };
}
