import React, { useCallback, useEffect, useState } from "react";
import { Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { api } from "../api";
import { PRIORITY_DOT, TASK_STATUS_DOT, colors, label, styles } from "../theme";
import { Chip, EmptyState, ErrorBox, GhostButton, Loading, PrimaryButton, StatusLine } from "../components";

const STATUSES = ["pending", "assigned", "in_progress", "under_review", "needs_approval", "completed", "failed", "cancelled"];

export default function TasksScreen({ navigation }) {
  const [tasks, setTasks] = useState([]);
  const [allTasks, setAllTasks] = useState([]);
  const [approvals, setApprovals] = useState([]);
  const [filter, setFilter] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [deciding, setDeciding] = useState("");

  const load = useCallback(async () => {
    try {
      const [t, a] = await Promise.all([
        api("/api/tasks" + (filter ? "?status=" + encodeURIComponent(filter) : "")),
        api("/api/approvals"),
      ]);
      setTasks(t.tasks);
      setApprovals(a.approvals.filter((x) => x.status === "pending"));
      if (!filter) setAllTasks(t.tasks);
      setError("");
    } catch (e) {
      setError(e.message);
    }
    setLoading(false);
  }, [filter]);

  useEffect(() => {
    load();
  }, [load]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  async function onRefresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  async function decide(approval, decision) {
    setDeciding(approval.id + decision);
    setError("");
    try {
      await api(`/api/approvals/${approval.id}/decide`, {
        method: "POST",
        body: JSON.stringify({ decision }),
      });
      await load();
    } catch (e) {
      setError(e.message);
    }
    setDeciding("");
  }

  const counts = Object.fromEntries(STATUSES.map((s) => [s, allTasks.filter((t) => t.status === s).length]));

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
    >
      <Text style={styles.h1}>Tasks & Projects</Text>
      <Text style={[styles.sub, { marginBottom: 16 }]}>
        Work counts as done only when the deliverables are produced and verified. New tasks are created on the web panel.
      </Text>

      <ErrorBox message={error} />

      {approvals.length > 0 && (
        <View style={[styles.card, { borderColor: "rgba(251, 191, 36, 0.25)", backgroundColor: "rgba(251, 191, 36, 0.04)" }]}>
          <Text style={styles.h2}>Approvals waiting for you</Text>
          <View style={{ marginTop: 10, gap: 10 }}>
            {approvals.map((a) => (
              <View key={a.id} style={[styles.rowCard, { backgroundColor: colors.panel }]}>
                <Pressable
                  disabled={!a.taskId}
                  onPress={() => a.taskId && navigation.navigate("TaskDetail", { id: a.taskId })}
                >
                  <Text style={{ color: colors.ink, fontSize: 14, fontWeight: "500" }}>
                    {a.taskId ? a.taskTitle || "Task" : a.action}
                  </Text>
                </Pressable>
                <Text style={[styles.monoText, { marginTop: 4 }]}>
                  {a.action} · requested by {a.agentName || "an agent"} · {new Date(a.createdAt).toLocaleString()}
                </Text>
                <View style={{ flexDirection: "row", gap: 8, marginTop: 10 }}>
                  <View style={{ flex: 1 }}>
                    <PrimaryButton
                      title={deciding === a.id + "approved" ? "Approving…" : "Approve"}
                      onPress={() => decide(a, "approved")}
                      busy={deciding === a.id + "approved"}
                      disabled={!!deciding}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <GhostButton
                      title={deciding === a.id + "rejected" ? "Rejecting…" : "Reject"}
                      onPress={() => decide(a, "rejected")}
                      disabled={!!deciding}
                    />
                  </View>
                </View>
              </View>
            ))}
          </View>
        </View>
      )}

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 16 }}>
        <Chip monoText active={filter === ""} onPress={() => setFilter("")}>
          {`all · ${allTasks.length}`}
        </Chip>
        {STATUSES.map((s) => (
          <Chip key={s} monoText active={filter === s} onPress={() => setFilter(filter === s ? "" : s)}>
            {`${label(s)} · ${counts[s]}`}
          </Chip>
        ))}
      </View>

      {loading ? (
        <Loading />
      ) : tasks.length === 0 ? (
        <EmptyState
          title={filter ? "No tasks with this status" : "No tasks yet"}
          body="Create a task on the web panel, assign a lead, executors and a reviewer, then run it from here."
        />
      ) : (
        tasks.map((t) => (
          <Pressable key={t.id} onPress={() => navigation.navigate("TaskDetail", { id: t.id })}>
            <View style={styles.card}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <Text style={{ color: colors.ink, fontSize: 16, fontWeight: "500", flexShrink: 1 }}>{t.title}</Text>
                <StatusLine dotColor={PRIORITY_DOT[t.priority]} text={t.priority} />
                <StatusLine dotColor={TASK_STATUS_DOT[t.status]} text={label(t.status)} />
                <Text style={styles.monoText}>{t.workflow}</Text>
              </View>
              {t.description ? (
                <Text style={[styles.body, { marginTop: 6 }]} numberOfLines={2}>
                  {t.description}
                </Text>
              ) : null}
              <Text style={[styles.monoText, { marginTop: 8 }]}>
                {t.department ? t.department.name : "No department"}
                {t.deadline ? ` · due ${new Date(t.deadline).toLocaleString()}` : ""}
                {` · created ${new Date(t.createdAt).toLocaleString()}`}
              </Text>
              {t.dependsOn ? (
                <Text style={[styles.small, { marginTop: 6 }]}>
                  Depends on {t.dependsOn.title} ({label(t.dependsOn.status)})
                </Text>
              ) : null}
              {t.assignments && t.assignments.length > 0 && (
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 }}>
                  {t.assignments.map((a) => (
                    <View
                      key={a.id}
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 6,
                        borderWidth: 1,
                        borderColor: colors.line,
                        borderRadius: 8,
                        paddingHorizontal: 8,
                        paddingVertical: 4,
                      }}
                    >
                      <Text style={{ fontSize: 13 }}>{a.agent.avatar || "🤖"}</Text>
                      <Text style={{ color: colors.secondary, fontSize: 12 }}>{a.agent.displayName}</Text>
                      <Text style={styles.monoText}>{a.role}</Text>
                      <View
                        style={{
                          width: 6,
                          height: 6,
                          borderRadius: 3,
                          backgroundColor: TASK_STATUS_DOT[a.status] || colors.muted,
                        }}
                      />
                    </View>
                  ))}
                </View>
              )}
            </View>
          </Pressable>
        ))
      )}
    </ScrollView>
  );
}
