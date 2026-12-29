// Does "Revert files too" keep files that live outside the project, behind a junction that
// appeared while T3 Code was taking the snapshot?
//
// Copy this file into apps/server/src/vcs of a T3 Code checkout on Windows, then:
//   node apps/server/src/vcs/junction-during-snapshot.ts
//
// It runs the checkout's own Git driver with the real Git, real junctions and the real clock.
// Every case gets a new temporary folder. Nothing outside those folders is touched.
import * as NodeChildProcess from "node:child_process";
import * as NodeFS from "node:fs";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";

import * as NodeCrypto from "@effect/platform-node/NodeCrypto";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { CheckpointRef } from "@t3tools/contracts/baseSchemas";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as ManagedRuntime from "effect/ManagedRuntime";

import * as ServerConfig from "../config.ts";
import * as GitVcsDriver from "./GitVcsDriver.ts";
import * as VcsDriver from "./VcsDriver.ts";
import * as VcsProcess from "./VcsProcess.ts";

const { env } = process;
/** When the junction appears, in ms after the snapshot started. */
const OFFSETS = (env.OFFSETS ?? "100,200,300,400,600,900").split(",").map(Number);
const RUNS = Number(env.RUNS ?? 1);
/** Every other file is edited, so a snapshot has FILES / 2 files to store. It should take 2 s or more. */
const FILES = Number(env.FILES ?? 2000);

if (process.platform !== "win32") throw new Error("Junctions exist only on Windows.");

const runtime = ManagedRuntime.make(
  GitVcsDriver.layerVcs.pipe(
    Layer.provide(ServerConfig.layerTest(process.cwd(), { prefix: "t3-junction-" })),
    Layer.provide(VcsProcess.layer),
    Layer.provide(Layer.mergeAll(NodeServices.layer, NodeCrypto.layer)),
  ),
);
const { checkpoints } = await runtime.runPromise(VcsDriver.VcsDriver);

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const write = (file: string, text: string) => {
  NodeFS.mkdirSync(NodePath.dirname(file), { recursive: true });
  NodeFS.writeFileSync(file, text);
};
const fate = (file: string, text: string) =>
  !NodeFS.existsSync(file)
    ? "deleted"
    : NodeFS.readFileSync(file, "utf8") === text
      ? "kept"
      : "overwritten";

async function scenario(root: string, offset: number) {
  const project = NodePath.join(root, "project");
  const outside = NodePath.join(root, "outside");
  const skills = NodePath.join(project, "skills");
  const git = (...args: ReadonlyArray<string>) =>
    NodeChildProcess.execFileSync("git", ["-C", project, ...args], { encoding: "utf8" });
  const file = (index: number) => NodePath.join(project, `src/${index % 80}/file-${index}.txt`);

  // The project has a committed skills folder. Another one, with two files, lives outside it.
  for (let index = 0; index < FILES; index++) write(file(index), `line ${index}\n`);
  write(NodePath.join(skills, "review.md"), "from the project\n");
  write(NodePath.join(outside, "review.md"), "my own review\n");
  write(NodePath.join(outside, "private.md"), "the only copy\n");
  git("init", "--quiet");
  git("config", "core.autocrlf", "false");
  git("config", "user.name", "scenario");
  git("config", "user.email", "scenario@example.invalid");
  // One pack instead of thousands of small object files: only the setup gets faster.
  git("-c", "core.bigFileThreshold=1", "add", "--all");
  git("commit", "--quiet", "--message", "start");
  for (let index = 0; index < FILES; index += 2) write(file(index), `edited ${index}\n`);

  // 1. T3 Code takes a snapshot. While it runs, the folder is replaced with a junction.
  const snapshot = CheckpointRef.make("refs/t3/scenario/snapshot");
  const began = performance.now();
  const sinceBegan = () => Math.round(performance.now() - began);
  const taken = runtime
    .runPromise(checkpoints.captureCheckpoint({ cwd: project, checkpointRef: snapshot }))
    .then(sinceBegan);
  await sleep(offset);
  NodeFS.rmSync(skills, { recursive: true });
  NodeFS.symlinkSync(outside, skills, "junction");
  const junctionAt = sinceBegan();
  const snapshotTook = await taken;

  // 2. "Revert files too": the calls CheckpointService.restore makes, in its order.
  const beforeRevert = CheckpointRef.make("refs/t3/scenario/before-revert");
  const { prepared } = await runtime.runPromise(
    Effect.all(
      {
        captured: checkpoints.captureCheckpoint({
          cwd: project,
          checkpointRef: beforeRevert,
          anySize: true,
        }),
        prepared: checkpoints.prepareRestore!({ cwd: project, checkpointRef: snapshot }),
      },
      { concurrency: "unbounded" },
    ),
  );
  const reverted = await runtime.runPromise(
    checkpoints.restoreCheckpoint({
      cwd: project,
      checkpointRef: snapshot,
      currentCheckpointRef: beforeRevert,
      fallbackToHead: false,
      ...(prepared === undefined ? {} : { prepared }),
    }),
  );
  if (!reverted) throw new Error("The revert did not run.");

  return {
    offset,
    junctionAt,
    snapshotTook,
    // Git had not read the folder yet, so the snapshot holds the files behind the junction.
    inSnapshot: git("ls-tree", "-r", "--name-only", snapshot).includes("skills/private.md"),
    review: fate(NodePath.join(outside, "review.md"), "my own review\n"),
    private: fate(NodePath.join(outside, "private.md"), "the only copy\n"),
  };
}

const results: Array<Awaited<ReturnType<typeof scenario>>> = [];
const root = NodeFS.realpathSync.native(
  NodeFS.mkdtempSync(NodePath.join(NodeOS.tmpdir(), "t3-junction-")),
);
try {
  console.log("junction made at | snapshot took | outside/review.md | outside/private.md");
  for (let run = 1; run <= RUNS; run++) {
    for (const offset of OFFSETS) {
      const result = await scenario(NodePath.join(root, `${run}-${offset}`), offset);
      results.push(result);
      console.log(
        [
          `${result.junctionAt} ms`.padStart(16),
          `${result.snapshotTook} ms`.padStart(13),
          result.review.padEnd(17),
          `${result.private}${result.inSnapshot ? " (Git had not read the folder yet)" : ""}`,
        ].join(" | "),
      );
    }
  }
} finally {
  await runtime.dispose();
  NodeFS.rmSync(root, { recursive: true, force: true });
}
const lost = results.filter((result) => result.private !== "kept" || result.review !== "kept");
console.log(`\nFiles outside the project were changed in ${lost.length} of ${results.length} reverts.`);
if (env.RESULTS) NodeFS.writeFileSync(env.RESULTS, JSON.stringify(results));
