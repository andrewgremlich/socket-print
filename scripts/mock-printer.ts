/**
 * Mock Duet 3 MB6XD (RepRapFirmware standalone) HTTP interface.
 *
 * Implements the endpoints documented at
 * https://github.com/Duet3D/RepRapFirmware/wiki/HTTP-requests
 * against an in-memory virtual SD card, so the board-file install flow in
 * Provel Print can be exercised without hardware.
 *
 * Run: npm run mock-printer   (Node >= 24, runs the .ts files directly)
 *
 * Env flags:
 *   MOCK_PORT        listen port (default: 8080)
 *   MOCK_PASSWORD    required rr_connect password (default: empty)
 *   MOCK_MAX_SESSIONS  session cap before err:2 (default: 8)
 *   MOCK_REQUIRE_SESSION_KEY  "1" to reject requests missing X-Session-Key
 *                             once a keyed session exists (RRF >= 3.5-b4)
 *   MOCK_DEBUG       "1" to dump the whole virtual SD tree after every write
 *   MOCK_SEED        "1" to preseed 0:/sys and 0:/sys/provel at version 0.9.0
 *
 * Layout:
 *   mock-printer/config.ts    env flags and tunables
 *   mock-printer/vfs.ts       virtual SD card
 *   mock-printer/sessions.ts  session cap, timeout, X-Session-Key
 *   mock-printer/machine.ts   reboots, reply queue, object model, G-code
 *   mock-printer/http.ts      response builders, pagination
 *   mock-printer/routes/      one module per endpoint group
 */

import { createServer, type IncomingMessage } from "node:http";
import { Readable } from "node:stream";

import {
	MAX_SESSIONS,
	PASSWORD,
	PORT,
	REQUIRE_SESSION_KEY,
	SEED,
} from "./mock-printer/config.ts";
import { corsHeaders } from "./mock-printer/http.ts";
import { handle } from "./mock-printer/routes/index.ts";
import { seedFilesystem } from "./mock-printer/vfs.ts";

if (SEED) seedFilesystem();

async function serve(req: Request): Promise<Response> {
	const url = new URL(req.url);

	if (req.method === "OPTIONS") {
		return new Response(null, { status: 204, headers: corsHeaders });
	}

	const startedAt = performance.now();
	const response = await handle(req, url);
	const elapsed = (performance.now() - startedAt).toFixed(1);

	console.log(
		`[HTTP] ${req.method} ${url.pathname}${url.search} -> ${response.status} (${elapsed}ms)`,
	);

	return response;
}

/** Converts a Node request into a Fetch API Request for the route handlers. */
function toRequest(incoming: IncomingMessage): Request {
	const headers = new Headers();
	for (const [name, value] of Object.entries(incoming.headers)) {
		if (value === undefined) continue;
		headers.set(name, Array.isArray(value) ? value.join(", ") : value);
	}

	const hasBody = incoming.method !== "GET" && incoming.method !== "HEAD";

	return new Request(`http://localhost:${PORT}${incoming.url ?? "/"}`, {
		method: incoming.method,
		headers,
		body: hasBody
			? (Readable.toWeb(incoming) as ReadableStream<Uint8Array>)
			: undefined,
		// Required by Node's fetch when the body is a stream.
		duplex: "half",
	} as RequestInit);
}

createServer(async (incoming, outgoing) => {
	try {
		const response = await serve(toRequest(incoming));
		outgoing.writeHead(response.status, Object.fromEntries(response.headers));
		outgoing.end(Buffer.from(await response.arrayBuffer()));
	} catch (error) {
		console.error("[HTTP] Unhandled error", error);
		outgoing.writeHead(500, { "Content-Type": "text/plain" });
		outgoing.end("Internal Server Error");
	}
}).listen(PORT);

console.log(`Mock Duet printer running on http://localhost:${PORT}`);
console.log(
	`  password=${PASSWORD === "" ? "(empty)" : PASSWORD}  maxSessions=${MAX_SESSIONS}  requireSessionKey=${REQUIRE_SESSION_KEY}  seed=${SEED}`,
);
