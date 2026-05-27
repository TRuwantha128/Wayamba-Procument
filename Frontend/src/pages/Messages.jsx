import { useState, useEffect, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Send, Search, MessageSquare, ArrowLeft } from "lucide-react";
import api from "../api/client";
import "./Messages.css";

const ROLE_LABELS = {
  REQUESTING_OFFICER: "Requesting Officer",
  DIRECTOR_ICT_KULIYAPITIYA: "Director ICT (Kuliyapitiya)",
  DIRECTOR_ICT_MAKANDURA: "Director ICT (Makandura)",
  MAINTENANCE_ENGINEER: "Maintenance Engineer",
  SPECIFICATION_CHECKER: "Specification Checker",
  DEAN: "Dean",
  REGISTRAR: "Registrar",
  BURSAR: "Bursar",
  VICE_CHANCELLOR: "Vice Chancellor",
  SUPPLY_BRANCH: "Supply Branch",
  SUBJECT_CLERK: "Subject Clerk",
};

function timeAgo(dateStr) {
  const now = new Date();
  const date = new Date(dateStr);
  const diff = Math.floor((now - date) / 1000);
  if (diff < 60) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

function formatTime(dateStr) {
  return new Date(dateStr).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function formatDate(dateStr) {
  const date = new Date(dateStr);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return "Today";
  if (date.toDateString() === yesterday.toDateString()) return "Yesterday";
  return date.toLocaleDateString();
}

function getInitials(name) {
  if (!name) return "U";
  return name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2);
}

export default function Messages({ user }) {
  const { userId } = useParams();
  const navigate = useNavigate();

  const [conversations, setConversations] = useState([]);
  const [allUsers, setAllUsers] = useState([]);
  const [messages, setMessages] = useState([]);
  const [activeUser, setActiveUser] = useState(null);
  const [content, setContent] = useState("");
  const [search, setSearch] = useState("");
  const [showNewChat, setShowNewChat] = useState(false);
  const [sending, setSending] = useState(false);
  const bottomRef = useRef(null);
  const pollRef = useRef(null);

  useEffect(() => {
    loadConversations();
    loadAllUsers();
  }, []);

  useEffect(() => {
    if (userId) {
      openConversation(Number(userId));
    }
  }, [userId, allUsers]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    if (activeUser) {
      pollRef.current = setInterval(() => {
        loadMessages(activeUser.id);
      }, 5000);
    }
    return () => clearInterval(pollRef.current);
  }, [activeUser]);

  const loadConversations = async () => {
    try {
      const res = await api.get("/messages/conversations");
      const data = res.data.data || res.data;
      setConversations(Array.isArray(data) ? data : []);
    } catch {}
  };

  const loadAllUsers = async () => {
    try {
      const res = await api.get("/messages/users");
      const data = res.data.data || res.data;
      setAllUsers(Array.isArray(data) ? data : []);
    } catch {}
  };

  const loadMessages = async (otherUserId) => {
    try {
      const res = await api.get(`/messages/conversations/${otherUserId}`);
      const data = res.data.data || res.data;
      setMessages(Array.isArray(data) ? data : []);
      loadConversations();
    } catch {}
  };

  const openConversation = (otherUserId) => {
    const found = allUsers.find((u) => u.id === otherUserId);
    if (found) {
      setActiveUser(found);
      loadMessages(otherUserId);
      setShowNewChat(false);
      navigate(`/messages/${otherUserId}`, { replace: true });
    }
  };

  const handleSend = async (e) => {
    e.preventDefault();
    if (!content.trim() || !activeUser || sending) return;
    setSending(true);
    try {
      await api.post(`/messages/conversations/${activeUser.id}`, { content });
      setContent("");
      await loadMessages(activeUser.id);
    } catch {} finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend(e);
    }
  };

  const filteredConversations = conversations.filter((c) =>
    c.other_name?.toLowerCase().includes(search.toLowerCase())
  );

  const filteredUsers = allUsers.filter(
    (u) =>
      u.full_name?.toLowerCase().includes(search.toLowerCase()) &&
      !conversations.find((c) => c.other_user_id === u.id)
  );

  let lastDateLabel = "";

  return (
    <div className="messages-page">
      <div className="msg-sidebar">
        <div className="msg-sidebar-header">
          <h2>Messages</h2>
          <button className="msg-new-btn" onClick={() => { setShowNewChat(true); setSearch(""); }}>
            <MessageSquare size={16} /> New
          </button>
        </div>

        <div className="msg-search">
          <Search size={15} />
          <input
            type="text"
            placeholder="Search people..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="msg-list">
          {showNewChat && (
            <div className="msg-section-label">All Users</div>
          )}

          {showNewChat
            ? allUsers
                .filter((u) => u.full_name?.toLowerCase().includes(search.toLowerCase()))
                .map((u) => (
                  <div
                    key={u.id}
                    className={`msg-list-item ${activeUser?.id === u.id ? "active" : ""}`}
                    onClick={() => openConversation(u.id)}
                  >
                    <div className="msg-avatar">{getInitials(u.full_name)}</div>
                    <div className="msg-list-info">
                      <span className="msg-list-name">{u.full_name}</span>
                      <span className="msg-list-role">{ROLE_LABELS[u.role] || u.role}</span>
                    </div>
                  </div>
                ))
            : (
              <>
                {filteredConversations.length === 0 && filteredUsers.length === 0 && (
                  <div className="msg-empty-list">No conversations yet.<br />Click New to start one.</div>
                )}
                {filteredConversations.map((c) => (
                  <div
                    key={c.other_user_id}
                    className={`msg-list-item ${activeUser?.id === c.other_user_id ? "active" : ""}`}
                    onClick={() => openConversation(c.other_user_id)}
                  >
                    <div className="msg-avatar">{getInitials(c.other_name)}</div>
                    <div className="msg-list-info">
                      <div className="msg-list-top">
                        <span className="msg-list-name">{c.other_name}</span>
                        <span className="msg-list-time">{timeAgo(c.last_message_at)}</span>
                      </div>
                      <div className="msg-list-bottom">
                        <span className="msg-list-preview">{c.last_message}</span>
                        {c.unread_count > 0 && (
                          <span className="msg-unread-badge">{c.unread_count}</span>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </>
            )}
        </div>
      </div>

      <div className="msg-main">
        {!activeUser ? (
          <div className="msg-empty-state">
            <MessageSquare size={48} />
            <h3>Select a conversation</h3>
            <p>Choose from your conversations or start a new one</p>
          </div>
        ) : (
          <>
            <div className="msg-chat-header">
              <button className="msg-back-btn" onClick={() => { setActiveUser(null); navigate("/messages"); }}>
                <ArrowLeft size={18} />
              </button>
              <div className="msg-avatar">{getInitials(activeUser.full_name)}</div>
              <div>
                <div className="msg-chat-name">{activeUser.full_name}</div>
                <div className="msg-chat-role">{ROLE_LABELS[activeUser.role] || activeUser.role}</div>
              </div>
            </div>

            <div className="msg-messages">
              {messages.length === 0 && (
                <div className="msg-no-messages">No messages yet. Say hello!</div>
              )}
              {messages.map((m, idx) => {
                const isMine = m.sender_id === user?.id;
                const dateLabel = formatDate(m.created_at);
                const showDate = dateLabel !== lastDateLabel;
                lastDateLabel = dateLabel;
                return (
                  <div key={m.id}>
                    {showDate && (
                      <div className="msg-date-divider"><span>{dateLabel}</span></div>
                    )}
                    <div className={`msg-bubble-row ${isMine ? "mine" : "theirs"}`}>
                      {!isMine && (
                        <div className="msg-avatar msg-avatar-sm">{getInitials(m.sender_name)}</div>
                      )}
                      <div className={`msg-bubble ${isMine ? "msg-bubble-mine" : "msg-bubble-theirs"}`}>
                        <p>{m.content}</p>
                        <span className="msg-time">{formatTime(m.created_at)}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
              <div ref={bottomRef} />
            </div>

            <form className="msg-input-bar" onSubmit={handleSend}>
              <textarea
                className="msg-input"
                placeholder="Type a message... (Enter to send)"
                value={content}
                onChange={(e) => setContent(e.target.value)}
                onKeyDown={handleKeyDown}
                rows={1}
              />
              <button className="msg-send-btn" type="submit" disabled={sending || !content.trim()}>
                <Send size={18} />
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}