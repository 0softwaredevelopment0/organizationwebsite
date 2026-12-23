import type { WikiArticle, WikiSection } from "@/lib/wiki-types";

export interface AdminArticle extends WikiArticle {
  id: string;
  published: boolean;
  order: number;
  content: string;
}

export interface AdminSection extends WikiSection {
  id: string;
  order: number;
  parentId: string | null;
  isRoot: boolean;
}

export interface ArticleDraft {
  id: string | null;
  title: string;
  slug: string;
  slugTouched: boolean;
  section: string;
  icon: string;
  updated: string;
  published: boolean;
  order: number;
  content: string;
}

export interface SectionDraft {
  id: string | null;
  name: string;
  icon: string;
  description: string;
  order: string;
  parentId: string;
  isRoot: boolean;
}

export interface ConfirmRequest {
  title: string;
  message: string;
  details?: string[];
  confirmLabel: string;
  onConfirm: () => Promise<void> | void;
}
