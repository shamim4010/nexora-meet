import React from "react";
import { ActivityIndicator, Pressable, Text, TextInput, View } from "react-native";
import { colors, styles } from "./theme";

export function Dot({ color, size = 6 }) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: color || colors.muted,
      }}
    />
  );
}

export function StatusLine({ dotColor, text, muted }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <Dot color={dotColor} />
      <Text style={{ color: muted ? colors.muted : colors.secondary, fontSize: 12 }}>{text}</Text>
    </View>
  );
}

export function ErrorBox({ message }) {
  if (!message) return null;
  return (
    <View style={styles.errorBox}>
      <Text style={styles.errorText}>{message}</Text>
    </View>
  );
}

export function Loading({ text }) {
  return (
    <View style={[styles.card, { alignItems: "center", paddingVertical: 32 }]}>
      <ActivityIndicator color={colors.primary} />
      <Text style={[styles.small, { marginTop: 10 }]}>{text || "Loading…"}</Text>
    </View>
  );
}

export function EmptyState({ title, body }) {
  return (
    <View style={[styles.card, { alignItems: "center", paddingVertical: 32 }]}>
      <Text style={[styles.h2, { textAlign: "center" }]}>{title}</Text>
      {body ? (
        <Text style={[styles.sub, { textAlign: "center", marginTop: 6 }]}>{body}</Text>
      ) : null}
    </View>
  );
}

export function Field({ label: fieldLabel, ...props }) {
  return (
    <View style={{ marginBottom: 14 }}>
      <Text style={styles.label}>{fieldLabel}</Text>
      <TextInput
        placeholderTextColor={colors.muted}
        style={styles.input}
        {...props}
      />
    </View>
  );
}

// Selectable chip used for modes, filters, priorities, roles.
export function Chip({ active, onPress, children, monoText }) {
  return (
    <Pressable
      onPress={onPress}
      style={[styles.chip, active && styles.chipActive]}
    >
      <Text
        style={{
          color: active ? colors.ink : colors.muted,
          fontSize: 12,
          ...(monoText ? { fontFamily: "monospace", fontVariant: ["tabular-nums"] } : {}),
        }}
      >
        {children}
      </Text>
    </Pressable>
  );
}

// Checkbox-style toggle row (agent multi-selects, directed respond picks).
export function ToggleRow({ checked, onToggle, title, subtitle, avatar }) {
  return (
    <Pressable
      onPress={onToggle}
      style={[
        styles.rowCard,
        {
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
          marginBottom: 8,
          borderColor: checked ? "rgba(0, 229, 139, 0.5)" : colors.line,
        },
      ]}
    >
      <View
        style={{
          width: 20,
          height: 20,
          borderRadius: 5,
          borderWidth: 1,
          borderColor: checked ? colors.primary : colors.muted,
          backgroundColor: checked ? colors.primary : "transparent",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {checked ? <Text style={{ color: colors.black, fontSize: 13, fontWeight: "700" }}>✓</Text> : null}
      </View>
      {avatar ? <Text style={{ fontSize: 18 }}>{avatar}</Text> : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ color: colors.ink, fontSize: 14, fontWeight: "500" }} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={{ color: colors.muted, fontSize: 12 }} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

export function PrimaryButton({ title, onPress, disabled, busy }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || busy}
      style={[styles.btnPrimary, { opacity: disabled || busy ? 0.5 : 1 }]}
    >
      {busy ? (
        <ActivityIndicator color={colors.black} size="small" />
      ) : (
        <Text style={styles.btnPrimaryText}>{title}</Text>
      )}
    </Pressable>
  );
}

export function GhostButton({ title, onPress, disabled, danger }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={[styles.btnGhost, { opacity: disabled ? 0.5 : 1 }]}
    >
      <Text style={danger ? styles.btnDangerText : styles.btnGhostText}>{title}</Text>
    </Pressable>
  );
}

export function MetaRow({ k, v }) {
  return (
    <View style={{ flexDirection: "row", gap: 8, marginBottom: 6 }}>
      <Text style={{ width: 104, color: colors.muted, fontSize: 13 }}>{k}</Text>
      <Text style={{ flex: 1, color: colors.ink, fontSize: 13 }}>{v == null || v === "" ? "—" : String(v)}</Text>
    </View>
  );
}

export function AvatarTile({ avatar, name, size = 44 }) {
  const isEmoji = avatar && [...avatar].length <= 2 && !/^[A-Za-z0-9]$/.test(avatar);
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: 12,
        backgroundColor: colors.surface,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Text style={{ fontSize: isEmoji ? size * 0.5 : size * 0.4, color: colors.ink }}>
        {avatar || (name || "?").slice(0, 1)}
      </Text>
    </View>
  );
}
