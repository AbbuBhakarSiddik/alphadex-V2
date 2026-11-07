import { colors } from "./colors";
import { shadows } from "./shadows";

/**
 * Bento Grid Architectural Presets & Guidelines
 */
export const bento = {
  // Rounded corners
  radii: {
    tileSm: 16,     // rounded-2xl
    tileDefault: 24, // rounded-3xl
    tileLg: 32,     // rounded-4xl
    pill: 9999,     // rounded-full
  },

  // Tile variants with gradient pairs and subtle borders
  variants: {
    hero: {
      gradient: colors.pastel.lavenderGradient,
      borderColor: colors.border.hairline,
      badgeColor: colors.brand.indigo,
    },
    live: {
      gradient: colors.pastel.peachGradient,
      borderColor: colors.border.hairline,
      badgeColor: colors.brand.live,
    },
    flashcards: {
      gradient: colors.pastel.blueGradient,
      borderColor: colors.border.hairline,
      badgeColor: colors.brand.indigo,
    },
    habit: {
      gradient: colors.pastel.mintGradient,
      borderColor: colors.border.hairline,
      badgeColor: colors.brand.success,
    },
    community: {
      gradient: colors.pastel.roseGradient,
      borderColor: colors.border.hairline,
      badgeColor: colors.brand.streak,
    },
    pure: {
      gradient: null,
      borderColor: colors.border.hairline,
      badgeColor: colors.ink.primary,
    },
  },

  // Micro-interaction presets
  spring: {
    damping: 16,
    stiffness: 350,
    pressScale: 0.98,
  },
};
