import { describe, expect, it, vi } from "vitest";
import { runCli } from "../src/cli.js";

describe("cli", () => {
  it("prints help and version", async () => {
    const out = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    await expect(runCli(["--help"])).resolves.toBe(0);
    await expect(runCli(["--version"])).resolves.toBe(0);
    expect(out.mock.calls.map((c) => String(c[0])).join("")).toMatch(/indexnow - submit/);
    expect(out.mock.calls.map((c) => String(c[0])).join("")).toMatch(
      /\nunknown\n|\n\d+\.\d+\.\d+\n/,
    );
    out.mockRestore();
  });
  it("dry-runs a submit without a key", async () => {
    const out = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    await expect(runCli(["submit", "--dry-run", "https://example.com/a"])).resolves.toBe(0);
    expect(out.mock.calls.map((c) => String(c[0])).join("")).toContain("Dry run: would submit 1");
    out.mockRestore();
  });
  it("rejects mixed hosts before needing a key", async () => {
    const err = vi.spyOn(process.stderr, "write").mockImplementation(() => true);
    await expect(
      runCli(["submit", "https://example.com/a", "https://other.example.com/"]),
    ).resolves.toBe(1);
    expect(err.mock.calls.map((c) => String(c[0])).join("")).toContain("one host");
    err.mockRestore();
  });
});
