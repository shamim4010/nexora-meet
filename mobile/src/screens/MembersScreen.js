import React, { useCallback, useEffect, useState } from "react";
import { Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { api } from "../api";
import { colors, styles } from "../theme";
import { AvatarTile, EmptyState, ErrorBox, Loading, StatusLine } from "../components";

function agentDot(a) {
  if (a.status === "stopped") return colors.red;
  if (a.availability === "offline") return colors.muted;
  return colors.primary;
}
function agentStatusText(a) {
  if (a.status === "stopped") return "Stopped";
  return a.availability || "available";
}

export default function MembersScreen({ navigation }) {
  const [agents, setAgents] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const a = await api("/api/agents");
      setAgents(a.agents);
      setError("");
    } catch (e) {
      setError(e.message);
    }
    setLoading(false);
  }, []);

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

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
    >
      <Text style={styles.h1}>AI Members</Text>
      <Text style={[styles.sub, { marginBottom: 16 }]}>
        Every agent has its own identity, job, duties and permission boundary. Profiles are managed on the web panel — this list is read-only.
      </Text>

      <ErrorBox message={error} />
      {loading ? (
        <Loading />
      ) : agents.length === 0 ? (
        <EmptyState
          title="No agents yet"
          body="Add your first AI member on the web panel: connect a provider in Integrations, then assign it with its connection, model, department, job title and clear duties."
        />
      ) : (
        agents.map((a) => (
          <Pressable key={a.id} onPress={() => navigation.navigate("MemberDetail", { agent: a })}>
            <View style={styles.card}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                <AvatarTile avatar={a.avatar} name={a.displayName} size={48} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={{ color: colors.ink, fontSize: 16, fontWeight: "500" }} numberOfLines={1}>
                    {a.displayName}
                  </Text>
                  <Text style={styles.small} numberOfLines={1}>
                    {a.jobTitle || "No job title yet"}
                  </Text>
                </View>
                <StatusLine dotColor={agentDot(a)} text={agentStatusText(a)} />
              </View>
              <View style={{ marginTop: 12, gap: 4 }}>
                <Text style={styles.body}>
                  <Text style={{ color: colors.muted }}>Provider: </Text>
                  {a.provider ? a.provider.name : "—"}
                  {a.model ? ` · ${a.model}` : ""}
                </Text>
                {a.connection ? (
                  <Text style={styles.body}>
                    <Text style={{ color: colors.muted }}>Connection: </Text>
                    {a.connection.label}{" "}
                    <Text style={{ color: a.connection.status === "ok" ? colors.primary : colors.muted }}>
                      ({a.connection.status})
                    </Text>
                  </Text>
                ) : null}
                <Text style={styles.body}>
                  <Text style={{ color: colors.muted }}>Department: </Text>
                  {a.department ? a.department.name : "—"}
                </Text>
                {a.primaryDuty ? (
                  <Text style={styles.body} numberOfLines={2}>
                    <Text style={{ color: colors.muted }}>Primary duty: </Text>
                    {a.primaryDuty}
                  </Text>
                ) : null}
                <Text style={styles.monoText}>
                  {a.stats.runs} runs · {Number(a.stats.tokens).toLocaleString()} tokens · ${Number(a.stats.cost).toFixed(2)}
                </Text>
              </View>
            </View>
          </Pressable>
        ))
      )}
    </ScrollView>
  );
}
