import { StyleSheet } from "react-native";

// NexoraMeet palette — identical to the web panel (unslop redesign).
export const colors = {
  base: "#080B0A",
  deep: "#060908",
  panel: "#0D110F",
  surface: "#141916",
  raised: "#1C231E",
  line: "rgba(235, 242, 238, 0.08)",
  primary: "#00E58B",
  primarydim: "#00CE7C",
  ink: "#F5F7F6",
  secondary: "#B7C0BA",
  muted: "#929C96",
  red: "#F87171",
  redStrong: "#E5484D",
  amber: "#FBBF24",
  slate: "#8A94A6",
  black: "#000000",
};

export const mono = "monospace";

export const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.base,
  },
  content: {
    padding: 16,
    paddingBottom: 32,
  },
  h1: {
    color: colors.ink,
    fontSize: 26,
    fontWeight: "600",
  },
  h2: {
    color: colors.ink,
    fontSize: 16,
    fontWeight: "500",
  },
  sub: {
    color: colors.muted,
    fontSize: 13,
    marginTop: 4,
    lineHeight: 18,
  },
  body: {
    color: colors.secondary,
    fontSize: 14,
    lineHeight: 20,
  },
  small: {
    color: colors.muted,
    fontSize: 12,
  },
  card: {
    backgroundColor: colors.panel,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
  },
  rowCard: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  label: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: "500",
    marginBottom: 6,
  },
  input: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: 8,
    color: colors.ink,
    fontSize: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  btnPrimary: {
    backgroundColor: colors.primary,
    borderRadius: 8,
    paddingVertical: 12,
    paddingHorizontal: 16,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
  },
  btnPrimaryText: {
    color: colors.black,
    fontSize: 14,
    fontWeight: "500",
  },
  btnGhost: {
    borderColor: colors.line,
    borderWidth: 1,
    backgroundColor: colors.surface,
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 14,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
  },
  btnGhostText: {
    color: colors.ink,
    fontSize: 14,
    fontWeight: "500",
  },
  btnDangerText: {
    color: "#FCA5A5",
    fontSize: 14,
    fontWeight: "500",
  },
  errorBox: {
    borderColor: "rgba(248, 113, 113, 0.25)",
    borderWidth: 1,
    backgroundColor: "rgba(239, 68, 68, 0.07)",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
  },
  errorText: {
    color: "#FECACA",
    fontSize: 13,
    lineHeight: 18,
  },
  noticeBox: {
    borderColor: "rgba(251, 191, 36, 0.25)",
    borderWidth: 1,
    backgroundColor: "rgba(245, 158, 11, 0.06)",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
  },
  noticeText: {
    color: "#FDE68A",
    fontSize: 13,
    lineHeight: 18,
  },
  monoText: {
    fontFamily: mono,
    fontVariant: ["tabular-nums"],
    color: colors.muted,
    fontSize: 12,
  },
  chip: {
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  chipActive: {
    borderColor: "rgba(0, 229, 139, 0.5)",
    backgroundColor: colors.surface,
  },
});

// Status / priority dot colors, mirroring the web pages.
export const MEETING_STATUS_DOT = {
  live: colors.primary,
  paused: colors.amber,
  ended: colors.muted,
  scheduled: colors.secondary,
};

export const TASK_STATUS_DOT = {
  pending: colors.secondary,
  assigned: colors.secondary,
  in_progress: colors.primary,
  under_review: colors.amber,
  needs_approval: colors.amber,
  completed: colors.primary,
  failed: colors.red,
  cancelled: colors.muted,
};

export const PRIORITY_DOT = {
  critical: colors.red,
  high: colors.amber,
  medium: colors.secondary,
  low: colors.muted,
};

export const KIND_DOT = {
  agreement: colors.primary,
  disagreement: colors.red,
  challenge: colors.amber,
  review: colors.slate,
};

export const label = (s) => String(s || "").replace(/_/g, " ");
