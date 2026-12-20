import Link from "next/link";
import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { notFound } from "next/navigation";
import Icon from "@/components/Icon";

// Sanitize <title> text so admin-authored characters like </title><script>
// cannot break out of the tag in the document head.
function titleToSafeText(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const news = await prisma.news.findUnique({
    where: { slug, published: true },
    select: { title: true },
  });
  if (!news) return { title: "News" };
  return { title: titleToSafeText(news.title) };
}

export default async function NewsArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const news = await prisma.news.findUnique({
    where: { slug, published: true },
    include: { author: { select: { name: true, image: true } } },
  });

  if (!news) notFound();

  return (
    <div className="wrap py-12 md:py-16">
      <div className="max-w-[780px] mx-auto">
        <Link href="/news" className="link-arrow">
          <Icon name="arrow-left" className="text-[14px]" />
          All news
        </Link>

        <article className="mt-8">
          <div
            className="flex flex-wrap items-center gap-x-3 gap-y-1.5 mono text-[11px] uppercase tracking-[0.1em]"
            style={{ color: "var(--text-muted)" }}
          >
            {news.author.image && (
              <img src={news.author.image} alt="" className="w-5 h-5 rounded-[2px] object-cover" />
            )}
            <span className="normal-case tracking-normal">{news.author.name || "Author"}</span>
            <span aria-hidden="true">/</span>
            <time dateTime={new Date(news.createdAt).toISOString()}>
              {new Date(news.createdAt).toLocaleDateString("en-US", {
                year: "numeric",
                month: "long",
                day: "numeric",
              })}
            </time>
            {news.syncedToDiscord && (
              <>
                <span aria-hidden="true">/</span>
                <span className="inline-flex items-center gap-1.5">
                  <Icon name="discord" className="text-[12px]" />
                  Synced with Discord
                </span>
              </>
            )}
          </div>

          <h1 className="font-display font-bold tracking-[-0.03em] leading-[1.05] mt-5 text-[clamp(2rem,5vw,3.1rem)]">
            {news.title}
          </h1>

          <hr className="rule my-8" />

          <div className="doc">
            {news.content.split("\n").map((line, i) => (
              <p key={i}>{line}</p>
            ))}
          </div>
        </article>

        <hr className="rule mt-12 mb-8" />
        <Link href="/news" className="link-arrow">
          <Icon name="arrow-left" className="text-[14px]" />
          Back to news
        </Link>
      </div>
    </div>
  );
}
