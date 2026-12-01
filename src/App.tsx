import { lazy, Suspense, useEffect } from "react";
import { resolveProject } from "./lib/projects";
import { QueryPage } from "./QueryPage";
import { Unavailable } from "./components/Unavailable";

const TataQueryPage = lazy(async () => {
  await import("./tata.css");
  return { default: QueryPage };
});

export function App() {
  const project = resolveProject(window.location.pathname, window.location.search);
  useEffect(() => {
    if (project) {
      const params = new URLSearchParams({ period: String(project.id), act: new URLSearchParams(window.location.search).get("act")! });
      window.history.replaceState(null, "", `/q?${params}${window.location.hash}`);
    }
    document.title = project ? `${project.name} · 活动数据查询` : "创作营 · 活动数据查询";
    document.documentElement.dataset.project = project?.slug ?? "home";
    document.querySelector('meta[name="description"]')?.setAttribute("content", project ? `${project.name}视频与直播活动数据查询` : "选择创作营活动，查询视频与直播数据");
  }, [project]);
  if (!project) return <Unavailable />;
  if (project.slug === "tata") {
    return <Suspense><TataQueryPage key={project.id} project={project} /></Suspense>;
  }
  return <QueryPage key={project.id} project={project} />;
}
