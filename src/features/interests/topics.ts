import {
  Calculator,
  FlaskConical,
  Code2,
  Palette,
  Globe,
  BookOpen,
  Atom,
  Cpu,
  Brain,
  History,
  Music,
  Camera,
  Heart,
  TrendingUp,
  Coins,
} from "lucide-react-native";
import type { ComponentType } from "react";

export type TopicOption = {
  id: string;
  name: string;
  icon: ComponentType<any>;
};

/**
 * Canonical list of study topics shared across onboarding, manage-interests,
 * feed topic filter chips, and profile badges.
 */
export const STUDY_TOPICS: TopicOption[] = [
  { id: "ai", name: "AI & ML", icon: Brain },
  { id: "cs", name: "Computer Science", icon: Code2 },
  { id: "math", name: "Mathematics", icon: Calculator },
  { id: "tech", name: "Technology", icon: Cpu },
  { id: "physics", name: "Physics", icon: Atom },
  { id: "finance", name: "Finance", icon: Coins },
  { id: "business", name: "Business", icon: TrendingUp },
  { id: "biology", name: "Biology", icon: FlaskConical },
  { id: "art", name: "Art & Design", icon: Palette },
  { id: "literature", name: "Literature", icon: BookOpen },
  { id: "history", name: "History", icon: History },
  { id: "geography", name: "Geography", icon: Globe },
  { id: "music", name: "Music", icon: Music },
  { id: "photography", name: "Photography", icon: Camera },
  { id: "health", name: "Health", icon: Heart },
];

const TOPIC_BY_ID = new Map(
  STUDY_TOPICS.map((t) => [t.id.toLowerCase(), t])
);

const TOPIC_BY_NAME = new Map(
  STUDY_TOPICS.map((t) => [t.name.toLowerCase(), t])
);

/**
 * Resolves a stored topic string (either an ID like "cs" or a label like
 * "Computer Science") into a friendly display label.
 */
export function getTopicDisplayName(topic: string): string {
  const key = topic.trim().toLowerCase();
  const match = TOPIC_BY_ID.get(key) ?? TOPIC_BY_NAME.get(key);
  if (match) return match.name;
  return topic.charAt(0).toUpperCase() + topic.slice(1);
}

/**
 * Returns the best keyword(s) for filtering content locally when a user selects
 * a topic chip (handles short IDs like "cs" matching "computer science").
 */
export function getTopicFilterKeywords(topic: string): string[] {
  const key = topic.trim().toLowerCase();
  const match = TOPIC_BY_ID.get(key);
  if (!match) return [key];
  const extras: Record<string, string[]> = {
    ai: ["ai", "artificial intelligence", "machine learning", "ml", "llm"],
    cs: ["computer science", "cs", "algorithms", "programming", "software"],
    math: ["math", "mathematics", "calculus", "linear algebra", "geometry"],
    tech: ["tech", "technology", "engineering", "software"],
    physics: ["physics", "quantum", "mechanics"],
    finance: ["finance", "investing", "economics", "wealth"],
    business: ["business", "startup", "entrepreneurship", "strategy"],
    biology: ["biology", "genetics", "neuroscience", "life"],
    art: ["art", "design", "ux", "ui"],
    literature: ["literature", "writing", "books"],
    history: ["history", "historical"],
    geography: ["geography", "earth", "climate"],
    music: ["music", "audio", "theory"],
    photography: ["photography", "visual arts", "camera"],
    health: ["health", "wellness", "fitness", "medicine"],
  };
  return extras[match.id] ?? [match.id, match.name.toLowerCase()];
}
