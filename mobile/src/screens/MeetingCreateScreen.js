import React, { useEffect, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { api } from "../api";
import { colors, styles } from "../theme";
import { Chip, ErrorBox, Field, PrimaryButton, ToggleRow } from "../components";
import { MEETING_MODES } from "./MeetingsScreen";

const LIMIT_FIELDS = [
  ["maxRounds", "Max rounds"],
  ["maxResponses", "Max responses"],
  ["maxDurationSec", "Max duration (sec)"],
  ["tokenBudget", "Token budget"],
  ["maxConcurrent", "Max concurrent"],
];

export default function MeetingCreateScreen({ navigation }) {
  const [agents, setAgents] = useState([]);
  const [title, setTitle] = useState("");
  const [mode, setMode] = useState("open");
  const [objective, setObjective] = useState("");
  const [agentIds, setAgentIds] = useState([]);
  const [limits, setLimits] = useState({
    maxRounds: "5",
    maxResponses: "50",
    maxDurationSec: "1800",
    tokenBudget: "100000",
    maxConcurrent: "3",
  });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api("/api/agents")
      .then((a) => setAgents(a.agents))
      .catch((e) => setError(e.message));
  }, []);

  function toggleAgent(id) {
    setAgentIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  async function create() {
    setBusy(true);
    setError("");
    try {
      const r = await api("/api/meetings", {
        method: "POST",
        body: JSON.stringify({
          title: title.trim(),
          mode,
          objective: objective.trim() || null,
          agentIds,
          maxRounds: Number(limits.maxRounds),
          maxResponses: Number(limits.maxResponses),
          maxDurationSec: Number(limits.maxDurationSec),
          tokenBudget: Number(limits.tokenBudget),
          maxConcurrent: Number(limits.maxConcurrent),
        }),
      });
      navigation.replace("MeetingRoom", { id: r.meeting.id });
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  const modeText = (MEETING_MODES.find(([k]) => k === mode) || [])[2];

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={[styles.h1, { marginBottom: 16 }]}>New Meeting</Text>

      <Field label="Title *" value={title} onChangeText={setTitle} placeholder="e.g. Q3 strategy review" />

      <Text style={styles.label}>Mode</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 6 }}>
        {MEETING_MODES.map(([key, text]) => (
          <Chip key={key} active={mode === key} onPress={() => setMode(key)}>
            {text}
          </Chip>
        ))}
      </View>
      {modeText ? <Text style={[styles.small, { marginBottom: 14 }]}>{modeText}</Text> : null}

      <Field
        label="Objective"
        value={objective}
        onChangeText={setObjective}
        placeholder="What should this meeting decide or produce?"
        multiline
        numberOfLines={3}
        style={[styles.input, { minHeight: 76, textAlignVertical: "top" }]}
      />

      <Text style={styles.label}>Participants</Text>
      {agents.length === 0 ? (
        <Text style={[styles.small, { marginBottom: 14 }]}>No agents yet — create agents in AI Members on the web first.</Text>
      ) : (
        <View style={{ marginBottom: 8 }}>
          {agents.map((a) => (
            <ToggleRow
              key={a.id}
              checked={agentIds.includes(a.id)}
              onToggle={() => toggleAgent(a.id)}
              avatar={a.avatar || "🤖"}
              title={a.displayName}
              subtitle={
                (a.jobTitle || "No title") +
                (a.connection && a.model ? "" : " · no connection/model — will be skipped")
              }
            />
          ))}
        </View>
      )}

      <Text style={[styles.label, { marginTop: 6 }]}>Limits</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between" }}>
        {LIMIT_FIELDS.map(([key, text]) => (
          <View key={key} style={{ width: "48.5%" }}>
            <Field
              label={text}
              value={limits[key]}
              onChangeText={(v) => setLimits((l) => ({ ...l, [key]: v.replace(/[^0-9]/g, "") }))}
              keyboardType="number-pad"
            />
          </View>
        ))}
      </View>

      <ErrorBox message={error} />
      <PrimaryButton title={busy ? "Creating…" : "Create meeting"} onPress={create} busy={busy} disabled={!title.trim()} />
      <Text style={[styles.small, { textAlign: "center", marginTop: 12, color: colors.muted }]}>
        The meeting starts as scheduled — open it and press Start when you are ready.
      </Text>
    </ScrollView>
  );
}
