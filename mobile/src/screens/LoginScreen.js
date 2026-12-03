import React, { useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { api } from "../api";
import { useAuth } from "../auth";
import { colors, styles } from "../theme";
import { ErrorBox, Field, PrimaryButton } from "../components";

export default function LoginScreen() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(true);
  const [noOwner, setNoOwner] = useState(false);
  const [stateError, setStateError] = useState("");

  async function checkState() {
    setChecking(true);
    setStateError("");
    try {
      const s = await api("/api/auth/state");
      setNoOwner(!s.ownerExists);
    } catch (e) {
      setStateError(e.message);
    }
    setChecking(false);
  }

  useEffect(() => {
    checkState();
  }, []);

  async function submit() {
    setBusy(true);
    setError("");
    try {
      const { token, user } = await api("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: email.trim(), password }),
      });
      await signIn(token, user);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: "center", padding: 20 }}>
        <View style={[styles.card, { padding: 24 }]}>
          <View style={{ alignItems: "center", marginBottom: 20 }}>
            <View
              style={{
                width: 48,
                height: 48,
                borderRadius: 12,
                backgroundColor: colors.surface,
                alignItems: "center",
                justifyContent: "center",
                marginBottom: 14,
              }}
            >
              <Ionicons name="hexagon-outline" size={24} color={colors.primary} />
            </View>
            <Text style={{ color: colors.ink, fontSize: 22, fontWeight: "600" }}>Owner Login</Text>
            <Text style={[styles.sub, { textAlign: "center" }]}>
              This council has one Owner. There is no public registration.
            </Text>
          </View>

          {checking ? (
            <Text style={[styles.small, { textAlign: "center" }]}>
              Checking council status… the free server can take up to a minute to wake on first load.
            </Text>
          ) : stateError ? (
            <View>
              <ErrorBox message={stateError} />
              <PrimaryButton title="Retry" onPress={checkState} />
            </View>
          ) : noOwner ? (
            <View style={styles.noticeBox}>
              <Text style={styles.noticeText}>
                No Owner account exists yet. First-run setup happens on the web panel — open
                NexoraMeet in a browser, create the Owner account there, then sign in here.
              </Text>
            </View>
          ) : (
            <View>
              <Field
                label="Email"
                value={email}
                onChangeText={setEmail}
                placeholder="owner@example.com"
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                textContentType="emailAddress"
              />
              <Field
                label="Password"
                value={password}
                onChangeText={setPassword}
                placeholder="••••••••"
                secureTextEntry
                textContentType="password"
              />
              <ErrorBox message={error} />
              <PrimaryButton
                title={busy ? "Signing in…" : "Sign in to the Council"}
                onPress={submit}
                busy={busy}
                disabled={!email.trim() || !password}
              />
            </View>
          )}
        </View>
        <Text style={[styles.monoText, { textAlign: "center", marginTop: 16 }]}>
          NexoraMeet — Your AI. Your Team. Your Rules.
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
