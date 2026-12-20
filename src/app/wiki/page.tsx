import Link from "next/link";
import type { Metadata } from "next";
import { getWikiArticles, getWikiSections } from "@/lib/wiki";
import Icon from "@/components/Icon";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Wiki" };

export default async function WikiPage() {
  const [sections, articles] = await Promise.all([
    getWikiSections(),
    getWikiArticles(false),
  ]);

  return (
    <div>
      <section className="blueprint border-b" style={{ borderColor: "var(--line)" }}>
        <div className="wrap py-14 md:py-20">
          <p className="eyebrow">Documentation</p>
          <h1 className="font-display font-bold tracking-[-0.035em] leading-[0.95] mt-5 text-[clamp(2.5rem,6vw,4.25rem)]">
            Wiki
          </h1>
          <p className="lede mt-4">
            Documentation for our projects — setup, features, commands and systems.
          </p>
        </div>
      </section>

      <section className="wrap py-12 pb-24">
        {articles.length === 0 && (
          <div className="panel px-6 sm:px-8 py-10">
            <p className="eyebrow">Empty</p>
            <h2 className="font-display text-2xl font-semibold mt-3">No wiki articles yet.</h2>
            <p className="lede mt-2 text-[15px]">
              Documentation is on its way. In the meantime, the GitHub repositories hold the source
              and README files.
            </p>
            <a
              href="https://github.com/0softwaredevelopment0"
              target="_blank"
              rel="noopener"
              className="link-arrow mt-5"
            >
              <Icon name="github" className="text-[15px]" />
              Browse GitHub
              <Icon name="external-link" className="text-[12px]" />
            </a>
          </div>
        )}

        {sections.map((section) => {
          const sectionArticles = articles.filter((a) => a.section === section.name);
          return (
            <section key={section.name} className="mb-14 last:mb-0">
              <div className="flex items-start gap-3 pb-4 border-b" style={{ borderColor: "var(--line-strong)" }}>
                <Icon name={section.icon} className="text-[18px] mt-1" style={{ color: "var(--accent)" }} />
                <div>
                  <h2 className="font-display text-2xl font-semibold tracking-[-0.02em]">
                    {section.name}
                  </h2>
                  {section.description && (
                    <p className="mt-1 text-sm" style={{ color: "var(--text-muted)" }}>
                      {section.description}
                    </p>
                  )}
                </div>
              </div>

              {sectionArticles.length === 0 ? (
                <p className="py-5 text-sm" style={{ color: "var(--text-muted)" }}>
                  No articles in this section yet.
                </p>
              ) : (
                <div>
                  {sectionArticles.map((article) => (
                    <Link
                      key={article.slug}
                      href={`/wiki/${article.slug}`}
                      className="row-link group flex items-center justify-between gap-4 px-2 sm:px-3 py-4 border-b"
                      style={{ borderColor: "var(--line)" }}
                    >
                      <span className="flex items-center gap-3 min-w-0">
                        <Icon name={article.icon} className="text-[15px]" style={{ color: "var(--text-muted)" }} />
                        <span className="row-title font-medium truncate transition-colors">
                          {article.title}
                        </span>
                      </span>
                      <span className="flex items-center gap-4 shrink-0 mono text-[11px]" style={{ color: "var(--text-muted)" }}>
                        <span className="hidden sm:inline">Updated {article.updated}</span>
                        <Icon
                          name="arrow-right"
                          className="text-[15px] transition-transform group-hover:translate-x-1"
                        />
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </section>
          );
        })}
      </section>
    </div>
  );
}
