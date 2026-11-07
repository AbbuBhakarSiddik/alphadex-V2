/**
 * Soft Modern Bento Grid Color Palette
 */
export const colors = {
  // Canvas & Backgrounds
  canvas: {
    DEFAULT: "#F9F9FB", // Warm off-white background
    warm: "#F8F7F4",    // Alternative cream warm baseline
    muted: "#F1F2F6",   // Container neutral fill
  },

  // Card Surfaces
  card: {
    DEFAULT: "#FFFFFF", // Pure white card baseline
    subtle: "#FAFAFC",  // Ultra-subtle card backdrop
    elevated: "#FFFFFF",
  },

  // High-Contrast Slate / Charcoal Typography
  ink: {
    DEFAULT: "#0F172A",   // Slate-900 high-contrast headlines
    primary: "#0F172A",
    secondary: "#64748B", // Slate-500 muted neutral sub-labels
    muted: "#94A3B8",     // Slate-400 placeholders & subtle info
    subtle: "#CBD5E1",    // Slate-300 fine dividers
    white: "#FFFFFF",
  },

  // Ultra-Subtle Pastel Gradients & Overlays
  pastel: {
    lavender: "#EDE9FE",
    lavenderSoft: "#F5F3FF",
    lavenderGradient: ["rgba(237, 233, 254, 0.70)", "rgba(224, 231, 255, 0.35)"] as const,

    blue: "#E0E7FF",
    blueSoft: "#EEF2FF",
    blueGradient: ["rgba(224, 231, 255, 0.75)", "rgba(238, 242, 255, 0.40)"] as const,

    peach: "#FFEDD5",
    peachSoft: "#FFF7ED",
    peachGradient: ["rgba(255, 237, 213, 0.75)", "rgba(254, 243, 199, 0.40)"] as const,

    cream: "#FEF3C7",

    mint: "#ECFDF5",
    mintSoft: "#D1FAE5",
    mintGradient: ["rgba(236, 253, 245, 0.75)", "rgba(204, 251, 241, 0.35)"] as const,

    teal: "#CCFBF1",

    rose: "#FFE4E6",
    roseSoft: "#FFF1F2",
    roseGradient: ["rgba(255, 228, 230, 0.70)", "rgba(252, 231, 243, 0.35)"] as const,
  },

  // Semantic & Gamification Highlights
  brand: {
    DEFAULT: "#0F172A",  // High-contrast primary CTA slate
    indigo: "#4F46E5",   // Electric Indigo accent
    streak: "#F97316",   // Streak / Fire badge orange
    success: "#10B981",  // Mint / emerald success
    live: "#EF4444",     // Live session red badge
    yellow: "#F59E0B",   // Star / XP counter amber
  },

  // Borders
  border: {
    hairline: "rgba(15, 23, 42, 0.04)",
    subtle: "rgba(15, 23, 42, 0.06)",
    default: "rgba(15, 23, 42, 0.08)",
    active: "#0F172A",
  },
};
