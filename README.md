# A junction that appears during a snapshot

One scenario for [pingdotgg/t3code](https://github.com/pingdotgg/t3code) on Windows. While T3 Code takes a snapshot of a project, one of the project's folders is replaced with a junction to a folder outside the project. Then the project is reverted to that snapshot, as **Revert files too** does. The question is what happens to the files outside.

- `junction-during-snapshot.ts` is the scenario. It uses the checkout's own Git driver with the real Git, real junctions and the real clock, in new temporary folders.
- `summary.mjs` puts the results of several checkouts in one table.
- The workflow runs the scenario on `main`, on the same `main` plus the fix, and on the pull request's head. The table is in the job summary.

To run it yourself, in a T3 Code checkout on Windows with dependencies installed:

```sh
curl.exe -fsSL -o apps/server/src/vcs/junction-during-snapshot.ts https://raw.githubusercontent.com/Mort1d/t3code/lab/junction-during-snapshot/junction-during-snapshot.ts && node apps/server/src/vcs/junction-during-snapshot.ts
```
