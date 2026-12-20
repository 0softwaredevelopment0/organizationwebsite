import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getWikiArticle, getWikiArticles } from "@/lib/wiki";
import WikiMarkdown from "@/components/WikiMarkdown";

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
  const [article, allArticles] = await Promise.all([
    getWikiArticle(slug),
    getWikiArticles(false),
  ]);
  if (!article) notFound();

  const sectionArticles = allArticles.filter(
    (a) => a.section === article.section && a.slug !== article.slug
  );

  return (
    <div className="px-6 py-16">
      <div className="mx-auto" style={{ maxWidth: "800px" }}>
        <Link
          href="/wiki"
          className="inline-flex items-center gap-2 text-sm font-semibold mb-8 transition-colors hover:gap-3"
          style={{ color: "var(--accent-cyan)" }}
        >
          <i className="fa-solid fa-arrow-left"></i> Back to wiki
        </Link>

        <article>
          <div className="flex items-center gap-3 mb-2">
            <i className={article.icon} style={{ color: "var(--accent-cyan)" }}></i>
            <span className="text-xs uppercase tracking-wide" style={{ color: "var(--text-muted)" }}>
              {article.section}
            </span>
          </div>
          <h1 className="text-3xl md:text-4xl font-extrabold mb-2">{article.title}</h1>
          <div className="text-xs mb-8" style={{ color: "var(--text-muted)" }}>
            Updated {article.updated}
          </div>

          <div>
            <WikiMarkdown content={article.content} />
          </div>
        </article>

        {sectionArticles.length > 0 && (
          <div className="mt-14">
            <h2 className="text-lg font-bold mb-4" style={{ color: "var(--text-primary)" }}>
              More in {article.section}
            </h2>
            <div className="grid gap-3 md:grid-cols-2">
              {sectionArticles.map((a) => (
                <Link
                  key={a.slug}
                  href={`/wiki/${a.slug}`}
                  className="flex items-center gap-2 p-4 rounded-xl border transition-all hover:scale-[1.02]"
                  style={{ borderColor: "var(--border-color)" }}
                >
                  <i className={a.icon} style={{ color: "var(--accent-purple)" }}></i>
                  <span className="font-semibold">{a.title}</span>
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
