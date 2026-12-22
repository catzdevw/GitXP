import { setTimeout as sleep } from "node:timers/promises";
import { pathToFileURL } from "node:url";

class ReleaseError extends Error {}

export async function deploy(env, send = fetch, wait = sleep) {
  const {
    RENDER_API_KEY: token,
    RENDER_WEB_ID: web,
    RENDER_WORKER_ID: worker,
    GITXP_ORIGIN: origin,
    GITXP_ENV: stage,
    IMAGE_DIGEST: digest,
    GITHUB_SHA: revision,
  } = env;
  if (
    !["staging", "production"].includes(stage) ||
    !token ||
    !/^sha256:[0-9a-f]{64}$/.test(digest) ||
    !/^[0-9a-f]{40}$/.test(revision) ||
    ![web, worker].every((id) => /^srv-[a-z0-9]+$/.test(id)) ||
    web === worker ||
    !origin?.startsWith("https://") ||
    new URL(origin).origin !== origin
  )
    throw new ReleaseError("Invalid deployment inputs");
  const imageUrl = `ghcr.io/catzdevw/gitxp@${digest}`;
  async function render(path, body) {
    const res = await send(`https://api.render.com/v1/services/${path}`, {
      method: body ? "POST" : "GET",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) throw new ReleaseError(`Render API returned ${res.status}`);
    return res.json();
  }
  const services = [
    [web, "web"],
    [worker, "worker"],
  ];
  for (const [id, role] of services) {
    const service = await render(id);
    if (
      service.name !== `gitxp-${stage}-${role}` ||
      service.type !== (role === "web" ? "web_service" : "background_worker")
    )
      throw new ReleaseError("Target service does not match environment");
  }
  async function rollout(id, role) {
    const deployment = await render(`${id}/deploys`, { imageUrl });
    if (!/^dep-[a-z0-9]+$/.test(deployment.id))
      throw new ReleaseError("Render did not return a deployment ID");
    for (let attempt = 0; attempt < 90; attempt++) {
      await wait(5000);
      const { status } = await render(`${id}/deploys/${deployment.id}`);
      if (status === "live") return;
      if (
        ![
          "created",
          "queued",
          "build_in_progress",
          "pre_deploy_in_progress",
          "update_in_progress",
        ].includes(status)
      )
        throw new ReleaseError(`${role} rollout stopped. Inspect the Render deploy log.`);
    }
    throw new ReleaseError(`${role} rollout timed out`);
  }
  async function probe(path) {
    for (let i = 0; i < 15; i++) {
      try {
        const response = await send(origin + path, {
          redirect: "error",
          cache: "no-store",
          signal: AbortSignal.timeout(5000),
        });
        if (response.ok) {
          const data = await response.json();
          if (data.status === "ready" && data.revision === revision) return;
        } else await response.body?.cancel();
      } catch {}
      await wait(3000);
    }
    throw new ReleaseError(`${path} did not confirm the expected revision`);
  }
  await rollout(web, "web");
  await probe("/health/ready");
  await rollout(worker, "worker");
  await probe("/health/worker");
  await probe("/health/ready");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await deploy(process.env);
    console.info("Web and worker are serving the tested revision.");
  } catch (error) {
    console.error(
      "Release halted.",
      error instanceof ReleaseError ? error.message : "Check the target and network.",
    );
    process.exitCode = 1;
  }
}
