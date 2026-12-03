import React, { useCallback, useEffect, useState } from "react";
import { Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import { api } from "../api";
import { MEETING_STATUS_DOT, colors, styles } from "../theme";
import { EmptyState, ErrorBox, Loading, StatusLine } from "../components";

export const MEETING_MODES = [
  ["open", "Open Council", "Agents contribute freely, respond to each other and challenge ideas within your limits."],
  ["directed", "Directed Meeting", "Agents speak only when you ask them to — by selection or @mention."],
  ["task", "Task Meeting", "One objective: agents claim their part, then report progress and review each other."],
];

export default function MeetingsScreen({ navigation }) {
  const [meetings, setMeetings] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const m = await api("/api/meetings");
      setMeetings(m.meetings);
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
      <View style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", marginBottom: 16 }}>
        <View style={{ flex: 1 }}>
          <Text style={styles.h1}>Meeting Rooms</Text>
          <Text style={styles.sub}>
            Open Council, Directed and Task meetings with bounded discussion rounds
          </Text>
        </View>
        <Pressable
          onPress={() => navigation.navigate("MeetingCreate")}
          style={[styles.btnPrimary, { paddingVertical: 9, paddingHorizontal: 14, gap: 6 }]}
        >
          <Ionicons name="add" size={16} color={colors.black} />
          <Text style={styles.btnPrimaryText}>New</Text>
        </Pressable>
      </View>

      <ErrorBox message={error} />
      {loading ? (
        <Loading />
      ) : meetings.length === 0 ? (
        <EmptyState
          title="No meetings yet"
          body="Create a room, invite agents, set the round and token limits, and watch them discuss, challenge each other and produce a final report."
        />
      ) : (
        meetings.map((m) => (
          <Pressable key={m.id} onPress={() => navigation.navigate("MeetingRoom", { id: m.id })}>
            <View style={styles.card}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <Text style={{ color: colors.ink, fontSize: 16, fontWeight: "500", flexShrink: 1 }}>{m.title}</Text>
                <Text style={styles.monoText}>{m.mode}</Text>
                <StatusLine dotColor={MEETING_STATUS_DOT[m.status]} text={m.status} />
              </View>
              <Text style={[styles.body, { marginTop: 6 }]} numberOfLines={2}>
                {m.objective || "No objective set"}
              </Text>
              <Text style={[styles.monoText, { marginTop: 8 }]}>
                {m.memberCount} members · {m.messageCount} messages · {new Date(m.createdAt).toLocaleString()}
              </Text>
            </View>
          </Pressable>
        ))
      )}

      <View style={{ marginTop: 8 }}>
        {MEETING_MODES.map(([key, title, text]) => (
          <View key={key} style={styles.card}>
            <Text style={{ color: colors.ink, fontSize: 14, fontWeight: "500" }}>{title}</Text>
            <Text style={[styles.body, { marginTop: 4 }]}>{text}</Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}
