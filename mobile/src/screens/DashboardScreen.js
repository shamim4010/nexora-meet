import React, { useCallback, useEffect, useState } from "react";
import { RefreshControl, ScrollView, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { api } from "../api";
import { colors, mono, styles } from "../theme";
import { ErrorBox, Loading } from "../components";

const PHASES = [
  [true, "Phase 1 — Foundation, Owner auth, dashboard"],
  [true, "Phase 2 — Provider connections (OpenAI, Gemini, Claude, DeepSeek)"],
  [true, "Phase 3 — Agent organization (profiles, departments & permissions)"],
  [true, "Phase 4 — Meeting engine"],
  [true, "Phase 5 — Task automation & approvals"],
  [true, "Phase 6 — Memory & knowledge"],
  [true, "Phase 7 — Android app"],
  [false, "Phase 8 — Voice"],
  [false, "Phase 9 — Production hardening"],
];

function Widget({ label, value, sub, accent }) {
  return (
    <View style={[styles.card, { width: "48.5%", padding: 16 }]}>
      <Text style={styles.label}>{label}</Text>
      <Text
        style={{
          fontFamily: mono,
          fontVariant: ["tabular-nums"],
          fontSize: 28,
          fontWeight: "500",
          color: accent ? colors.primary : colors.ink,
        }}
      >
        {value}
      </Text>
      {sub ? <Text style={[styles.small, { marginTop: 6 }]}>{sub}</Text> : null}
    </View>
  );
}

export default function DashboardScreen() {
  const [stats, setStats] = useState(null);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const s = await api("/api/stats");
      setStats(s);
      setError("");
    } catch (e) {
      setError(e.message);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function onRefresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
    >
      <Text style={styles.h1}>Dashboard</Text>
      <Text style={[styles.sub, { marginBottom: 16 }]}>Your whole AI organization at a glance</Text>

      <ErrorBox message={error} />
      {!stats && !error && <Loading text="Loading… the free server can take a moment to wake." />}

      {stats && (
        <View>
          <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between" }}>
            <Widget label="Total agents" value={stats.totalAgents} sub={`${stats.departmentCount} departments`} accent />
            <Widget label="Active agents" value={stats.activeAgents} sub="Working or in a meeting right now" />
            <Widget label="Current meetings" value={stats.currentMeetings} sub={`${stats.totalMeetings} meetings total`} />
            <Widget label="Pending tasks" value={stats.pendingTasks} sub={`${stats.totalTasks} tasks total`} />
            <Widget label="Pending approvals" value={stats.pendingApprovals} sub="Waiting for your decision" />
            <Widget label="Memories" value={stats.totalMemories} sub="Across all three scopes" />
            <Widget label="API tokens used" value={Number(stats.totalTokens).toLocaleString()} sub="All providers, all time" />
            <Widget label="Estimated cost" value={"$" + Number(stats.estimatedCost).toFixed(2)} sub="All providers, all time" />
          </View>

          <View style={styles.card}>
            <Text style={styles.h2}>Recent Activity</Text>
            {stats.recentActivity.length === 0 ? (
              <Text style={[styles.sub, { marginTop: 8 }]}>
                No activity yet. Everything you and your agents do will appear here.
              </Text>
            ) : (
              <View style={{ marginTop: 10, gap: 8 }}>
                {stats.recentActivity.map((a) => (
                  <View key={a.id} style={styles.rowCard}>
                    <Text style={{ color: colors.ink, fontSize: 13 }}>
                      <Text style={{ fontWeight: "500" }}>{a.action}</Text>
                      {a.detail ? <Text style={{ color: colors.secondary }}> — {a.detail}</Text> : null}
                    </Text>
                    <Text style={[styles.monoText, { marginTop: 4 }]}>
                      {new Date(a.createdAt).toLocaleString()}
                    </Text>
                  </View>
                ))}
              </View>
            )}
          </View>

          <View style={styles.card}>
            <Text style={styles.h2}>Build Progress</Text>
            <View style={{ marginTop: 10, gap: 8 }}>
              {PHASES.map(([done, text], i) => (
                <View key={i} style={{ flexDirection: "row", alignItems: "flex-start", gap: 10 }}>
                  <Ionicons
                    name={done ? "checkmark" : "square-outline"}
                    size={16}
                    color={done ? colors.primary : colors.muted}
                    style={{ marginTop: 1 }}
                  />
                  <Text style={{ flex: 1, color: done ? colors.ink : colors.muted, fontSize: 13, lineHeight: 18 }}>
                    {text}
                  </Text>
                </View>
              ))}
            </View>
          </View>

          {stats.emergencyStop ? (
            <View style={styles.noticeBox}>
              <Text style={styles.noticeText}>Emergency stop is active — all agent activity is halted. Lift it in Settings.</Text>
            </View>
          ) : null}
        </View>
      )}
    </ScrollView>
  );
}
