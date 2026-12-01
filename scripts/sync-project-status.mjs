import { execFile } from "node:child_process";
import { rename, rm, writeFile } from "node:fs/promises";
import { promisify } from "node:util";
import { pathToFileURL } from "node:url";
import { PROJECTS, createSnapshot, hasUsableData, normalizeProject, projectEndpoints } from "./project-status.mjs";

const exec = promisify(execFile);

async function requestGitHub(endpoint) {
  let output;
  try {
    ({ stdout: output } = await exec("gh", ["api", "--hostname", "github.com", "--include", endpoint], {
      encoding: "utf8", timeout: 20000, maxBuffer: 8 * 1024 * 1024,
    }));
  } catch (error) {
    if (error.killed || error.code === "ERR_CHILD_PROCESS_STDIO_MAXBUFFER") {
      return { error: error.killed ? "timeout" : "too-large" };
    }
    output = error.stdout ?? "";
  }
  const status = Number(/^HTTP\/\S+ (\d{3})/.exec(output)?.[1]);
  if (!status) return { error: "network" };
  if (status !== 200) return { status };
  try {
    return { status, data: JSON.parse(output.replace(/^[\s\S]*?\r?\n\r?\n/, "")) };
  } catch {
    return { status, error: "invalid-json" };
  }
}

export async function collectSnapshot({ projects = PROJECTS, request = requestGitHub, now = () => new Date().toISOString() } = {}) {
  async function collect(project) {
    const base = `/repos/${project.repository}`;
    const metadata = await request(base);
    const responses = {};
    if (metadata.status === 200 && metadata.data?.visibility === "public" &&
        metadata.data.full_name?.toLowerCase() === project.repository.toLowerCase()) {
      const endpoints = projectEndpoints(project);
      responses.release = await request(endpoints.release);
      if (responses.release.status === 404) responses.fallback = await request(endpoints.fallback);
      for (const [status, endpoint] of Object.entries(endpoints.releasing ?? {})) {
        responses[status] = await request(endpoint);
      }
    } else {
      responses.repository = metadata;
    }
    return normalizeProject(project, responses, now());
  }
  const results = [];
  for (let index = 0; index < projects.length; index += 3) {
    results.push(...await Promise.all(projects.slice(index, index + 3).map(collect)));
  }
  const snapshot = createSnapshot(results, now());
  if (!hasUsableData(snapshot)) throw new Error("No usable project status. Previous snapshot preserved.");
  return snapshot;
}

async function main() {
  const snapshot = await collectSnapshot();
  const target = new URL("../docs/project-status.json", import.meta.url);
  const temporary = new URL(`${target.href}.${process.pid}.tmp`);
  try {
    await writeFile(temporary, `${JSON.stringify(snapshot, null, 2)}\n`, { flag: "wx" });
    await rename(temporary, target);
  } finally {
    await rm(temporary, { force: true });
  }
  for (const record of Object.values(snapshot.projects)) {
    if (record.errors.length) console.warn(`${record.repository}: ${record.errors.join(", ")}`);
  }
  console.log(`Saved release status for ${Object.keys(snapshot.projects).length} projects.`);
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main().catch((error) => { console.error(error.message); process.exitCode = 1; });
}
