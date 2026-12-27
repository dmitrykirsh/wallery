import { beforeEach, describe, expect, it, vi } from "vitest";
import { invoke } from "@tauri-apps/api/core";
import { previewWallpaper } from "./tauri";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));

const url = "https://w.wallhaven.cc/full/te/wallhaven-test.jpg";
const open = (refresh = false) => previewWallpaper("test", url, "image/jpeg", refresh);
const binary = Uint8Array.of(255, 216, 0, 128, 255, 217);

describe("native preview", () => {
  beforeEach(() => { vi.mocked(invoke).mockReset(); });

  it("requests the original immediately, once for concurrent viewers, without re-encoding", async () => {
    vi.mocked(invoke).mockResolvedValue(binary.buffer);
    const first = open();
    expect(invoke).toHaveBeenCalledWith("preview_wallpaper", { id: "test", url, refresh: false });
    expect(open()).toBe(first);
    const image = await first;
    expect(image.type).toBe("image/jpeg");
    expect(new Uint8Array(await image.arrayBuffer())).toEqual(binary);
    expect(invoke).toHaveBeenCalledTimes(1);
  });

  it("can retry after an error and accept byte arrays on mobile", async () => {
    vi.mocked(invoke).mockRejectedValueOnce(new Error("offline")).mockResolvedValue([...binary]);
    await expect(open()).rejects.toThrow("offline");
    const retry = await open();
    expect(new Uint8Array(await retry.arrayBuffer())).toEqual(binary);
    expect(invoke).toHaveBeenCalledTimes(2);
  });

  it("a manual reload bypasses a pending cache read", async () => {
    vi.mocked(invoke).mockResolvedValue(binary.buffer);
    const first = open();
    const refreshed = open(true);
    expect(refreshed).not.toBe(first);
    expect(invoke).toHaveBeenLastCalledWith("preview_wallpaper", { id: "test", url, refresh: true });
    await Promise.all([first, refreshed]);
  });
});
