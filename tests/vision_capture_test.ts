import { assertEquals } from "@std/assert";
import { dirname, fromFileUrl, join } from "@std/path";
import {
  autoSnapshotMessage,
  DEFAULT_SETTINGS,
  normalizeSettings,
  shouldCaptureForManualSend,
} from "../web/vision-capture.js";

const pluginRoot = dirname(dirname(fromFileUrl(import.meta.url)));

Deno.test("my manifest exposes the Psycheros browser capture surface", async () => {
  const manifest = JSON.parse(
    await Deno.readTextFile(join(pluginRoot, "plugin.json")),
  );
  assertEquals(manifest.id, "saikiros-vision-capture");
  assertEquals(manifest.entrypoints.psycheros, "./psycheros.js");
  assertEquals(manifest.browser.scripts, ["./web/vision-capture.js"]);
  assertEquals(manifest.browser.styles, ["./web/vision-capture.css"]);
});

Deno.test("my settings normalize privacy-sensitive capture defaults", () => {
  assertEquals(normalizeSettings({}), DEFAULT_SETTINGS);
  assertEquals(
    normalizeSettings({
      cameraEnabled: true,
      screenEnabled: true,
      attachOnSend: false,
      autoSnapshot: true,
      autoSnapshotMinutes: 99,
      jpegQuality: 2,
    }),
    {
      cameraEnabled: true,
      screenEnabled: true,
      attachOnSend: false,
      autoSnapshot: true,
      autoSnapshotMinutes: 60,
      jpegQuality: 0.95,
    },
  );
});

Deno.test("my manual-send capture sends when a source is active", () => {
  assertEquals(shouldCaptureForManualSend(DEFAULT_SETTINGS, 0), false);
  assertEquals(shouldCaptureForManualSend(DEFAULT_SETTINGS, 1), true);
  assertEquals(
    shouldCaptureForManualSend(
      { ...DEFAULT_SETTINGS, attachOnSend: false },
      1,
    ),
    false,
  );
});

Deno.test("my auto snapshot message describes one or many still sources", () => {
  assertEquals(
    autoSnapshotMessage(1),
    "Auto snapshot from my active vision capture source.",
  );
  assertEquals(
    autoSnapshotMessage(2),
    "Auto snapshot from my active webcam and screen-share still captures.",
  );
});
