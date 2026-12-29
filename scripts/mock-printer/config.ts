/** Tunables and env flags for the mock Duet printer. See ../mock-printer.ts. */

export const PORT = Number(process.env.MOCK_PORT ?? "8080");
export const BOARD_TYPE = "duet3mb6xd";
export const FIRMWARE_VERSION = "3.5.4";
export const SESSION_TIMEOUT_MS = 8000;
export const REBOOT_DURATION_MS = 5000;

export const PASSWORD = process.env.MOCK_PASSWORD ?? "";
export const MAX_SESSIONS = Number(process.env.MOCK_MAX_SESSIONS ?? "8");
export const REQUIRE_SESSION_KEY = process.env.MOCK_REQUIRE_SESSION_KEY ===
	"1";
export const DEBUG = process.env.MOCK_DEBUG === "1";
export const SEED = process.env.MOCK_SEED === "1";
