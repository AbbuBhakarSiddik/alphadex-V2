# Alphadex v2 — Design System & UI Accuracy Spec

> **Version:** 2.0.0 · **Theme:** Light (Soft Modern Bento) · **Platform:** iOS, Android & Web (Expo + NativeWind v4 + Tailwind CSS v3)  
> **Source of truth:** `tailwind.config.js`, `src/theme/*`, `src/components/*`

---

## 1. Design Principles

1. **Simple, calm, readable UI** — Soft off-white canvas (`#F9F9FB`), pure white cards (`#FFFFFF`), crisp subtle borders (`border-slate-200/60`), generous whitespace, minimal chrome.
2. **Real data only (high feature accuracy)** — Never render fake streaks, XP, user counts, durations, emails, or placeholder stats. Every badge, progress bar, count, and label must come from live state or be omitted cleanly.
3. **Always handle every state** — Every screen and data-backed component defines four explicit states: **Loading**, **Loaded**, **Empty** (with recovery action), and **Error** (with Retry).
4. **Simple reusable components** — Prefer small, composable primitives (`ScreenHeader`, `BentoCard`, `Button`, `Chip`, `TextField`) over one-off screen styling.
5. **Cross-device consistency** — All layouts respect safe-area insets, floating bottom tab bar padding, keyboard avoidance, and Tailwind v3 / React Native rules.

---

## 2. Color System

Palette mirrors `tailwind.config.js` and `src/theme/colors.ts`.

### 2.1 Surfaces & Text
| Role | Hex | Tailwind Class | Usage |
| --- | --- | --- | --- |
| Canvas | `#F9F9FB` | `bg-[#F9F9FB]` / `bg-canvas` | App background |
| Card | `#FFFFFF` | `bg-white` | Cards, inputs, modals, bottom sheets |
| Subtle Surface | `#F8FAFC` | `bg-slate-50` | Secondary buttons, inactive pills, input fills in modals |
| Hairline Border | `#E2E8F0` (60–80%) | `border-slate-200/60` | Default card & header dividers |
| Primary Ink | `#0F172A` | `text-[#0F172A]` | Headlines, card titles, primary CTAs |
| Secondary Ink | `#64748B` | `text-[#64748B]` | Metadata, helper copy, inactive icons |
| Muted Ink | `#94A3B8` | `text-[#94A3B8]` | Placeholders, timestamps, inactive tab icons |

### 2.2 Brand & Semantic Accents
| Role | Hex | Usage |
| --- | --- | --- |
| Primary Action | `#0F172A` | Primary buttons, active chips, user chat bubbles |
| Brand Accent (Indigo) | `#4F46E5` | Links, active indicators, spinners, tutor & search accents |
| Success (Emerald) | `#10B981` | Completed sessions, live status dot, strength meter |
| Warning / Saved (Amber) | `#D97706` / `#F59E0B` | Saved bookmark active state, Top Pick badge, storage warning |
| Danger / Video (Rose/Red) | `#E11D48` / `#EF4444` | Errors, destructive actions, liked heart, YouTube badge |
| Research Paper (Purple) | `#7C3AED` | arXiv paper badge in Search |

### 2.3 Subtle Pastel Bento Tints (`BentoCard` variants)
Use pastel gradients sparingly on summary/hero tiles only:
- `lavender`: `#EDE9FE → #E0E7FF` (hero / next study session / profile header / tutor welcome)
- `sky`: `#EEF2FF → #E0E7FF` (AI Study Guide tile)
- `mint`: `#ECFDF5 → #CCFBF1` (library / progress tile)
- `peach`: `#FFEDD5 → #FEF3C7` (Cloud Vault preview tile)
- `rose`: `#FFE4E6 → #FCE7F3` (community empty state / preview tile)
- `default`: pure `#FFFFFF` (standard lists and cards)

---

## 3. Typography, Spacing & Shape

### 3.1 Typography (System font — crisp & fast on all devices)
| Role | Classes | Usage |
| --- | --- | --- |
| Hero Title | `text-3xl font-extrabold tracking-tight` | Landing title |
| Greeting / Page Title | `text-[22px] font-extrabold tracking-tight` | Feed greeting |
| Header Title | `text-[16px] font-extrabold tracking-tight` | `ScreenHeader`, tab headers |
| Card Title | `text-[15px] font-bold leading-5 tracking-tight` | `ContentCard`, `SearchResultCard` (max 2 lines) |
| Body / Chat | `text-sm leading-5` | Chat messages, inputs, buttons |
| Secondary / Caption | `text-xs font-medium` | Descriptions, metadata, subtitles |
| Micro Label / Badge | `text-[10px] font-bold uppercase tracking-wider` | Source badges, section labels, tab bar |
| Monospace | `Platform.select({ ios: "Menlo", android: "monospace", default: "monospace" })` | Markdown inline code & blocks |

### 3.2 Spacing & Radius
- Horizontal screen padding: `px-4` (tabs/lists) or `px-5` / `px-6` (forms/stack screens)
- Card inner padding: `p-4` standard, `p-5` / `p-6` hero & modals
- Card gap: `gap-2.5` / `gap-3` (`mb-3.5` / `mb-4` in lists)
- Border radius:
  - Cards & Bento tiles: `rounded-3xl` (24px)
  - Inputs, buttons, nested items: `rounded-2xl` (16px)
  - Compact buttons / small icon boxes: `rounded-xl` (12px)
  - Badges, pills, avatars: `rounded-full`
- Elevation: Prefer `shadows.sm` from `src/theme/shadows.ts` on iOS/Android cards. Keep shadows soft and minimal.

---

## 4. Simple Component Library (`src/components/`)

Keep components small, single-purpose, and accessible (`accessibilityRole`, `accessibilityLabel`, `accessibilityState`).

| Component | Path | Purpose & Key Props |
| --- | --- | --- |
| `AuroraBackground` | `ui/AuroraBackground.tsx` | Subtle pastel glow backdrop over `#F9F9FB` |
| `BentoCard` | `ui/BentoCard.tsx` | Rounded white card with optional pastel `variant` and press spring (`onPress`) |
| `ScreenHeader` | `ui/ScreenHeader.tsx` | Unified stack header (`title`, `subtitle`, `onBack`, `left`, `right`) |
| `Button` | `ui/Button.tsx` | Variants: `primary`, `secondary`, `destructive`, `outline`, `ghost`; `size`: `sm \| default \| lg`; `fullWidth` |
| `Chip` | `ui/Chip.tsx` | Selectable pill/tag with optional Lucide `icon` and `compact` mode |
| `TextField` | `ui/TextField.tsx` | Labelled input with password visibility toggle, focus ring, `error`, `hint` |
| `ErrorBoundary` | `ui/ErrorBoundary.tsx` | Root crash recovery card with **Try Again** |
| `ContentCard` | `layout/ContentCard.tsx` | Tappable 16:9 feed card (opens safe URL), real metadata only, `Top Pick` (`score >= 58`), Like/Save/**Explain**/Open/Share + overflow menu (`onAskTutor`, `onDismiss`) |
| `SearchResultCard` | `layout/SearchResultCard.tsx` | Unified card for `youtube`, `news`, and `paper` results with date & external link |
| `SourceBadge` | `layout/SourceBadge.tsx` | `YouTube` (rose) or `Article` (indigo) pill |
| `StatCard` | `layout/StatCard.tsx` | Simple KPI card (`icon`, `value`, `label`, `accent`: `indigo \| emerald \| amber \| rose`) |
| `LikeHeartButton` | `animations/LikeHeartButton.tsx` | Spring-animated heart pill |
| `AnimatedPressable` | `animations/AnimatedPressable.tsx` | Reanimated scale-down press feedback wrapper |

### Data Accuracy Rules for Components
- **`ContentCard`**:
  - Show `Top Pick` **only** when `item.score >= 58` (scoring scale is ~`0–96+`, not `0–1`).
  - Show `metadata.channel_title` / `metadata.source_name` / `metadata.author` only when present — never invent placeholder creator names.
  - Show the duration pill **only** when `metadata.duration` / `metadata.read_time` is present.
  - Tapping the card opens the verified URL via `openSafeUrl()`.
  - Share sheet includes the real item URL.
- **Progress bars** (Storage, Schedule): Render `0%` width when value is `0` — never force a fake minimum filled bar.
- **`StatCard` / Admin Console**: Display `"—"` when a live count is restricted or unavailable — never display mock numbers.

---

## 5. Screen Specifications & Feature Output

### 5.1 Auth Flow (`app/(auth)/`)
- **Landing (`landing.tsx`)**: Brand logo, concise tagline, 2×2 preview of **real** features (AI Study Guide, Study Planner, Community Chat, Cloud Vault), **Get Started** / **I already have an account** CTAs.
- **Login (`login.tsx`)**: Email + password sign-in, real **Forgot?** password reset (`resetPasswordForEmail`), **Continue with Google** (PKCE OAuth), link to Register.
- **Register (`register.tsx`)**: Full name, email, password with live strength meter, confirm password. Sets `onboardingRequired(true)` before `signUp`. Handles both instant session (→ Interests) and email-verification required (→ alert + Login).
- **Interests Onboarding (`interests.tsx`)**: Progress bar, canonical `STUDY_TOPICS` chip grid, requires `>= 3` topics, sets `needsRefresh(true)` before opening Feed.
- **Auth Callback (`auth-callback.tsx`)**: Handles PKCE `code` / token callback URLs cleanly with error card & **Back to Sign In** button.

### 5.2 Main Tab Bar (`app/(tabs)/_layout.tsx`)
Floating absolute bottom bar (`height: 56 + bottomInset`, `tabBarHideOnKeyboard: true`):
1. **Home** (`feed`) — `Home` icon
2. **Search** (`search`) — `Search` icon
3. **Tutor** (`assistant`) — `Sparkles` icon
4. **Community** (`global-chat`) — `MessageCircle` icon
5. **Profile** (`profile`) — `User` icon
6. **Admin** (`admin`) — `Shield` icon (`href: null` for non-admins)

> **Inset rule:** Every scrollable tab screen uses `paddingBottom: (insets.bottom || 8) + 78` (or `+ 82` on Profile/Admin). Chat composers use `isKeyboardVisible ? 8 : (insets.bottom || 8) + 58`.

### 5.3 Tab Screens
- **Feed (`feed.tsx`)**:
  - Compact header: quick Search pill + Manage Topics button + User Initials avatar.
  - Greeting + real topic/upcoming-session summary.
  - Hero Bento Card: **Next Study Session** from `useSchedule()` + real 7-day completed/planned dot strip + **Open Plan / Plan Week** CTA.
  - 2-col Bento row: **AI Study Guide** shortcut + **Your Library** (`savedCount` • `likedCount`).
  - Horizontal filter chips: `All`, `Videos`, `Articles`, and user's saved topics (filtered with Unicode word-boundary matching via `matchesWordBoundary`).
  - `FlashList` of `ContentCard`s with pull-to-refresh, loading indicator, error card + Retry, empty filter recovery (**Clear Filters**), and empty catalog CTA (**Manage Topics**).
- **Search (`search.tsx`)**:
  - Custom search bar with Search icon, Clear `X` button (all platforms), and instant Return submit.
  - Popular topic chips before searching.
  - Live result-type filter pills with exact counts: `All`, `Videos`, `Articles`, `Papers`.
  - Loading, Error (+ Retry), Empty (+ Show All / Clear Search), and interleaved `SearchResultCard` results.
- **AI Study Guide (`assistant.tsx`)**:
  - Header with live status dot & refresh button.
  - Empty state with Bento welcome card + 4 quick starter prompts.
  - Markdown-rendered assistant bubbles, user bubbles in `#0F172A`, auto-scroll, multiline composer (max height 100px), error banner with non-duplicating **Retry**.
  - Automatically consumes and sends `pendingTutorPrompt` from Feed's **Explain** action.
- **Community Chat (`global-chat.tsx`)**:
  - Header with AI Moderation indicator & refresh.
  - Real-time `INSERT` / `UPDATE` / `DELETE` bubbles with avatars, timestamps, inline image previews, and tappable PDF attachment cards (signed URLs with retry).
  - Attachment picker (images & PDFs, max 3 MB) with preview banner before sending.
  - **Composer safety:** Input text and selected file are cleared **only after** moderation and send succeed.
  - Visible load error card + Retry and multiline composer.
- **Profile (`profile.tsx`)**:
  - Header with **Reminders** (Bell → real upcoming sessions modal) and **Edit Profile** (Settings → update `full_name` modal).
  - Hero Bento card with avatar (or initials), name, email, and role badge.
  - Real 3-column stats: **Saved**, **Liked**, **Sessions Done**.
  - Learner Hub links: **Curated Topics & Channels**, **Study Schedule**, **Cloud Storage** (accurate 0–100% bar). Refreshes on `useFocusEffect`.
  - Saved Library preview (up to 5 `ContentCard`s) + Sign Out with confirmation alert.
- **Admin Console (`admin.tsx`)**:
  - Guarded for non-admins (Access Denied card).
  - Live Supabase metric cards: Profiles Visible, Catalog Items, Likes, Saves, Chat Messages, Stored Files.
  - Most Liked Content & Recent Learners lists (real DB rows) + pull-to-refresh + honest RLS scope note.

### 5.4 Stack Screens (`app/`)
- **Manage Interests (`manage-interests.tsx`)**: `ScreenHeader`, canonical topic chips (min 3), debounced YouTube channel search with clear button & race guard, Follow/Following list with error/retry, safe diff save that sets `needsRefresh = true`.
- **My Storage (`my-storage.tsx`)**: `ScreenHeader`, 5 GB usage bar (0% when empty), MIME-restricted picker (`PDF`, `PNG`, `JPEG`, `WEBP`, `TXT`, `JSON`, `ZIP`, max 100 MB/file), category filters (`All`, `PDFs`, `Images`, `Other`), delete confirmation, load/upload error banners, pull-to-refresh.
- **Study Schedule (`study-schedule.tsx`)**: `ScreenHeader` + **Add** pill, AI plan generator card (optional goal + `3 / 7 / 14 Days`), overall progress bar, filters (`All`, `Upcoming`, `Completed`), local-date grouped session cards with complete toggle & delete, keyboard-safe manual session modal validating `YYYY-MM-DD` and `20–90` min duration.

---

## 6. Styling & Platform Rules (Checklist)

1. **Tailwind v3 only** — Use `rounded-br-sm` / `rounded-bl-sm` (not `-xs`). Use `shadows.sm` from `src/theme/shadows.ts` for consistent card elevation on Android & iOS.
2. **No CSS pseudo-classes in React Native** — Never rely on `first:`, `last:`, `even:`, `odd:`; apply conditional borders/margins via array index.
3. **No `className` on Lucide icons** — Wrap in `<View>` when applying margin/layout classes.
4. **Always wrap forms/modals in `KeyboardAvoidingView`** with `behavior={Platform.OS === "ios" ? "padding" : undefined}` and `keyboardShouldPersistTaps="handled"`.
5. **Keep screens thin & consistent** — Use `AuroraBackground` + `ScreenHeader` + `Button` + `Chip` + `BentoCard` so every feature looks cohesive and stays easy to evolve.
6. **Verify every UI change** with `npx tsc --noEmit` and `npm test -- --watchAll=false`.
