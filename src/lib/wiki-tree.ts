// Shared tree helpers for the wiki directory structure. Safe to import from
// both server and client components (no Prisma or Node-only imports).

import type { WikiArticle, WikiSection } from "./wiki-types";

export interface WikiDirectoryNode {
  id: string;
  name: string;
  icon: string;
  description: string;
  order: number;
  parentId: string | null;
  isRoot: boolean;
  children: WikiDirectoryNode[];
  articles: WikiArticle[];
}

export function sortByName<T extends { order?: number; name?: string; title?: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const orderDiff = (a.order ?? 0) - (b.order ?? 0);
    if (orderDiff !== 0) return orderDiff;
    const aLabel = a.name ?? a.title ?? "";
    const bLabel = b.name ?? b.title ?? "";
    return aLabel.localeCompare(bLabel);
  });
}

/**
 * Build the nested directory tree from a flat section list and articles.
 * Root sections (isRoot) sit at the top; sections without a parent become
 * children of the first root when available.
 */
export function buildWikiTree(sections: WikiSection[], articles: WikiArticle[]): WikiDirectoryNode[] {
  const nodes = new Map<string, WikiDirectoryNode>();
  for (const section of sections) {
    if (!section.id) continue;
    nodes.set(section.id, {
      id: section.id,
      name: section.name,
      icon: section.icon,
      description: section.description || "",
      order: section.order ?? 0,
      parentId: section.parentId ?? null,
      isRoot: Boolean(section.isRoot),
      children: [],
      articles: [],
    });
  }

  const roots = sortByName(
    Array.from(nodes.values()).filter((node) => node.isRoot)
  );
  const primaryRoot = roots[0] ?? null;

  for (const node of nodes.values()) {
    if (node.isRoot) continue;
    const parent = (node.parentId && nodes.get(node.parentId)) || primaryRoot;
    if (parent && parent.id !== node.id) {
      parent.children.push(node);
    } else {
      roots.push(node);
    }
  }

  const nodeByName = new Map<string, WikiDirectoryNode>();
  for (const node of nodes.values()) nodeByName.set(node.name, node);

  for (const article of articles) {
    const target = nodeByName.get(article.section) || primaryRoot;
    if (target) target.articles.push(article);
  }

  const finalize = (node: WikiDirectoryNode) => {
    node.children = sortByName(node.children);
    node.articles = sortByName(node.articles);
    node.children.forEach(finalize);
  };
  roots.sort((a, b) => Number(b.isRoot) - Number(a.isRoot) || (a.order - b.order) || a.name.localeCompare(b.name));
  roots.forEach(finalize);

  return roots;
}

export interface DirectoryOption {
  id: string;
  name: string;
  depth: number;
  isRoot: boolean;
}

/** Flatten the tree into an indented option list for directory pickers. */
export function flattenDirectoryOptions(roots: WikiDirectoryNode[]): DirectoryOption[] {
  const result: DirectoryOption[] = [];
  const visit = (node: WikiDirectoryNode, depth: number) => {
    result.push({ id: node.id, name: node.name, depth, isRoot: node.isRoot });
    for (const child of node.children) visit(child, depth + 1);
  };
  for (const root of roots) visit(root, 0);
  return result;
}

/** All descendant ids (not including the given id itself). */
export function collectDescendantIds(sections: WikiSection[], id: string): Set<string> {
  const byParent = new Map<string, string[]>();
  for (const section of sections) {
    if (!section.id || !section.parentId) continue;
    const list = byParent.get(section.parentId) || [];
    list.push(section.id);
    byParent.set(section.parentId, list);
  }
  const result = new Set<string>();
  const stack = [...(byParent.get(id) || [])];
  while (stack.length > 0) {
    const current = stack.pop()!;
    if (result.has(current)) continue;
    result.add(current);
    for (const child of byParent.get(current) || []) stack.push(child);
  }
  return result;
}

/** Directory path from the root down to the given directory name. */
export function getDirectoryPath(sections: WikiSection[], name: string): WikiSection[] {
  const byName = new Map<string, WikiSection>();
  const byId = new Map<string, WikiSection>();
  for (const section of sections) {
    byName.set(section.name, section);
    if (section.id) byId.set(section.id, section);
  }
  const path: WikiSection[] = [];
  let current = byName.get(name);
  const seen = new Set<string>();
  while (current) {
    path.unshift(current);
    if (!current.parentId || seen.has(current.parentId)) break;
    seen.add(current.parentId);
    current = byId.get(current.parentId);
  }
  return path;
}

/** Logical path string like "/" or "/guides/setup" for display. */
export function directoryPathLabel(sections: WikiSection[], name: string): string {
  const path = getDirectoryPath(sections, name);
  if (path.length === 0) return "/";
  const names = path.filter((section) => !section.isRoot).map((section) => section.name);
  if (names.length === 0) return "/";
  return `/${names.join("/")}`;
}
