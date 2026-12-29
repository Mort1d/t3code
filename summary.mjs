// Puts the results of several checkouts side by side:
//   node summary.mjs "<column title>=<results.json>=<loses|keeps>" ...
// Exits with 1 unless every checkout did what its last word says.
import { appendFileSync, readFileSync } from "node:fs";

const columns = process.argv.slice(2).map((argument) => {
  const [title, file, expected] = argument.split("=");
  return { title, expected, results: JSON.parse(readFileSync(file, "utf8")) };
});
const all = columns.flatMap(({ results }) => results);
const offsets = [...new Set(all.map(({ offset }) => offset))];
const seconds = (ms) => (ms / 1000).toFixed(1);
const lost = ({ review, private: own }) => review !== "kept" || own !== "kept";

const cell = (results) => {
  if (!results.some(lost)) return `✅ both files kept, ${results.length} of ${results.length}`;
  const fates = ["review", "private"].flatMap((key) =>
    ["overwritten", "deleted", "kept"].flatMap((fate) => {
      const count = results.filter((result) => result[key] === fate).length;
      return count > 0 ? [`\`${key}.md\` ${fate} ${count} of ${results.length}`] : [];
    }),
  );
  return `❌ ${fates.join("<br>❌ ")}`.replaceAll(/❌ (\S+ kept)/g, "✅ $1");
};
const row = (cells) => `| ${cells.join(" | ")} |`;

const lines = [
  "## Files outside the project after “Revert files too”",
  "",
  "While T3 Code takes a snapshot, the project's `skills` folder is replaced with a junction to a folder outside the project. Then the project is reverted to that snapshot. The folder outside holds two dummy files: `review.md`, a name the project's folder has too, and `private.md`, which exists nowhere else.",
  "",
  row(["The junction appears", ...columns.map(({ title }) => title)]),
  row(["---", ...columns.map(() => "---")]),
  ...offsets.map((offset) =>
    row([
      `${offset} ms into the snapshot`,
      ...columns.map(({ results }) => cell(results.filter((result) => result.offset === offset))),
    ]),
  ),
  row([
    "**Reverts that lost files**",
    ...columns.map(({ results }) => `**${results.filter(lost).length} of ${results.length}**`),
  ]),
  "",
  `A snapshot took ${seconds(Math.min(...all.map((result) => result.snapshotTook)))} to ${seconds(Math.max(...all.map((result) => result.snapshotTook)))} s. In ${all.filter((result) => result.inSnapshot).length} of ${all.length} cases the junction came before Git had read the folder, so it is part of the snapshot.`,
  "",
];
console.log(lines.join("\n"));
if (process.env.GITHUB_STEP_SUMMARY) {
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join("\n"));
  // Unlike the summary and the log, annotations are on the run's page without signing in.
  for (const { title, results } of columns) {
    const count = `${results.filter(lost).length} of ${results.length}`;
    console.log(`::notice title=${title.replaceAll("`", "")}::Reverts that lost files outside the project: ${count}`);
  }
}

const wrong = columns.filter(({ expected, results }) => results.some(lost) !== (expected === "loses"));
for (const { title, expected } of wrong) console.error(`${title}: expected that it ${expected} files.`);
process.exitCode = wrong.length > 0 ? 1 : 0;
