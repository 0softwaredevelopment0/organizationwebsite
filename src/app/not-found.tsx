import Link from "next/link";
import Icon from "@/components/Icon";

export default function NotFound() {
  return (
    <div className="blueprint border-b" style={{ borderColor: "var(--line)" }}>
      <div className="wrap min-h-[62vh] flex flex-col justify-center py-20">
        <p className="eyebrow">Error 404</p>
        <p
          className="font-display font-bold leading-none tracking-[-0.04em] mt-6"
          style={{ fontSize: "clamp(5rem, 16vw, 10rem)" }}
        >
          404
        </p>
        <h1 className="font-display text-2xl md:text-3xl font-semibold mt-6">Page not found</h1>
        <p className="lede mt-3">
          This page doesn&apos;t exist or has been moved. Check the address, or head back to the start.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/" className="btn btn-primary">
            <Icon name="arrow-left" className="text-[15px]" />
            Back to home
          </Link>
          <Link href="/projects" className="btn btn-secondary">
            Browse projects
          </Link>
        </div>
      </div>
    </div>
  );
}
