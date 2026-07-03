# Saikiros Vision Capture

Saikiros Vision Capture adds still-image webcam and screen-share capture to
Psycheros chat. It does not stream video. Browser capture tracks stay active
only while enabled, and the plugin captures JPEG stills when they are needed for
the current chat turn.

This plugin is meant for companion conversations where visual context matters:
showing a room, a project on screen, a broken UI, a drawing, or the current
state of a shared activity without running a continuous video stream.

## Compatibility Note

This plugin bypasses Psycheros' native image attachment and captioning flow for
webcam and screen capture. It does not use Settings -> Vision captioning, does
not create `.psycheros/chat-attachments/` images for captures, and does not ask
a separate captioning provider to describe the frames.

Instead, it adds browser-generated image data URLs directly to the current
`/api/chat` request as transient `visionImages`. The configured chat model must
be vision-capable and must accept OpenAI-compatible image parts. If the active
chat model is text-only, the plugin can still capture frames, but the model will
not be able to use them meaningfully.

This also means normal Psycheros image attachments remain available for
intentional uploads and continue to use Psycheros' native attachment behavior.

## What It Adds

- Compact webcam and screen-capture status badges above the chat input.
- A settings modal for capture sources and automation preferences.
- Webcam permission flow through `navigator.mediaDevices.getUserMedia`.
- Screen/window/tab permission flow through
  `navigator.mediaDevices.getDisplayMedia`.
- One transient still image per active source sent before each manual message
  when `Send with messages` is enabled.
- An on-demand `Snapshot` action.
- Optional idle auto snapshots.
- Native Psycheros image attachments remain separate for intentional uploads.

## How Capture Works

The plugin keeps active browser media tracks only long enough to grab still
frames. It does not record, stream, or persist video.

Before a manual message sends:

1. The plugin checks whether `Send with messages` is enabled.
2. It captures one still frame from each active source.
3. It converts each still to a JPEG data URL.
4. It adds those images to the current `/api/chat` request as transient
   `visionImages`.
5. Psycheros sends the text and images to the configured chat model.
6. Psycheros persists only the text message in chat history.

For auto snapshots, the plugin sends a short generated chat message:

```text
Auto snapshot from my active vision capture source.
```

or, when both sources are active:

```text
Auto snapshot from my active webcam and screen-share still captures.
```

The snapshot goes through the normal chat streaming path with transient image
parts.

## Relationship to Psycheros Native Vision

This plugin bypasses Psycheros' native attachment-captioning path for webcam and
screen capture. The captured stills are sent directly to the configured chat
model as OpenAI-compatible image parts, so the model must support vision inputs.
Psycheros' regular image attachment button still uses the native attachment
system.

## Controls

The chat surface shows compact source badges: grey when a source is off, green
when capture is active, and red if opening that source failed. Hovering or
focusing an active badge shows a temporary preview tooltip.

- `Snapshot`: sends one snapshot immediately.
- The gear button opens capture settings.
- `My webcam`: starts or stops webcam still capture.
- `My screen capture`: starts or stops screen/window/tab still capture.
- `Send with messages`: sends captured stills directly with manual prompts.
- `Idle snapshots`: sends automatic idle snapshots.
- `Idle minutes`: number of idle minutes before an automatic snapshot.
- `JPEG quality`: compression quality for generated still images.

Capture settings are stored in browser local storage. Browser permission prompts
still require an explicit click; the plugin does not silently restart camera or
screen capture after reload.

## Cleanup

The plugin stops webcam and screen tracks when:

- the corresponding toggle is turned off
- the selected screen-share track ends
- the chat input unmounts, such as when the browser navigates away from a chat
  view

## Install Shape

The manifest lives at `plugin.json`. The Psycheros entrypoint is
`./psycheros.js`, and the browser assets live under `./web/`.

For zip install, package the repository root so `plugin.json` is at the root of
the zip, or inside one top-level folder.

## Suggested Test Script

1. Install the plugin zip through Settings -> Plugins.
2. Restart Psycheros.
3. Open any chat.
4. Confirm only the small gear button appears above the chat input while capture
   is off.
5. Open the gear button, click `My webcam`, grant camera permission, and confirm
   the webcam badge turns green.
6. Type a message:

```text
What can you learn from the image I just shared?
```

7. Send the message and confirm the model can describe the transient webcam
   image even though no visible attachment is added to the chat.
8. Open settings, click `My screen capture`, choose a window or tab, and confirm
   the screen badge turns green.
9. Send another message and confirm the model can reason over both transient
   still images.
10. Turn on `Idle snapshots`, set `Idle minutes` to `1`, wait, and confirm an
    automatic snapshot turn is sent.
11. Navigate to Settings. The browser capture tracks should stop.

This test assumes the configured chat model accepts image parts. Native Settings
-> Vision captioning is not required for this plugin path.

## Local Checks

```powershell
deno task check
deno task test
deno fmt --check
```
