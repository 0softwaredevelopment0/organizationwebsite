import Link from "next/link";
import type { Metadata } from "next";
import { getWikiArticles, getWikiSections } from "@/lib/wiki";
import { buildWikiTree } from "@/lib/wiki-tree";
import WikiTreeView from "@/components/WikiTreeView";
import Icon from "@/components/Icon";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Wiki" };

export default async function WikiPage() {
  const [sections, articles] = await Promise.all([
    getWikiSections(),
    getWikiArticles(false),
  ]);
  const tree = buildWikiTree(sections, articles);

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
          <div className="panel px-6 sm:px-8 py-8 mb-10">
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

        <WikiTreeView roots={tree} />

        {articles.length > 0 && (
          <p className="mt-12 text-sm" style={{ color: "var(--text-muted)" }}>
            Documents are managed in the admin panel.{" "}
            <Link href="/wiki" className="underline underline-offset-2" style={{ color: "var(--text-secondary)" }}>
              Back to top
            </Link>
          </p>
        )}
      </section>
    </div>
  );
}
