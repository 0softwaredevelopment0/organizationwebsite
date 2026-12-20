import ProjectsClient from "./ProjectsClient";

const langColors: Record<string, string> = {
  Java: "#b07219",
  TypeScript: "#3178c6",
  JavaScript: "#f1e05a",
  Kotlin: "#A97BFF",
  Python: "#3572A5",
  HTML: "#e34c26",
  CSS: "#563d7c",
  Shell: "#89e051",
};

async function getAllRepos() {
  try {
    const headers: HeadersInit = {};
    if (process.env.GITHUB_TOKEN) {
      headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
    }

    const res = await fetch(
      "https://api.github.com/orgs/0softwaredevelopment0/repos?sort=updated&per_page=100",
      { headers, next: { revalidate: 300 } }
    );

    if (!res.ok) throw new Error("GitHub API error");

    const repos = await res.json();
    if (!Array.isArray(repos)) throw new Error("Unexpected GitHub API response");
    return repos
      .sort((a: any, b: any) => b.stargazers_count - a.stargazers_count)
      .map((repo: any) => ({
        name: repo.name,
        description: repo.description || "No description",
        url: repo.html_url,
        language: repo.language || "N/A",
        stars: repo.stargazers_count || 0,
        forks: repo.forks_count || 0,
        watchers: repo.watchers_count || 0,
        langColor: langColors[repo.language] || "#8b949e",
        updatedAt: repo.updated_at,
        pushedAt: repo.pushed_at,
        topics: repo.topics || [],
        visibility: repo.visibility || "public",
      }));
  } catch {
    return null;
  }
}

export const metadata = {
  title: "Projects — Software Development",
  description: "All open-source projects of the Software Development organization on GitHub",
};

export default async function ProjectsPage() {
  const repos = await getAllRepos();

  return (
    <div>
      <section className="blueprint border-b" style={{ borderColor: "var(--line)" }}>
        <div className="wrap py-14 md:py-20">
          <p className="eyebrow">Index</p>
          <h1 className="font-display font-bold tracking-[-0.035em] leading-[0.95] mt-5 text-[clamp(2.5rem,6vw,4.25rem)]">
            Projects
          </h1>
          <p className="lede mt-4">
            Every public repository in the organization, pulled live from GitHub and ordered by
            stars.
          </p>
          {repos && (
            <p className="mono text-[11px] uppercase tracking-[0.14em] mt-5" style={{ color: "var(--text-muted)" }}>
              {repos.length} repositories
            </p>
          )}
        </div>
      </section>

      <section className="wrap py-10 pb-24">
        <ProjectsClient repos={repos} />
      </section>
    </div>
  );
}
