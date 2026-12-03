import React from "react";
import { ScrollView, Text, View } from "react-native";
import { colors, styles } from "../theme";
import { AvatarTile, MetaRow, StatusLine } from "../components";

function Section({ title, children }) {
  return (
    <View style={styles.card}>
      <Text style={[styles.h2, { marginBottom: 10 }]}>{title}</Text>
      {children}
    </View>
  );
}

function yesNo(v) {
  return v ? "Yes" : "No";
}

export default function MemberDetailScreen({ route }) {
  const a = route.params.agent;
  const p = a.permissions || {};

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 16 }}>
        <AvatarTile avatar={a.avatar} name={a.displayName} size={56} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ color: colors.ink, fontSize: 20, fontWeight: "600" }}>{a.displayName}</Text>
          <Text style={styles.sub}>{a.jobTitle || "No job title yet"}</Text>
        </View>
        <StatusLine
          dotColor={a.status === "stopped" ? colors.red : a.availability === "offline" ? colors.muted : colors.primary}
          text={a.status === "stopped" ? "Stopped" : a.availability}
        />
      </View>

      <Section title="Profile">
        <MetaRow k="Provider" v={a.provider ? a.provider.name : null} />
        <MetaRow k="Model" v={a.model} />
        <MetaRow
          k="Connection"
          v={a.connection ? `${a.connection.label} (${a.connection.status})` : null}
        />
        <MetaRow k="Department" v={a.department ? a.department.name : null} />
        <MetaRow k="Availability" v={a.availability} />
        <MetaRow k="Status" v={a.status} />
        <MetaRow
          k="Capabilities"
          v={a.capabilities && a.capabilities.length ? a.capabilities.join(", ") : null}
        />
      </Section>

      <Section title="Duties">
        <MetaRow k="Primary duty" v={a.primaryDuty} />
        <MetaRow k="Secondary duty" v={a.secondaryDuty} />
        <MetaRow k="Personality" v={a.personality} />
        {a.systemInstructions ? (
          <View style={{ marginTop: 6 }}>
            <Text style={styles.label}>System instructions</Text>
            <Text style={[styles.body, { backgroundColor: colors.surface, borderRadius: 8, padding: 10 }]}>
              {a.systemInstructions}
            </Text>
          </View>
        ) : null}
      </Section>

      <Section title="Permissions">
        <MetaRow k="Can message agents" v={yesNo(p.canMessageAgents)} />
        <MetaRow k="Can create tasks" v={yesNo(p.canCreateTasks)} />
        <MetaRow k="Can use web" v={yesNo(p.canUseWeb)} />
        <MetaRow k="Requires approval" v={yesNo(p.requiresApproval)} />
        <MetaRow k="Memory enabled" v={yesNo(a.memoryEnabled)} />
        <MetaRow k="Allowed tools" v={p.tools && p.tools.length ? p.tools.join(", ") : null} />
      </Section>

      <Section title="Usage">
        <Text style={styles.monoText}>
          {a.stats.runs} runs · {Number(a.stats.tokens).toLocaleString()} tokens · ${Number(a.stats.cost).toFixed(2)}
        </Text>
      </Section>

      <Text style={[styles.small, { textAlign: "center", marginTop: 4 }]}>
        Read-only — edit this agent on the web panel.
      </Text>
    </ScrollView>
  );
}
