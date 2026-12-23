import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getWikiArticle, getWikiArticles, getWikiSections } from "@/lib/wiki";
import { directoryPathLabel } from "@/lib/wiki-tree";
import WikiMarkdown from "@/components/WikiMarkdown";
import WikiLink from "@/components/WikiLink";
import WikiIcon from "@/components/WikiIcon";
import Icon from "@/components/Icon";

export const dynamic = "force-dynamic";

// Sanitize <title> text so admin-authored characters like </title><script>
// cannot break out of the tag in the document head.
function titleToSafeText(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const article = await getWikiArticle(slug);
  return { title: article ? titleToSafeText(article.title) : "Wiki" };
}

export default async function WikiArticlePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [article, allArticles, sections] = await Promise.all([
    getWikiArticle(slug),
    getWikiArticles(false),
    getWikiSections(),
  ]);
  if (!article) notFound();

  const sectionArticles = allArticles.filter(
    (a) => a.section === article.section && a.slug !== article.slug
  );
  const pathLabel = directoryPathLabel(sections, article.section);

  return (
    <div className="wrap py-12 md:py-16">
      <div className="max-w-[840px] mx-auto">
        <WikiLink href="/wiki" className="link-arrow">
          <Icon name="arrow-left" className="text-[14px]" />
          Wiki
        </WikiLink>

        <article className="mt-8">
          <div className="flex items-center gap-2 mono text-[11px] uppercase tracking-[0.12em] flex-wrap" style={{ color: "var(--accent)" }}>
            <WikiIcon name={article.icon} className="text-[14px]" />
            <span>{pathLabel === "/" ? "/" : pathLabel}</span>
          </div>
          <h1 className="font-display font-bold tracking-[-0.03em] leading-[1.05] mt-4 text-[clamp(2rem,5vw,3.1rem)]">
            {article.title}
          </h1>
          <p className="mt-3 mono text-[11px] uppercase tracking-[0.1em]" style={{ color: "var(--text-muted)" }}>
            Updated {article.updated}
          </p>

          <hr className="rule my-8" />

          <WikiMarkdown content={article.content} />
        </article>

        {sectionArticles.length > 0 && (
          <aside className="mt-14 pt-8 border-t" style={{ borderColor: "var(--line-strong)" }}>
            <h2 className="mono text-[11px] font-medium uppercase tracking-[0.14em] mb-3" style={{ color: "var(--text-muted)" }}>
              More in {pathLabel === "/" ? "/" : pathLabel}
            </h2>
            <div>
              {sectionArticles.map((a) => (
                <WikiLink
                  key={a.slug}
                  href={`/wiki/${a.slug}`}
                  className="row-link group flex items-center justify-between gap-4 px-2 sm:px-3 py-3.5 border-b"
                  style={{ borderColor: "var(--line)" }}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <WikiIcon name={a.icon} className="text-[14px]" style={{ color: "var(--text-muted)" }} />
                    <span className="row-title font-medium truncate transition-colors">{a.title}</span>
                  </span>
                  <Icon
                    name="arrow-right"
                    className="text-[15px] shrink-0 transition-transform group-hover:translate-x-1"
                    style={{ color: "var(--text-muted)" }}
                  />
                </WikiLink>
              ))}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
