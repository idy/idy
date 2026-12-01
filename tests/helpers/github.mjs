import { PROJECTS } from "../../scripts/project-status.mjs";

export const nootify = PROJECTS.find((project) => project.repository === "idy/nootify");
export const now = "2026-11-12T08:00:00.000Z";
export const ok = (data) => ({ status: 200, data });
export const runs = (...workflow_runs) => ({ total_count: workflow_runs.length, workflow_runs });
export const run = (project = nootify, overrides = {}) => ({
  id: 124, name: "Release", path: ".github/workflows/release.yml",
  head_branch: "v0.2.2", head_sha: "a".repeat(40),
  event: "push", status: "in_progress", conclusion: null,
  html_url: `https://github.com/${project.repository}/actions/runs/${overrides.id ?? 124}`,
  repository: { full_name: project.repository, private: false }, ...overrides,
});
export const release = (project = nootify, overrides = {}) => {
  const tag = overrides.tag_name ?? "v0.2.1";
  return {
    tag_name: tag, draft: false, prerelease: false, published_at: "2026-11-10T08:00:00Z",
    html_url: `https://github.com/${project.repository}/releases/tag/${tag}`,
    zipball_url: `https://api.github.com/repos/${project.repository}/zipball/${tag}`,
    assets: [], ...overrides,
  };
};
export const responses = (project = nootify, overrides = {}) => ({
  in_progress: ok(runs(run(project))), queued: ok(runs()), waiting: ok(runs()),
  release: ok(release(project)), ...overrides,
});
