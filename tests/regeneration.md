# Manual regression test for import aliases

Run this in a disposable project with the current OnlyHuman skill. The agent performs regeneration, so the Node suite checks the expected file formats separately.

1. Copy the Workspace example from [Import aliases](../doc/DETAILS.md#import-aliases) into `spec/workspace.human`. Give both storage files an `@Storage` header with a child. Add `$Record` and `?Ready` headers with children to the file storage spec.
2. Ask the agent to `regen` workspace. Check that both import paths still end in `.human` and each mode still uses its original qualified service.
3. In the test fixture, create `spec/storage/cache.bot` defining another `@Storage`. Seed the existing workspace bot with `import storage/cache.bot as @Cache` and a fallback child using `@Cache.Storage`. Give `@Workspace` a same-line pointer to a real implementation in the project.
4. Add `- when @File.?Ready -> read @File.$Record` under `@Workspace` in the human file. Ask for `regen` again. Verify that the new references, all three distinct imports and service references, and the original workspace pointer are present.
5. Lint both files. Run `onlyhuman def '@Cache.Storage' spec/workspace.bot` and check that it opens the cache spec. Check the other service names against their original human files and use Go to Definition on the workspace bot header to verify the code pointer.

## Manual regression test for verified pointers

Use a disposable project with the current skill and an existing HTTP handler. Start with no agent implementation.

1. Create `spec/agent.human` with a requirement that references `@Agent`, a matching service header and a child `- %execute // run the task`. Ask for `regen`. Verify that the service and method have no pointers, including to the handler, and that lint accepts the draft.
2. Save the reviewed text, then ask for `approve`. Confirm that tests pass, each new pointer opens the actual implementing line, and removing just the appended pointers restores the reviewed text byte for byte.
3. Add a proposed `- %validate` to the human spec. Move the existing implementation so its old line is blank but still in range. Ask for `regen`. Check that the existing links follow the code and the proposed method stays unlinked.
4. Remove the method implementation while leaving its service in place. Ask for `regen` again. The service should still link to its implementation. Both methods should be unlinked and lint should accept the result.
