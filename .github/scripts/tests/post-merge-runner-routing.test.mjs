import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const fructa = "runs-on/fructa=fructa-post-merge-x64/env=public-ci";
const sha = "a".repeat(40);
const base = {
  repository: "fructa/fructa", repository_id: "1170821064",
  ref: "refs/heads/master", event_name: "push", sha, run_attempt: 1,
};
// Clones that do not track `.github/workflows` cannot assert workflow content;
// skip with a visible reason instead of crashing on the first read.
const skipWorkflows = existsSync(new URL("../../workflows", import.meta.url))
  ? false
  : ".github/workflows is not tracked in this clone";
const expectedJobs = {
  "docker.yml": ["source_verification", "publication_verification"],
  "cloud-readiness.yml": ["admission", "source_verified"],
  "cloud-migrator-artifacts.yml": [],
  "release-verify.yml": ["typecheck", "general_tests", "serialized_tests", "runner_workflow_evals", "verify_fructa_runner", "build"],
  "runner-chaos-evals.yml": ["chaos_and_recovery"],
  "release.yml": ["plan_preview", "package_preview"],
};
for (const [file, expectedNames] of Object.entries(expectedJobs)) {
  const workflow = skipWorkflows ? "" : readFileSync(new URL(`../../workflows/${file}`, import.meta.url), "utf8");
  const jobs = [...workflow.matchAll(/^  ([a-z_]+):\n([\s\S]*?)(?=^  [a-z_]+:\n|(?![\s\S]))/gm)];
  const routed = jobs.filter(([, , body]) => body.includes(fructa));
  test(`${file}: all intended jobs carry the post-merge guard`, { skip: skipWorkflows }, () => {
    assert.deepEqual(routed.map(([, name]) => name).sort(), [...expectedNames].sort());
  });
  for (const [, job, body] of routed) {
    const expression = body.match(/^    runs-on: \$\{\{ (.+) \}\}$/m)?.[1];
    assert.ok(expression, `${file}/${job} must use an explicit runner expression`);
    const release = file === "release.yml";
    const checkRef = release || file === "release-verify.yml" || file === "runner-chaos-evals.yml";
    const inputs = { ref: sha, source_ref: sha, channel: "cloud-migrator" };
    const defaultContext = { ...base, event_name: release ? "workflow_dispatch" : "push" };
    const cases = [
      { name: "exact master source", expected: fructa },
      { name: "manual exact master source", github: { event_name: "workflow_dispatch" }, expected: fructa },
      { name: "switch disabled", enabled: "false" },
      { name: "switch absent", enabled: "" },
      { name: "malformed switch", enabled: "yes" },
      { name: "fork", github: { repository: "someone/fructa", repository_id: "123" } },
      { name: "repository renamed or transferred", github: { repository_id: "123" } },
      { name: "unapproved PR", github: { event_name: "pull_request", ref: "refs/pull/1/merge" } },
      { name: "PR event even with master ref", github: { event_name: "pull_request" } },
      { name: "privileged PR event", github: { event_name: "pull_request_target" } },
      { name: "workflow completion event", github: { event_name: "workflow_run" } },
      { name: "repository dispatch", github: { event_name: "repository_dispatch" } },
      { name: "scheduled caller", github: { event_name: "schedule" } },
      { name: "branch workflow", github: { ref: "refs/heads/feature" } },
      { name: "release tag", github: { ref: "refs/tags/v2026.911.0" } },
    ];
    if (checkRef) {
      const key = release ? "source_ref" : "ref";
      for (const value of ["b".repeat(40), "refs/pull/1/head", "master", "feature", "v1.0.0", ""]) {
        cases.push({ name: `unverified source ${value || "(empty)"}`, inputs: { [key]: value } });
      }
      cases.push({ name: "missing source identity", github: { sha: "" }, inputs: { [key]: "" } });
    }
    if (release) {
      cases.push({ name: "preview of master", inputs: { channel: "preview" } });
      cases.push({ name: "stable release", inputs: { channel: "stable" } });
    }
    cases.push({ name: "first attempt as a string", github: { run_attempt: "1" }, expected: fructa });
    cases.push({ name: "admitted retry", github: { run_attempt: 2 }, expected: release ? "ubuntu-latest" : fructa });
    cases.push({ name: "later retry", github: { run_attempt: 3 }, expected: release ? "ubuntu-latest" : fructa });
    cases.push({ name: "retry attempt as a string", github: { run_attempt: "2" }, expected: release ? "ubuntu-latest" : fructa });
    cases.push({ name: "missing attempt", github: { run_attempt: undefined } });
    for (const { name, github = {}, inputs: overrides = {}, enabled = "true", expected = "ubuntu-latest" } of cases) {
      test(`${file}/${job}: ${name}`, () => {
        const context = { github: { ...defaultContext, ...github }, inputs: { ...inputs, ...overrides }, vars: { AWS_POST_MERGE_CI_ENABLED: enabled } };
        // These canonical contexts use boolean operators and string comparisons
        // whose results match GitHub's expression evaluation.
        assert.equal(runInNewContext(expression, context), expected);
        const timeout = body.match(/^    timeout-minutes: (.+)$/m)?.[1];
        assert.ok(timeout, "AWS jobs need a timeout below the 45-minute instance lifetime");
        const minutes = timeout.startsWith("${{") ? runInNewContext(timeout.slice(3, -2), context) : Number(timeout);
        if (expected === fructa) assert.ok(minutes > 0 && minutes < 45);
        if (release && job === "plan_preview") assert.equal(minutes, expected === fructa ? 10 : 360);
      });
    }
  }
  if (file === "release.yml") {
    test("npm publisher always uses a GitHub-hosted runner", { skip: skipWorkflows }, () => {
      const publisher = jobs.find(([ , job]) => job === "publish_preview")?.[2];
      assert.match(publisher, /^    runs-on: ubuntu-latest$/m);
      assert.match(publisher, /^    environment: npm-canary$/m);
      assert.match(publisher, /^      id-token: write$/m);
    });
  }
}


test("Cloud source proof keeps source-only gating on protected verification capacity", { skip: skipWorkflows }, () => {
  const workflow = readFileSync(new URL("../../workflows/cloud-readiness.yml", import.meta.url), "utf8");
  const bodies = new Map();
  for (const [name, needs] of [
    ["source_verified", "[admission, verify]"],
  ]) {
    const body = workflow.match(new RegExp(`^  ${name}:\\n([\\s\\S]*?)(?=^  [a-z_]+:|(?![\\s\\S]))`, "m"))?.[1];
    assert.ok(body, `missing ${name} job`);
    bodies.set(name, body);
    assert.match(body, /runs-on:.*fructa-post-merge-x64/);
    assert.doesNotMatch(body, /^ +continue-on-error:|^ +if:.*always\(\)/m);
    assert.match(body, /github\.repository == 'fructa\/fructa'/);
    assert.match(body, /github\.repository_id == '1170821064'/);
    assert.match(body, /github\.ref == 'refs\/heads\/master'/);
    assert.match(body, /needs\.admission\.outputs\.admitted == 'true'/);
    assert.match(body, /^ +SOURCE_SHA: \$\{\{ github.sha \}\}$/m);
    assert.equal(body.match(/^    needs: (.+)$/m)?.[1] ?? null, needs, `${name} prerequisites`);
  }
  assert.match(bodies.get("source_verified"), /^        run: node scripts\/cloud-merge-group-receipt\.mjs --require$/m);
  assert.match(bodies.get("source_verified"), /^        run: node --test scripts\/cloud-source-verification\.test\.mjs scripts\/cloud-merge-group-receipt\.test\.mjs scripts\/github-actions-rate-limit\.test\.mjs scripts\/docker-image-metadata\.test\.mjs packages\/fructa-runner\/scripts\/render-runner-workflow-evalbook\.test\.mjs$/m);
  assert.match(bodies.get("source_verified"), /echo "Cloud source verified v1: \$SOURCE_SHA"/);
});
