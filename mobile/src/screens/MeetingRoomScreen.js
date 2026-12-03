import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { api } from "../api";
import { createSocket } from "../socket";
import { KIND_DOT, MEETING_STATUS_DOT, colors, styles } from "../theme";
import { AvatarTile, Chip, ErrorBox, GhostButton, Loading, PrimaryButton, StatusLine } from "../components";

export default function MeetingRoomScreen({ route }) {
  const id = route.params.id;
  const [meeting, setMeeting] = useState(null);
  const [members, setMembers] = useState([]);
  const [messages, setMessages] = useState([]);
  const [agentStates, setAgentStates] = useState({});
  const [draft, setDraft] = useState("");
  const [respondIds, setRespondIds] = useState([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const scrollRef = useRef(null);
  const statusRef = useRef(null);
  statusRef.current = meeting ? meeting.status : null;

  const load = useCallback(async () => {
    try {
      const d = await api("/api/meetings/" + id);
      setMeeting(d.meeting);
      setMembers(d.members);
      setMessages(d.messages);
    } catch (e) {
      setError(e.message);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  // Live updates over Socket.IO (room "meeting:<id>").
  useEffect(() => {
    const socket = createSocket();
    socket.on("connect", () => socket.emit("meeting:join", id));
    socket.on("meeting:message", (msg) => {
      setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
    });
    socket.on("meeting:status", ({ status }) => {
      setMeeting((m) => (m ? { ...m, status } : m));
      if (status === "ended") load();
    });
    socket.on("meeting:agent", ({ agentId, state }) => {
      setAgentStates((prev) => ({ ...prev, [agentId]: state }));
    });
    socket.on("meeting:report", ({ summary }) => {
      setMeeting((m) => (m ? { ...m, summary } : m));
    });
    return () => {
      socket.disconnect();
    };
  }, [id, load]);

  // Polling fallback while the meeting is live or paused.
  useEffect(() => {
    const t = setInterval(() => {
      if (statusRef.current === "live" || statusRef.current === "paused") load();
    }, 5000);
    return () => clearInterval(t);
  }, [load]);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) {
      const t = setTimeout(() => el.scrollToEnd({ animated: true }), 60);
      return () => clearTimeout(t);
    }
  }, [messages]);

  async function act(action) {
    setBusy(true);
    setError("");
    try {
      const r = await api(`/api/meetings/${id}/${action}`, { method: "POST" });
      setMeeting(r.meeting);
      if (action === "end") await load();
    } catch (e) {
      setError(e.message);
    }
    setBusy(false);
  }

  function endMeeting() {
    Alert.alert("End this meeting?", "The final report will be generated.", [
      { text: "Cancel", style: "cancel" },
      { text: "End meeting", style: "destructive", onPress: () => act("end") },
    ]);
  }

  async function send() {
    if (!draft.trim()) return;
    setSending(true);
    setError("");
    try {
      const r = await api(`/api/meetings/${id}/messages`, {
        method: "POST",
        body: JSON.stringify({
          body: draft.trim(),
          ...(meeting.mode === "directed" && respondIds.length ? { respondAgentIds: respondIds } : {}),
        }),
      });
      setMessages((prev) => {
        const seen = new Set(prev.map((m) => m.id));
        const add = [r.message, ...(r.replies || [])].filter((m) => m && !seen.has(m.id));
        return [...prev, ...add];
      });
      setDraft("");
      setRespondIds([]);
      if (meeting.mode === "directed") await load();
    } catch (err) {
      setError(err.message);
    }
    setSending(false);
  }

  if (!meeting) {
    return (
      <View style={[styles.screen, styles.content]}>
        {error ? <ErrorBox message={error} /> : <Loading text="Loading meeting…" />}
      </View>
    );
  }

  const memberById = Object.fromEntries(members.map((m) => [m.id, m]));

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={88}
    >
      <ScrollView ref={scrollRef} style={styles.screen} contentContainerStyle={styles.content}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <Text style={{ color: colors.ink, fontSize: 20, fontWeight: "600", flexShrink: 1 }}>{meeting.title}</Text>
          <Text style={styles.monoText}>{meeting.mode}</Text>
          <StatusLine dotColor={MEETING_STATUS_DOT[meeting.status]} text={meeting.status} />
        </View>
        {meeting.objective ? <Text style={[styles.body, { marginTop: 6 }]}>{meeting.objective}</Text> : null}
        <Text style={[styles.monoText, { marginTop: 6 }]}>
          Limits: {meeting.maxRounds} rounds · {meeting.maxResponses} responses · {meeting.maxDurationSec}s ·{" "}
          {Number(meeting.tokenBudget).toLocaleString()} tokens · {meeting.maxConcurrent} concurrent
        </Text>

        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 14 }}>
          {(meeting.status === "scheduled" || meeting.status === "paused") && (
            <View style={{ minWidth: 110 }}>
              <PrimaryButton
                title={meeting.status === "paused" ? "Resume" : "Start"}
                onPress={() => act(meeting.status === "paused" ? "resume" : "start")}
                busy={busy}
              />
            </View>
          )}
          {meeting.status === "live" && (
            <GhostButton title="Pause" onPress={() => act("pause")} disabled={busy} />
          )}
          {meeting.status !== "ended" && (
            <GhostButton title="End" onPress={endMeeting} disabled={busy} danger />
          )}
        </View>

        <View style={{ marginTop: 14 }}>
          <ErrorBox message={error} />
        </View>

        <Text style={[styles.h2, { marginBottom: 10 }]}>Participants</Text>
        <View style={styles.card}>
          {members.length === 0 && <Text style={styles.small}>No participants.</Text>}
          {members.map((m) => {
            const thinking = agentStates[m.id] === "thinking";
            return (
              <View
                key={m.id}
                style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 6 }}
              >
                <AvatarTile avatar={m.avatar} name={m.displayName} size={36} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={{ color: colors.ink, fontSize: 14, fontWeight: "500" }} numberOfLines={1}>
                    {m.displayName}
                  </Text>
                  <Text style={styles.small} numberOfLines={1}>
                    {m.jobTitle || "No title"}
                    {m.departmentName ? ` · ${m.departmentName}` : ""}
                  </Text>
                  <Text style={styles.monoText}>
                    {m.messageCount} msgs · {Number(m.tokenCount).toLocaleString()} tokens
                  </Text>
                </View>
                {thinking ? (
                  <StatusLine dotColor={colors.amber} text="Thinking" />
                ) : (
                  <StatusLine dotColor={m.ready ? colors.primary : colors.muted} text={m.ready ? "Idle" : "No connection"} />
                )}
              </View>
            );
          })}
        </View>

        <Text style={[styles.h2, { marginBottom: 10 }]}>Discussion</Text>
        {messages.length === 0 && (
          <Text style={[styles.small, { textAlign: "center", paddingVertical: 20 }]}>
            No messages yet. {meeting.status === "scheduled" ? "Start the meeting to begin the discussion." : ""}
          </Text>
        )}
        {messages.map((m) => {
          if (m.senderType === "system") {
            return (
              <Text key={m.id} style={[styles.small, { textAlign: "center", paddingVertical: 6 }]}>
                {m.body}
              </Text>
            );
          }
          if (m.senderType === "owner") {
            return (
              <View key={m.id} style={{ alignItems: "flex-end", marginBottom: 10 }}>
                <View
                  style={{
                    maxWidth: "88%",
                    borderRadius: 16,
                    borderBottomRightRadius: 6,
                    borderWidth: 1,
                    borderColor: "rgba(0, 229, 139, 0.2)",
                    backgroundColor: "rgba(0, 229, 139, 0.08)",
                    paddingHorizontal: 14,
                    paddingVertical: 10,
                  }}
                >
                  <Text style={{ fontSize: 12 }}>
                    <Text style={{ color: colors.primary, fontWeight: "500" }}>Owner </Text>
                    <Text style={styles.monoText}>{new Date(m.createdAt).toLocaleTimeString()}</Text>
                  </Text>
                  <Text style={[styles.body, { color: colors.ink, marginTop: 4 }]}>{m.body}</Text>
                </View>
              </View>
            );
          }
          const sender = memberById[m.senderId];
          return (
            <View key={m.id} style={{ alignItems: "flex-start", marginBottom: 10 }}>
              <View
                style={{
                  maxWidth: "88%",
                  borderRadius: 16,
                  borderBottomLeftRadius: 6,
                  borderWidth: 1,
                  borderColor: colors.line,
                  backgroundColor: colors.surface,
                  paddingHorizontal: 14,
                  paddingVertical: 10,
                }}
              >
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <Text style={{ color: colors.ink, fontSize: 12, fontWeight: "500" }}>
                    {sender ? sender.avatar || "" : ""} {m.senderName}
                  </Text>
                  {KIND_DOT[m.kind] ? (
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: KIND_DOT[m.kind] }} />
                      <Text style={{ color: colors.secondary, fontSize: 12 }}>{m.kind}</Text>
                    </View>
                  ) : null}
                  <Text style={styles.monoText}>{new Date(m.createdAt).toLocaleTimeString()}</Text>
                </View>
                <Text style={[styles.body, { color: colors.ink, marginTop: 4 }]}>{m.body}</Text>
              </View>
            </View>
          );
        })}

        {meeting.summary ? (
          <View style={styles.card}>
            <Text style={[styles.h2, { marginBottom: 8 }]}>Final Report</Text>
            <Text style={styles.body}>{meeting.summary}</Text>
          </View>
        ) : null}
        {meeting.status === "ended" && (
          <Text style={[styles.small, { textAlign: "center", marginTop: 4 }]}>This meeting has ended.</Text>
        )}
      </ScrollView>

      {meeting.status !== "ended" && (
        <View
          style={{
            borderTopWidth: 1,
            borderTopColor: colors.line,
            backgroundColor: colors.deep,
            padding: 12,
          }}
        >
          {meeting.mode === "directed" && meeting.status === "live" && (
            <View style={{ marginBottom: 10 }}>
              <Text style={[styles.label, { marginBottom: 6 }]}>Ask to respond:</Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {members.map((m) => (
                  <Chip
                    key={m.id}
                    active={respondIds.includes(m.id)}
                    onPress={() =>
                      setRespondIds((prev) =>
                        prev.includes(m.id) ? prev.filter((x) => x !== m.id) : [...prev, m.id]
                      )
                    }
                  >
                    {m.displayName}
                  </Chip>
                ))}
              </View>
              <Text style={[styles.small, { marginTop: 6 }]}>— or @mention a name in your message</Text>
            </View>
          )}
          <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-end" }}>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              placeholder={
                meeting.mode === "directed"
                  ? "Message the room — pick who responds, or @mention them…"
                  : "Message the room…"
              }
              placeholderTextColor={colors.muted}
              multiline
              style={[styles.input, { flex: 1, maxHeight: 110 }]}
            />
            <Pressable
              onPress={send}
              disabled={sending || !draft.trim()}
              style={[styles.btnPrimary, { opacity: sending || !draft.trim() ? 0.5 : 1 }]}
            >
              <Text style={styles.btnPrimaryText}>{sending ? "…" : "Send"}</Text>
            </Pressable>
          </View>
        </View>
      )}
    </KeyboardAvoidingView>
  );
}
