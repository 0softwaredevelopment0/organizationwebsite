import Link from "next/link";
import { prisma } from "@/lib/prisma";
import Icon from "@/components/Icon";

export const dynamic = "force-dynamic";

async function getNews() {
  try {
    return await prisma.news.findMany({
      where: { published: true },
      orderBy: { createdAt: "desc" },
      include: { author: { select: { name: true, image: true } } },
      take: 20,
    });
  } catch {
    return [];
  }
}

export default async function NewsPage() {
  const newsList = await getNews();

  return (
    <div>
      <section className="blueprint border-b" style={{ borderColor: "var(--line)" }}>
        <div className="wrap py-14 md:py-20">
          <p className="eyebrow">News</p>
          <h1 className="font-display font-bold tracking-[-0.035em] leading-[0.95] mt-5 text-[clamp(2.5rem,6vw,4.25rem)]">
            News
          </h1>
          <p className="lede mt-4">
            Release notes, project updates and announcements — mirrored from the Discord server.
          </p>
        </div>
      </section>

      <section className="wrap py-6 pb-24">
        {newsList.length === 0 ? (
          <div className="panel px-6 sm:px-8 py-10">
            <p className="eyebrow">Empty</p>
            <h2 className="font-display text-2xl font-semibold mt-3">Nothing published yet.</h2>
            <p className="lede mt-2 text-[15px]">
              Updates appear here as soon as they are posted. Follow the Discord server to hear about
              them first.
            </p>
            <a
              href="https://discord.com/invite/ASfVV3gCcM"
              target="_blank"
              rel="noopener"
              className="link-arrow mt-5"
            >
              <Icon name="discord" className="text-[15px]" />
              Join the Discord
              <Icon name="external-link" className="text-[12px]" />
            </a>
          </div>
        ) : (
          <div className="border-t" style={{ borderColor: "var(--line-strong)" }}>
            {newsList.map((news) => (
              <Link
                key={news.id}
                href={`/news/${news.slug}`}
                className="row-link group grid gap-4 md:grid-cols-[190px_minmax(0,1fr)_28px] md:gap-8 px-2 sm:px-3 py-7 border-b"
                style={{ borderColor: "var(--line)" }}
              >
                {/* Meta */}
                <div className="flex md:flex-col gap-x-4 gap-y-2 items-center md:items-start mono text-[11px] uppercase tracking-[0.1em]" style={{ color: "var(--text-muted)" }}>
                  <time dateTime={new Date(news.createdAt).toISOString()}>
                    {new Date(news.createdAt).toLocaleDateString("en-US", {
                      year: "numeric",
                      month: "short",
                      day: "2-digit",
                    })}
                  </time>
                  <span className="inline-flex items-center gap-1.5 normal-case tracking-normal">
                    {news.author.image && (
                      <img src={news.author.image} alt="" className="w-[18px] h-[18px] rounded-[2px] object-cover" />
                    )}
                    {news.author.name || "Author"}
                  </span>
                  {news.syncedToDiscord && (
                    <span className="inline-flex items-center gap-1.5" title="Synced with Discord">
                      <Icon name="discord" className="text-[12px]" />
                      Discord
                    </span>
                  )}
                </div>

                {/* Body */}
                <div className="min-w-0">
                  <h2 className="row-title font-display text-xl md:text-[1.6rem] font-semibold tracking-[-0.02em] leading-snug transition-colors">
                    {news.title}
                  </h2>
                  <p className="mt-2 text-[15px] leading-relaxed line-clamp-3" style={{ color: "var(--text-secondary)" }}>
                    {news.content.slice(0, 220)}
                    {news.content.length > 220 ? "…" : ""}
                  </p>
                </div>

                {/* Arrow */}
                <div className="hidden md:flex items-start justify-end pt-1.5">
                  <Icon
                    name="arrow-right"
                    className="text-[17px] transition-transform group-hover:translate-x-1"
                    style={{ color: "var(--text-muted)" }}
                  />
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
