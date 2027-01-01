import { homedir } from "node:os";
import { join } from "node:path";
import {
	type BashToolOptions,
	createBashToolDefinition,
	type ExtensionAPI,
} from "@earendil-works/pi-coding-agent";
import type { ServerExtension } from "@thinkrail/extension-sdk/server";
import { Type } from "typebox";

const DEFAULT_TIMEOUT_SECONDS = 120;

const parameters = Type.Object({
	command: Type.String({ description: "Shell command to execute" }),
	timeout: Type.Optional(
		Type.Number({
			description:
				"Timeout in seconds. Defaults to 120 when omitted; raise it for a command you expect to run longer (for example 600 for about ten minutes).",
		}),
	),
});

function expandTilde(path: string): string {
	if (path === "~") return homedir();
	if (path.startsWith("~/")) return join(homedir(), path.slice(2));
	return path;
}

/**
 * The shell options pi's own session passes to the built-in bash tool. Re-registering "bash"
 * replaces that definition, so the user's shellPath and shellCommandPrefix are passed again.
 */
function shellOptions(pi: ExtensionAPI): BashToolOptions {
	const { shellPath, shellCommandPrefix } = pi.getSettings();
	return {
		shellPath: shellPath ? expandTilde(shellPath) : undefined,
		commandPrefix: shellCommandPrefix,
	};
}

/**
 * Re-registers pi's built-in bash tool, keeping its schema and renderers, and fills in the
 * 120 s default timeout whenever the model omits `timeout`. An explicit timeout always wins.
 */
function bashTimeout(pi: ExtensionAPI): void {
	const builtin = createBashToolDefinition(process.cwd());
	pi.registerTool({
		...builtin,
		name: "bash",
		description: `${builtin.description} (default timeout: ${DEFAULT_TIMEOUT_SECONDS}s when omitted)`,
		parameters,
		promptGuidelines: [
			...(builtin.promptGuidelines ?? []),
			`Every bash call has a ${DEFAULT_TIMEOUT_SECONDS} second default timeout. When you expect a command to take longer (builds, test suites, large downloads), pass the timeout parameter in seconds (for example 600 for about ten minutes) so it is not stopped at ${DEFAULT_TIMEOUT_SECONDS} s. Use a timeout no larger than the command needs: a timed-out command is stopped and returns what it printed before stopping.`,
		],
		async execute(toolCallId, params, signal, onUpdate, ctx) {
			const bash = createBashToolDefinition(ctx.cwd, shellOptions(pi));
			return bash.execute(
				toolCallId,
				{ ...params, timeout: params.timeout ?? DEFAULT_TIMEOUT_SECONDS },
				signal,
				onUpdate,
				ctx,
			);
		},
	});
}

export default {
	name: "thinkrail-ext-bash-timeout",
	title: "Bash timeout",
	description:
		"Stops a bash command after 120 seconds unless the call names its own timeout, in chats and in subagents.",
	extensions: [bashTimeout],
	childExtensions: [bashTimeout],
} satisfies ServerExtension;
