import React, { useCallback, useEffect, useState } from "react";
import { Alert, ScrollView, Text, View } from "react-native";
import { API_URL, api } from "../api";
import { useAuth } from "../auth";
import { colors, styles } from "../theme";
import { ErrorBox, GhostButton, Loading, MetaRow, StatusLine } from "../components";

export default function SettingsScreen() {
  const { user, signOut } = useAuth();
  const [orgName, setOrgName] = useState("");
  const [stopped, setStopped] = useState(false);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const s = await api("/api/settings");
      setOrgName(s.orgName);
      setStopped(s.emergencyStop);
      setError("");
    } catch (e) {
      setError(e.message);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function doToggle() {
    setBusy(true);
    setError("");
    setMsg("");
    try {
      if (stopped) {
        await api("/api/settings/resume", { method: "POST" });
        setStopped(false);
        setMsg("Emergency stop lifted. Agents can work again.");
      } else {
        await api("/api/settings/emergency-stop", { method: "POST" });
        setStopped(true);
        setMsg("Emergency stop active. All working agents were halted.");
      }
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  }

  function toggleStop() {
    if (stopped) {
      doToggle();
    } else {
      Alert.alert("Emergency stop", "Halt ALL agent activity immediately?", [
        { text: "Cancel", style: "cancel" },
        { text: "Halt everything", style: "destructive", onPress: doToggle },
      ]);
    }
  }

  function logout() {
    Alert.alert("Sign out", "Sign out of the council on this device?", [
      { text: "Cancel", style: "cancel" },
      { text: "Sign out", style: "destructive", onPress: signOut },
    ]);
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.h1}>Settings</Text>
      <Text style={[styles.sub, { marginBottom: 16 }]}>Organization control. Only the Owner can change anything here.</Text>

      <ErrorBox message={error} />
      {msg ? (
        <View
          style={{
            borderColor: "rgba(0, 229, 139, 0.25)",
            borderWidth: 1,
            backgroundColor: "rgba(0, 229, 139, 0.06)",
            borderRadius: 8,
            paddingHorizontal: 12,
            paddingVertical: 10,
            marginBottom: 12,
          }}
        >
          <Text style={{ color: colors.primary, fontSize: 13 }}>{msg}</Text>
        </View>
      ) : null}

      {loading ? (
        <Loading />
      ) : (
        <View>
          <View style={styles.card}>
            <Text style={[styles.h2, { marginBottom: 10 }]}>Organization</Text>
            <MetaRow k="Organization" v={orgName} />
            <MetaRow k="Owner" v={user ? user.name : null} />
            <MetaRow k="Email" v={user ? user.email : null} />
            <MetaRow k="Role" v="Super Owner / CEO" />
            <MetaRow k="Registration" v="Closed — single-owner system" />
            <MetaRow k="Server" v={API_URL} />
          </View>

          <View
            style={[
              styles.card,
              stopped
                ? { borderColor: "rgba(248, 113, 113, 0.3)", backgroundColor: "rgba(239, 68, 68, 0.05)" }
                : null,
            ]}
          >
            <Text style={styles.h2}>Emergency Stop</Text>
            <Text style={[styles.body, { marginTop: 8 }]}>
              Instantly halts every working agent and every running execution, and blocks new agent
              creation until you resume. Use it any time the council does something you did not authorize.
            </Text>
            <View style={{ marginTop: 14, marginBottom: 14 }}>
              <StatusLine
                dotColor={stopped ? colors.red : colors.primary}
                text={stopped ? "Stopped" : "Operational"}
              />
            </View>
            <GhostButton
              title={stopped ? "Resume all agents" : "Emergency stop — halt everything"}
              onPress={toggleStop}
              disabled={busy}
              danger={!stopped}
            />
          </View>

          <View style={styles.card}>
            <Text style={[styles.h2, { marginBottom: 10 }]}>Security Notes</Text>
            {[
              "Provider API keys are stored only on the server, encrypted (AES-256-GCM) — never in this app.",
              "Agents can never change their own permissions or the Owner's settings.",
              "Agent replies, uploaded files and web results are treated as untrusted input; they cannot override Owner rules.",
              "Every Owner and agent action is written to the audit log.",
            ].map((line, i) => (
              <Text key={i} style={[styles.body, { marginBottom: 6 }]}>
                · {line}
              </Text>
            ))}
          </View>

          <GhostButton title="Sign out" onPress={logout} danger />
        </View>
      )}
    </ScrollView>
  );
}
