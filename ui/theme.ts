export type ThemeColors = {
  /** Far-left narrow space rail */
  rail: string;
  /** Left conversation sidebar */
  sidebar: string;
  /** Main chat background */
  background: string;
  /** Elevated cards, modals, menus */
  surface: string;
  /** Subtle muted surface (pills, avatars, codeblocks) */
  subtle: string;
  /** Selected row background in sidebar */
  selected: string;
  /** Hover tint */
  hover: string;
  /** Hairline borders */
  border: string;
  /** Primary body text */
  text: string;
  /** Secondary/muted text */
  muted: string;
  /** Primary high-contrast ink (black in light mode, white in dark mode) */
  primary: string;
  /** Text on primary background */
  onPrimary: string;
  /** Incoming message card fill */
  incomingBg: string;
  /** Incoming message card border */
  incomingBorder: string;
  /** Outgoing message bubble fill */
  outgoingBg: string;
  /** Outgoing message text */
  outgoingText: string;
  /** Codeblock surface */
  codeBg: string;
  /** Codeblock border */
  codeBorder: string;
  /** Links and mentions */
  link: string;
  /** Online / Encrypted emerald green */
  success: string;
  /** Encrypted badge tint */
  successBg: string;
  /** Encrypted badge border */
  successBorder: string;
  /** Away / unavailable amber */
  warning: string;
  /** Error / destructive red */
  danger: string;
};

export const LIGHT_THEME: ThemeColors = {
  rail: "#f5f5f5",
  sidebar: "#fafafa",
  background: "#ffffff",
  surface: "#ffffff",
  subtle: "#efefef",
  selected: "#ebebeb",
  hover: "#f2f2f2",
  border: "#e5e5e5",
  text: "#111111",
  muted: "#6b7280",
  primary: "#0a0a0a",
  onPrimary: "#ffffff",
  incomingBg: "#f5f5f4",
  incomingBorder: "#e7e5e4",
  outgoingBg: "#0a0a0a",
  outgoingText: "#ffffff",
  codeBg: "#f3f4f6",
  codeBorder: "#e5e7eb",
  link: "#2563eb",
  success: "#16a34a",
  successBg: "#f0fdf4",
  successBorder: "#bbf7d0",
  warning: "#f59e0b",
  danger: "#dc2626",
};

export const DARK_THEME: ThemeColors = {
  rail: "#111113",
  sidebar: "#161618",
  background: "#0d0d0f",
  surface: "#1a1a1d",
  subtle: "#242428",
  selected: "#27272b",
  hover: "#222226",
  border: "#2a2a2f",
  text: "#f4f4f5",
  muted: "#9ca3af",
  primary: "#fafafa",
  onPrimary: "#0a0a0a",
  incomingBg: "#1c1c20",
  incomingBorder: "#2c2c32",
  outgoingBg: "#f4f4f5",
  outgoingText: "#0a0a0a",
  codeBg: "#121215",
  codeBorder: "#2e2e36",
  link: "#60a5fa",
  success: "#22c55e",
  successBg: "#052e16",
  successBorder: "#166534",
  warning: "#fbbf24",
  danger: "#f87171",
};

export function resolveTheme(dark: boolean): ThemeColors {
  return dark ? DARK_THEME : LIGHT_THEME;
}
