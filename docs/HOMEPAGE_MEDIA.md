# Homepage background media

The hero uses an original 12-second, seamless H.264 MP4 at 1280x720/24 fps, with no audio track. The checked-in file is 160,668 bytes; the matching WebP poster is 10,670 bytes. Portal-preview and closing-section backgrounds use only the still. The earlier oversized CSS ribbon, noise, mask and blur layers are removed.

The still renders before hydration. The video source is attached only when the hero is visible and neither reduced motion nor the browser's data-saving preference is enabled. Playback pauses offscreen, in a hidden tab, or using the visible pause button. Reduced motion/data-saving and playback failures retain the still. Browsers without the Network Information API continue to honor reduced motion and manual pause. Other decorative CSS animations pause when their sections leave the viewport, with an 80px observer margin. Header backdrop blur is reduced from 24px to 8px.

To regenerate the original media, install NumPy, Pillow and imageio-ffmpeg in your Python tools environment (or set `FFMPEG_BINARY` to an existing FFmpeg executable), then run:

```bash
python scripts/generate-ribbon-video.py
```

These tools are only for generating static assets; the app has no new runtime dependency. The generator uses a periodic sine trajectory so playback returns smoothly to its first frame. FFmpeg writes a browser-compatible MP4 with its metadata at the front for progressive playback.

Validation: TypeScript and the optimized Linux production build passed. Headless Chrome verified actual playback, a single silent inline looping video, pause/resume, offscreen suspension, reduced-motion startup with zero video requests, and a mobile viewport without horizontal overflow. Desktop and mobile screenshots were inspected. The same checks passed against the cache-free prebuilt deployment image. These checks verify behavior, not a universal frame-rate improvement on every device.

The homepage update was deployed to the AWS test environment on 2026-12-23. The live browser checks passed, along with the existing public registration/login/portal/session-guard/HTTPS checks. Only the web container was recreated; the database and worker were left running. The preceding image is retained on that server as `qudio-test:before-video-r1` for rollback.
