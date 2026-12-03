import React, { useCallback, useEffect, useRef, useState } from "react";
import { Alert, ScrollView, Text, View } from "react-native";
import { api } from "../api";
import { createSocket } from "../socket";
import { PRIORITY_DOT, TASK_STATUS_DOT, colors, label, styles } from "../theme";
import { AvatarTile, ErrorBox, GhostButton, Loading, MetaRow, PrimaryButton, StatusLine } from "../components";

const RUNNABLE = ["pending", "assigned", "failed", "in_progress"];

export default function TaskDetailScreen({ route }) {
  const id = route.params.id;
  const [task, setTask] = useState(null);
  const [assignments, setAssignments] = useState([]);
  const [runs, setRuns] = useState([]);
  const [approvals, setApprovals] = useState([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const statusRef = useRef(null);
  statusRef.current = task ? task.status : null;

  const load = useCallback(async () => {
    try {
      const d = await api("/api/tasks/" + id);
      setTask(d.task);
      setAssignments(d.assignments || []);
      setRuns(d.runs || []);
      setApprovals(d.approvals || []);
    } catch (e) {
      setError(e.message);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  // Live updates over Socket.IO (room "tasks").
  useEffect(() => {
    const socket = createSocket();
    socket.on("connect", () => socket.emit("room:join", "tasks"));
    socket.on("task:update", (p) => {
      if (p && p.taskId === id) load();
    });
    socket.on("task:status", (p) => {
      if (p && p.taskId === id) load();
    });
    return () => {
      socket.disconnect();
    };
  }, [id, load]);

  // Polling fallback while work is in flight.
  useEffect(() => {
    const t = setInterval(() => {
      if (statusRef.current === "in_progress" || statusRef.current === "under_review") load();
    }, 5000);
    return () => clearInterval(t);
  }, [load]);

  async function act(action) {
    setBusy(action);
    setError("");
    try {
      await api(`/api/tasks/${id}/${action}`, { method: "POST", body: JSON.stringify({}) });
      await load();
    } catch (e) {
      setError(e.message);
    }
    setBusy("");
  }

  function cancel() {
    Alert.alert("Cancel this task?", "Running work will be stopped.", [
      { text: "Keep task", style: "cancel" },
      { text: "Cancel task", style: "destructive", onPress: () => act("cancel") },
    ]);
  }

  if (!task) {
    return (
      <View style={[styles.screen, styles.content]}>
        {error ? <ErrorBox message={error} /> : <Loading text="Loading task…" />}
      </View>
    );
  }

  const running = task.status === "in_progress" || task.status === "under_review";
  const canRun = RUNNABLE.includes(task.status) && !running;
  const canDecide = task.status === "needs_approval" || task.status === "under_review";
  const depBlocked = task.dependsOn && task.dependsOn.status !== "completed";

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={{ color: colors.ink, fontSize: 22, fontWeight: "600" }}>{task.title}</Text>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, flexWrap: "wrap", marginTop: 8 }}>
        <StatusLine dotColor={TASK_STATUS_DOT[task.status]} text={label(task.status)} />
        <StatusLine dotColor={PRIORITY_DOT[task.priority]} text={`${task.priority} priority`} />
        <Text style={styles.monoText}>{task.workflow} workflow</Text>
      </View>

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 14 }}>
        {canDecide && (
          <View style={{ minWidth: 130 }}>
            <PrimaryButton
              title={task.status === "under_review" ? "Verify & approve" : "Approve"}
              onPress={() => act("approve")}
              busy={busy === "approve"}
              disabled={!!busy}
            />
          </View>
        )}
        {canDecide && <GhostButton title="Reject" onPress={() => act("reject")} disabled={!!busy} danger />}
        {canRun && (
          <View style={{ minWidth: 120 }}>
            <PrimaryButton
              title={task.status === "failed" ? "Run again" : "Run task"}
              onPress={() => act("run")}
              busy={busy === "run"}
              disabled={!!busy}
            />
          </View>
        )}
        {task.status !== "completed" && task.status !== "cancelled" && (
          <GhostButton title="Cancel task" onPress={cancel} disabled={!!busy} danger />
        )}
      </View>

      <View style={{ marginTop: 14 }}>
        <ErrorBox message={error} />
      </View>

      {depBlocked && (
        <View style={styles.noticeBox}>
          <Text style={styles.noticeText}>
            Waiting on dependency: {task.dependsOn.title} is {label(task.dependsOn.status)}. This task can run once it is completed.
          </Text>
        </View>
      )}

      <View style={styles.card}>
        <Text style={[styles.h2, { marginBottom: 10 }]}>Details</Text>
        <MetaRow k="Department" v={task.department ? task.department.name : "None"} />
        <MetaRow k="Deadline" v={task.deadline ? new Date(task.deadline).toLocaleString() : "None"} />
        <MetaRow k="Owner approval" v={task.requiresApproval ? "Required" : "Not required"} />
        <MetaRow k="Created" v={new Date(task.createdAt).toLocaleString()} />
        <MetaRow k="Updated" v={new Date(task.updatedAt).toLocaleString()} />
        {task.dependsOn ? (
          <MetaRow k="Depends on" v={`${task.dependsOn.title} (${label(task.dependsOn.status)})`} />
        ) : null}
        {task.description ? (
          <View style={{ marginTop: 8 }}>
            <Text style={styles.label}>Description</Text>
            <Text style={styles.body}>{task.description}</Text>
          </View>
        ) : null}
        {task.deliverables ? (
          <View style={{ marginTop: 8 }}>
            <Text style={styles.label}>Required deliverables</Text>
            <Text style={styles.body}>{task.deliverables}</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.card}>
        <Text style={styles.h2}>Assignments</Text>
        {assignments.length === 0 ? (
          <Text style={[styles.sub, { marginTop: 8 }]}>
            No agents assigned yet — a task needs at least one lead or executor to run. Assign agents on the web panel.
          </Text>
        ) : (
          <View style={{ marginTop: 10, gap: 12 }}>
            {assignments.map((a) => (
              <View key={a.id} style={styles.rowCard}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                  <AvatarTile avatar={a.agent.avatar} name={a.agent.displayName} size={36} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={{ color: colors.ink, fontSize: 14, fontWeight: "500" }} numberOfLines={1}>
                      {a.agent.displayName}
                    </Text>
                    <Text style={styles.monoText}>{a.role}</Text>
                  </View>
                  <StatusLine dotColor={TASK_STATUS_DOT[a.status]} text={label(a.status)} />
                </View>
                {a.report ? (
                  <View style={{ marginTop: 10 }}>
                    <Text style={styles.label}>Report</Text>
                    <Text style={styles.body}>{a.report}</Text>
                  </View>
                ) : null}
              </View>
            ))}
          </View>
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.h2}>Execution history</Text>
        {runs.length === 0 ? (
          <Text style={[styles.sub, { marginTop: 8 }]}>No runs yet.</Text>
        ) : (
          <View style={{ marginTop: 10, gap: 8 }}>
            {runs.map((r) => (
              <View key={r.id} style={styles.rowCard}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <Text style={{ color: colors.ink, fontSize: 13, fontWeight: "500", flex: 1 }}>{r.agentName}</Text>
                  <StatusLine dotColor={TASK_STATUS_DOT[r.status] || colors.muted} text={r.status} />
                </View>
                <Text style={[styles.monoText, { marginTop: 4 }]}>
                  {Number(r.promptTokens) + Number(r.completionTokens)} tokens · {new Date(r.startedAt).toLocaleString()}
                  {r.finishedAt ? ` → ${new Date(r.finishedAt).toLocaleTimeString()}` : ""}
                </Text>
                {r.error ? <Text style={[styles.errorText, { marginTop: 4 }]}>{r.error}</Text> : null}
              </View>
            ))}
          </View>
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.h2}>Approvals</Text>
        {approvals.length === 0 ? (
          <Text style={[styles.sub, { marginTop: 8 }]}>
            No approval requests for this task. When a run needs your sign-off, it will appear here and in the queue on the task list.
          </Text>
        ) : (
          <View style={{ marginTop: 10, gap: 8 }}>
            {approvals.map((a) => (
              <View key={a.id} style={styles.rowCard}>
                <Text style={{ color: colors.ink, fontSize: 13 }}>
                  {a.action} — requested by {a.agentName || "an agent"}
                </Text>
                <Text style={[styles.monoText, { marginTop: 4 }]}>
                  {a.status} · {new Date(a.createdAt).toLocaleString()}
                  {a.decidedAt ? ` · decided ${new Date(a.decidedAt).toLocaleString()}` : ""}
                </Text>
              </View>
            ))}
          </View>
        )}
      </View>
    </ScrollView>
  );
}
