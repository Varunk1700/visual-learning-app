# Rendering technology and performance for realistic educational animation (Windows laptop, Intel Iris Xe, headless Edge + Playwright, WebCodecs H.264)

Scope note: the target is 1920x1080 at 30 fps, rendered offline with a budget of about 10-30 ms per frame. At 30 ms per frame, a 3-minute video (5,400 frames) takes about 162 s of render time. That arithmetic is mine, not from a source. No source found in this session measured any technique on the exact target: Iris Xe, headless Edge, 1080p. Every number below names the hardware it was measured on.

## 1. Procedural realism in Canvas 2D / SVG and what it costs

### Takeaway
The cost guidance is clear: avoid per-frame `shadowBlur` and per-frame text and scaling; pre-render repeated or static elements to offscreen canvases (sprites); use layers; set `alpha:false`. That makes "bake once, composite per frame" the main way to fit a 10-30 ms budget. I found no sourced, benchmarked recipes for specific material looks (metal, glass, skin, liquid) in Canvas 2D or SVG.

### Cited Findings
- MDN's official Canvas optimisation list: pre-render similar primitives or repeating objects to an offscreen canvas and `drawImage` it each frame; avoid floating-point coordinates, since sub-pixel rendering adds anti-aliasing work; don't scale images inside `drawImage()` (cache the sizes you need); use multiple layered canvases for content that changes at different rates; use CSS for large static backgrounds; disable transparency with `getContext("2d", { alpha: false })`; batch calls (one polyline rather than many lines); avoid unnecessary state changes; render only the differences; "avoid the shadowBlur property whenever possible"; "avoid text rendering whenever possible" — [MDN: Optimizing canvas](https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API/Tutorial/Optimizing_canvas)
- The MDN `shadowBlur` reference page also exists. The performance advice above comes from the optimisation tutorial — [MDN: shadowBlur](https://developer.mozilla.org/en-US/docs/Web/API/CanvasRenderingContext2D/shadowBlur)
- Browser bug trackers record canvas shadow slowness. Mozilla has a bug titled "DrawSurfaceWithShadow in canvas is very slow". WebKit has reports that heavy shadowBlur use is slow, and that blur becomes pathologically slow when the canvas scale is tiny, because the effective blur radius grows — [Mozilla bug 1789268](https://bugzilla.mozilla.org/show_bug.cgi?id=1789268); [WebKit bug 43815](https://bugs.webkit.org/show_bug.cgi?id=43815)
- Konva, a canvas library, publishes a stroke-performance optimisation page, which shows strokes are a known cost in canvas frameworks — [Konva: Optimize Strokes](https://konvajs.org/zh-Hans/docs/performance/Optimize_Strokes.html)
- MDN's optimisation article does not list `OffscreenCanvas` as a separate tip. Its offscreen example uses a plain `document.createElement("canvas")` — [MDN: Optimizing canvas](https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API/Tutorial/Optimizing_canvas)

### Inferences
- For "realistic" 2D objects (a metal sphere, a glass flask), the cheap route is to build the expensive look once from gradients, noise textures, blurred shadows and highlights, save it as a sprite, then animate it with transforms and cheap per-frame overlays such as a moving specular highlight or a liquid level drawn with a clipping path. Per-frame `shadowBlur` or `ctx.filter` blur at 1080p is the main thing that could break a 10-30 ms budget on an iGPU. This follows from the MDN guidance, but it is not benchmarked.
- Canvas 2D in Chromium is normally GPU-accelerated. In headless mode without the GPU flags (see section 2), it falls back to software raster, so the same canvas code may cost far more per frame. I found no measurement.

### Gaps
- I found no published per-call timings (ms) for `shadowBlur`, `ctx.filter`, conic gradients, Path2D caching or SVG filters (feTurbulence or feGaussianBlur) at 1080p on any Intel iGPU. The user will need to profile on the target laptop.
- I found no sourced technique guides with performance figures for procedural metal, glass, plastic, skin or tissue, or liquids in Canvas 2D or SVG. Those searches did not return authoritative material within the budget for this session.

## 2. WebGL/WebGPU 3D in headless Chromium/Edge on an Intel iGPU

### Takeaway
Headless Chromium uses software rendering by default. You have to opt into the hardware GPU (`--enable-gpu`, and `--headless=new` on newer builds). Chromium has deprecated the automatic SwiftShader fallback: WebGL context creation now fails unless `--enable-unsafe-swiftshader` is passed. There are no public three.js or Babylon.js frame-time numbers for Iris Xe. The only proxy is a synthetic score: about 1,517 in 3DMark Time Spy graphics, roughly GeForce MX330 class. Frame capture into WebCodecs has a known correctness pitfall, partially rendered frames, so rendering must be strictly sequential.

### Cited Findings
- Chromium's docs say that passing `--enable-gpu` "disables forced software rendering" in headless Chrome and defers to default GL driver autodetection. The page covers only Linux and says nothing about Windows — [Chromium: Using GPU hardware in headless Chrome](https://chromium.googlesource.com/chromium/src.git/+/lkgr/docs/gpu/using-gpu-hardware-in-headless-chrome.md)
- Google's Chrome developer blog gives this flag set for GPU and WebGPU in headless Chrome on Linux: `--no-sandbox --headless=new --use-angle=vulkan --enable-features=Vulkan --disable-vulkan-surface --enable-unsafe-webgpu`. It says GPU drivers were also needed, and `chrome://gpu` then reported WebGPU as "Hardware accelerated but at reduced performance". Measured on Colab with an NVIDIA T4/V100, with no numeric speedups given — [Chrome for Developers: Supercharge Web AI model testing](https://developer.chrome.com/blog/supercharge-web-ai-testing)
- SwiftShader, the CPU renderer, is now opt-in. The WebGL fallback is "SwANGLE", enabled with `--use-gl=angle --use-angle=swiftshader-webgl --enable-unsafe-swiftshader` — [Chromium docs: SwiftShader](https://chromium.googlesource.com/chromium/src/+/798e59c5275d4131797e8ea2e96e6c6000256b58/docs/gpu/swiftshader.md)
- Blink's "Intent to Remove: SwiftShader Fallback": the automatic WebGL fallback to SwiftShader is deprecated. WebGL context creation fails instead, unless `--enable-unsafe-swiftshader` is passed — [Blink-dev: Intent to Remove SwiftShader Fallback](https://groups.google.com/a/chromium.org/g/Blink-dev/c/yhFguWS_3pM)
- A Chromium-dev thread reports WebGL problems in headless mode on ARM Macs from version 111, with advice to use `--enable-gpu` from m112 (older versions used `--use-angle`) — [chromium-dev: WebGL issues in headless mode on ARM Mac since 111](https://groups.google.com/a/chromium.org/g/chromium-dev/c/8eR2GctzGuw)
- A Playwright WebGL testing article says Chromium uses the ANGLE layer for WebGL by default. On their Windows machine ANGLE ran on D3D11, and they set `--use-angle=gl` in the Playwright launch args — [createIT: Headless chrome – testing webgl using playwright](https://www.createit.com/?p=3319)
- A 2026 Microlink post, measured on GPU-less Linux production nodes, found a heavy 3D chart screenshot took about 24 s with SwiftShader (24-31 s in a deterministic benchmark), against about 6 s with Mesa llvmpipe (`--use-angle=gl`), about 4x faster. It warns that `--disable-gpu`, "the most-copied flag in every headless tutorial", forces SwiftShader back on, and that `--in-process-gpu` breaks the GL surface — [Microlink: WebGL without a GPU](https://microlink.io/blog/webgl-without-a-gpu)
- Iris Xe proxy performance: UL lists a median 3DMark Time Spy graphics score of about 1,517 for "Intel Iris Xe Graphics", from user-submitted results at 15 W TDP — [UL Benchmarks: Intel Iris Xe Graphics](https://benchmarks.ul.com/hardware/gpu/Intel%20Iris%20Xe%20Graphics+review). Notebookcheck expects the Iris Xe G7 80EU to be around a GeForce MX330 in 3DMark, slightly worse in games because it has no dedicated VRAM, and notes that performance depends on the laptop's TDP and cooling — [Notebookcheck: Iris Xe G7 80EUs comparison](https://www.notebookcheck.net/Iris-Xe-G7-80EUs-vs-UHD-Graphics-Xe-750-32EUs-vs-UHD-Graphics-32EUs_10395_10943_12292.247598.0.html)
- WebCodecs capture pitfalls. A three.js forum thread (WebGL with `preserveDrawingBuffer:true`, then `drawImage` to a 2D canvas, then `new VideoFrame`, then encode) reports random single-frame pixel artifacts with EffectComposer plus MeshPhysicalMaterial transmission. `preserveDrawingBuffer` reduced the artifacts but did not fix them. The poster suspects frames are captured before multi-pass rendering finishes. The thread had no confirmed fix — [three.js forum: Random single-frame pixel artifacts in WebCodecs export](https://discourse.threejs.org/t/random-single-frame-pixel-artifacts-in-webcodecs-export-from-effectcomposer-meshphysicalmaterial-transmission/91369)
- WebCodecs `configure()` and `encode()` return immediately. If frames are produced faster than the encoder consumes them, the queue grows until memory runs out, so the producer should watch `encodeQueueSize` (backpressure) and `close()` each VideoFrame — [MDN: Using the WebCodecs API](https://developer.mozilla.org/en-US/docs/Web/API/WebCodecs_API/Using_the_WebCodecs_API); [Chrome: Video processing with WebCodecs](https://developer.chrome.com/docs/web-platform/best-practices/webcodecs)

### Inferences
- On Windows, ANGLE's default backend is D3D11 (per createIT), so `--use-angle=d3d11` is probably the default anyway. The decisive flags are probably `--headless=new` (or Edge's current headless default) plus `--enable-gpu`, and *not* `--disable-gpu`. The way to verify is to open `chrome://gpu` in the headless instance, or read `WEBGL_debug_renderer_info` UNMASKED_RENDERER, and check for "Intel(R) Iris(R) Xe" rather than "SwiftShader". This is an inference; no source tested Windows headless Edge.
- MX330-class hardware with shared memory suggests 1080p PBR scenes with one shadow-casting light, a modest environment map and few post-processing passes could plausibly fit 10-30 ms. Transmission (glass), SSAO and bloom passes are the likely budget breakers. This is not measured.
- Because frames are offline, a missed real-time frame doesn't matter: each frame can take as long as needed and the video stays correct. Total wall time is what matters. Sequential render, then `await` GPU completion (for example a `gl.finish()` or readback), then `new VideoFrame(canvas)`, then encode with backpressure, is the safe pattern given the forum report.

### Gaps
- I found no published three.js or Babylon.js frame times on Iris Xe (headed or headless), and no Iris Xe-specific WebGPU-in-headless reports.
- No source confirmed that `--use-angle=d3d11` behaves differently from the default in headless Edge on Windows.
- I found no measured cost for 1080p `readPixels`, or for `VideoFrame` creation from a WebGL canvas, on an iGPU.
- I did not verify three.js and Babylon.js feature docs (glTF, clipping planes, skeletal and morph animation, environment maps) in this session. These are standard documented features of both engines, but I have no citations for them here.

## 3. Deterministic offline rendering frameworks: licences and speed

### Takeaway
Remotion is free only for individuals and companies with 3 or fewer employees, and its licence is due to change in v5. Motion Canvas and Revideo are MIT (Revideo adds a headless render API). Theatre.js core is Apache-2.0 and its studio editor is AGPL. Manim CE's default renderer is CPU-based Cairo, with OpenGL as a faster but less stable option. Blender renders headless via `blender -b file.blend -a`. I found no published render-speed figures for any of these on Iris Xe.

### Cited Findings
- **Remotion:** the Free License covers "an individual" or "a for-profit organization with up to 3 employees"; an incorporated company qualifies if total headcount is 3 or fewer. The Free License has no feature limits and allows commercial use. Larger companies need a Company License, priced from $25 per seat per month ("Remotion for Creators"); Enterprise starts at $500 per month. The licence text says that "in Remotion 5.0, the license will slightly change" — [Remotion LICENSE.md](https://github.com/remotion-dev/remotion/blob/main/LICENSE.md); [Remotion License FAQ](https://www.remotion.dev/docs/license/faq); [Remotion pricing](https://www.remotion.dev/docs/license/pricing)
- **Theatre.js:** `@theatre/core` is Apache-2.0, like most packages in the repo, and `@theatre/studio` is AGPL-3.0. The studio is meant only for design and development time, so a shipped bundle contains only the Apache-licensed core. One fork's README claims the core is AGPL, which contradicts upstream — [theatre-js/theatre on GitHub](https://github.com/theatre-js/theatre); [@theatre/studio on npm](https://npmjs.com/package/@theatre/studio)
- **Revideo:** MIT licensed. A fork of Motion Canvas with a headless render API that "runs anywhere Node and a headless browser run", and parallelised rendering across workers — [redotvideo/revideo on GitHub](https://github.com/redotvideo/revideo); [Revideo README](https://raw.githubusercontent.com/midrender/revideo/main/README.md)
- **Motion Canvas:** MIT. Per Remotion's comparison, it renders canvas-based content only, and the Revideo README says Motion Canvas rendering requires pressing a button in its UI, with no first-class headless API — [Remotion: Compare Motion Canvas](https://www.remotion.dev/docs/compare/motion-canvas); [Revideo README](https://cdn.jsdelivr.net/gh/midrender/revideo@main/README.md)
- **Manim CE:** Cairo is the default renderer, "CPU-based, works on virtually all systems". OpenGL is "GPU-based, can be faster but requires compatible graphics drivers". A tutorial says switching with `--renderer=opengl` "greatly improves the rendering times", but gives no figures. An experimental rewrite removes Cairo entirely — [CodeVideoRenderer FAQ](https://codevideorenderer.readthedocs.io/en/latest/faq.html); [slama.dev: Manim OpenGL and interactivity](https://slama.dev/manim/opengl-and-interactivity); [Manim experimental migration guide](https://jasongrace2282.github.io/manim-experimental-migration)
- **Blender headless CLI:** `-b` runs without UI; `-a` renders the frame range; `-f` renders single frames or ranges (`..`); `-o` sets the output path and `-F` the format. Arguments run in order, so `-o` must come after the .blend is loaded. Example: `blender -b animation.blend -o //render_ -F PNG -x 1 -a` — [Blender Manual: Command Line Arguments](https://docs.blender.org/manual/en/2.90/advanced/command_line/arguments.html)
- **Blender EEVEE on iGPUs:** a Blender developer performance analysis for EEVEE-Next, measured on an AMD iGPU (not Intel), reports per-sample costs of "HorizonScan takes 27ms*2, Trace.Reflection 11ms, Horizon scan.denoise 10ms". So one EEVEE-Next sample alone exceeds a 30 ms budget on that iGPU — [Blender issue #117246: EEVEE-Next Performance Analysis](https://projects.blender.org/blender/blender/issues/117246)
- Techgage's Blender 3.4 deep-dive hoped Intel "improves performance before long – especially with regards to Eevee and the viewport", which points to weak Intel EEVEE performance at the time (Arc GPUs) — [Techgage: Blender 3.4 Performance Deep-dive](https://techgage.com/article/blender-3-4-performance-deep-dive-cycles-eevee-viewport/2)

### Inferences
- Since the app already drives headless Edge, the most direct deterministic approach is to keep its own frame clock. Set the scene state for frame n (t = n/30), call `renderer.render()` explicitly, never rely on `requestAnimationFrame` or `Clock`, then capture. Theatre.js core (Apache-2.0) can serve as a keyframe and sequence engine driven by setting `sequence.position = t`. This is my synthesis; no source benchmarks it.
- Remotion is likely free for this user as an individual. But it would add a React and Remotion renderer stack on top of what exists, and the v5 licence change is unknown. Revideo or Motion Canvas (MIT) carry no licence risk.
- Based on the AMD iGPU EEVEE-Next figures, Blender EEVEE at 1080p with multiple samples on Iris Xe is likely to take hundreds of ms to seconds per frame. That is well over budget for a 5-minute total pipeline, and Blender is also a large install. This is an inference, not a measurement.

### Gaps
- I found no published frames-per-second or seconds-per-frame figures for Remotion, Revideo, Motion Canvas or Manim on any laptop iGPU.
- I found no EEVEE or Cycles render times on Iris Xe specifically. (An OpenBenchmarking result exists for an i7-1165G7 but was not opened: [openbenchmarking.org/result/2212086-NE-BLENDERTI25](https://openbenchmarking.org/result/2212086-NE-BLENDERTI25).)
- I could not fetch Blender's licence page (HTTP 403), so the licence (GPL) and output-ownership terms are not cited here.
- I did not check Manim CE's MIT licence or Blender's download size in this session.

## 4. Physically accurate simulation helpers in JS (licences, headless suitability)

### Takeaway
Rapier (Apache-2.0) ships a dedicated deterministic build, which suits frame-exact offline video. 3Dmol.js (BSD-3-Clause), Mol* (MIT) and NGL (MIT) are all permissive WebGL molecular viewers. I could not verify cannon-es or astronomy-engine licences in this session.

### Cited Findings
- Rapier is "free and open-source, released under the Apache 2.0 license", and `@dimforge/rapier3d` on npm is Apache-2.0 — [Rapier docs](https://rapier.rs/docs/); [@dimforge/rapier3d on npm](https://www.npmjs.com/package/@dimforge/rapier3d)
- rapier.js comes in standard, SIMD, **deterministic**, and compatibility NPM builds, for example `@dimforge/rapier3d-deterministic` — [rapier3d-deterministic README](https://cdn.jsdelivr.net/npm/@dimforge/rapier3d-deterministic@0.19.3/README.md)
- 3Dmol.js is a WebGL molecular viewer that needs no plugins, under a BSD licence (npm: BSD-3-Clause), with attribution and citation requested — [3dmol on npm](https://npmjs.com/package/3dmol); [3Dmol.js paper (PMC)](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC4393526/)
- Mol* is MIT licensed — [Wikipedia: Mol*](https://en.wikipedia.org/wiki/Mol*); [molstar on npm](https://npmjs.com/package/molstar/v/0.7.0-dev.9)
- NGL Viewer's README carries an MIT licence badge linking to its LICENSE — [NGL README (npm CDN)](https://cdn.jsdelivr.net/npm/ngl@2.4.0/README.md)

### Inferences
- All three molecular viewers are WebGL-based, so in headless mode they inherit the GPU and SwiftShader caveats from section 2. All three can render on demand, which suits deterministic capture. This is not verified by a headless-specific source.
- For physics in video, the safest pattern is to simulate with a fixed timestep (1/30 s or substeps) and render each step. The deterministic Rapier build makes reruns reproducible.

### Gaps
- I did not verify cannon-es (believed MIT) or astronomy-engine (believed MIT) licences, or their accuracy claims, in this session.
- I found no headless-rendering reports or timings for 3Dmol.js, NGL or Mol*.

## 5. Local AI image/video generation on Intel Iris Xe or CPU

### Takeaway
Single-step distilled image models are the only plausible local option, at 512x512. On a **desktop** Core i7-12700 CPU with OpenVINO, SDXL-Turbo takes 5.6 s per image (2.5 s with the TAESDXL tiny decoder) and SD-Turbo 1.7-5 s. No published seconds-per-image figure exists for an Iris Xe iGPU. The only Iris Xe data points are a 42 s SDXL-Turbo model load and an 8B model that took about 16 minutes per image. Local video models are not feasible within a 5-minute budget on this hardware: even a 32 GB discrete Intel Arc Pro B70 needs 65 s for 25 frames of Wan 2.1 1.3B at 832x480, and Wan's own card cites about 4 minutes on an RTX 4090 for 5 s at 480p.

### Cited Findings
- **FastSD CPU** (OpenVINO), all measured on an Intel Core i7-12700 (desktop CPU), at 512x512 with 1 step unless noted — [rupeshs/fastsdcpu on GitHub](https://github.com/rupeshs/fastsdcpu):
  - SDXS-512-0.9: PyTorch 4.8 s / OpenVINO 3.8 s / OpenVINO + TAESD **0.82 s**
  - SD-Turbo: 7.8 s / 5 s / **1.7 s**
  - SDXL-Turbo: 10 s / 5.6 s / **2.5 s** (OpenVINO + TAESDXL)
  - Hyper-SD SDXL, 1 step at 768x768: 19 s / 13 s / 6.3 s
  - SDXL-Lightning, 2 steps at 768x768: 18 s / 12 s / 10 s
  - FLUX.1-schnell int4, 512x512, 3 steps, OpenVINO: **4 min 30 s**, with about 30 GB RAM for 512x512
  - SDXL int8-compressed models: 10 GB reduced to 4.4 GB download. Typical memory needs: LCM 2 GB, LCM-LoRA 4 GB; TAESD saves about 2 GB
  - Other models listed: FLUX.3 Image Klein int4 at 512x512, about 36 s, 5.6 GB download, 8-9 GB RAM, FLUX Kommunity License; Qwen-Image 2.1 DMD2 int4 at 512x512, about 31 s, 9.0 GB, about 21 GB peak RAM, non-commercial licence; Fibo 2.0 Edit Turbo, CC BY-NC (non-commercial)
  - FastSD CPU says it supports iGPU via OpenVINO (`DEVICE=GPU`) and Core Ultra AI PCs, but publishes no per-model iGPU timings
- **Iris Xe data points:**
  - On a Core i7-1255U with Iris Xe, 16 GB RAM and driver 32.0.101.7088, SDXL-Turbo "took approximately 42 seconds to load" in Intel's OpenVINO GIMP plugin. No per-image time was given — [openvino-ai-plugins-gimp issue #247](https://github.com/intel/openvino-ai-plugins-gimp/issues/247)
  - On a Core i7-1355U with Iris Xe and 16 GB RAM, ERNIE-Image-Turbo (8B DiT) INT4 took about 16 minutes (121 s per step x 8 steps), described as "Very slow". SDXL, Z-Image Turbo and FLUX Fill INT4 were described only qualitatively as "Smooth". The guide concludes that for Iris Xe-class users, waiting for optimisations or using a cloud API "is the more practical path for now" — [ERNIE-Image OpenVINO Intel deployment guide](https://ernie-image.app/blog/ei-138-openvino-intel-deployment-english-20260716)
  - For context only (an LLM, not an image model): on a Core i5-1335U with Iris Xe, OpenVINO gave about 19.7 tokens per second for Gemma, matching Vulkan, while using most of the laptop's memory — [DEV: Gemma 4 E2B on an Intel Iris Xe laptop](https://dev.to/gde/gemma-4-e2b-on-an-intel-iris-xe-laptop-vulkan-sycl-openvino-or-the-cpu-437f)
- **Discrete Intel GPUs, for scale:** an Arc A770M laptop GPU ran about 6 iterations per second, about 10 s per image (SD with OpenVINO) — [OpenVINO on Medium: How to run Stable Diffusion on Intel GPUs](https://medium.com/openvino-toolkit/how-to-run-stable-diffusion-on-intel-gpus-with-openvino-840714f122b4). An Arc A770 desktop GPU reached up to 29 images per minute at high batch sizes with Automatic1111 and OpenVINO — [Tom's Hardware](https://www.tomshardware.com/news/stable-diffusion-for-intel-optimizations)
- **Intel AI Playground:** requires an Intel Arc discrete GPU with 8 GB or more VRAM, or a Core Ultra PC with built-in Arc graphics. Later versions list Core Ultra Series 3, 200H, 200V and 100H, and an "Essentials" variant needs at least 12 GB system RAM. Iris Xe (11th-13th gen non-Ultra) is not in the stated support lists. That is my inference from the lists; Intel does not explicitly say it is unsupported — [Intel: Introducing AI Playground](https://game.intel.com/stories/introducing-ai-playground/); [AI Playground for Core Ultra 200V](https://game.intel.com/stories/download-ai-playground-for-intel-core-ultra-200v-series-processors/); [AI Playground Essentials for Core Series 3](https://game.intel.com/stories/ai-playground-essentials-for-intel-core-series-3-processors/)
- An OpenVINO-converted SDXL-Turbo is available — [echarlaix/sdxl-turbo-openvino](https://huggingface.co/echarlaix/sdxl-turbo-openvino)
- **Wan 2.1 T2V 1.3B:** "requires only 8.19 GB VRAM" and can "generate a 5-second 480P video on an RTX 4090 in about 4 minutes" without optimisations; Apache-2.0 licence — [Wan-AI/Wan2.1-T2V-1.3B model card](https://huggingface.co/Wan-AI/Wan2.1-T2V-1.3B)
- **Video models on a discrete Intel Arc Pro B70 (32 GB GDDR6):** Wan 2.1 1.3B took 23.7 s for 25 frames at 480x320 (30 steps), 64.6 s for 25 frames at 832x480, and 142.7 s for 49 frames at 832x480. LTX-Video (OpenVINO FP16) took 2.2 s for 25 frames at 512x320 (20 steps), 8.7 s for 49 frames at 704x480, and 29.0 s for 49 frames at 1280x704. Wan 2.2 5B took 70.9 s for 49 frames at 832x480 — [PMZFX Intel Arc Pro B70 video-generation benchmarks](https://raw.githubusercontent.com/PMZFX/intel-arc-pro-b70-benchmarks/master/video-generation.md)
- A third-party guide says Wan 2.1 1.3B needs a GPU with at least about 8.19 GB VRAM for 480p — [Novita: Wan 2.1 T2V 1.3B hardware requirements](https://blogs.novita.ai/wan-2-1-t2v-1-3b-hardware-requirements/)
- I found no CPU-only or Iris Xe timing for Wan 2.x, LTX-Video or AnimateDiff. One GitHub issue shows Wan 1.3B running on a laptop RTX 4070 with CPU offload, without a total time — [stable-diffusion.cpp issue #872](https://github.com/leejet/stable-diffusion.cpp/issues/872)

### Inferences
- **Images:** a laptop U-series CPU (15-28 W) will very likely be slower than the desktop i7-12700 figures. Even so, if SDXL-Turbo at 512x512 runs in single-digit seconds per image (after a load of roughly 40 s), a handful of AI stills per video, say 5-15, might fit inside a 5-minute total budget. They would be 512px stills that need upscaling or careful framing for 1080p, plus a download of about 4-7 GB and several GB of RAM. Generating per-frame AI imagery is not feasible. This is an extrapolation and needs a benchmark on the target laptop.
- **Video:** the B70 has 32 GB of dedicated VRAM and far more compute than Iris Xe (Iris Xe Time Spy is about 1.5k). The B70 needs about 1-2.5 minutes per 1-2 second Wan clip, and an RTX 4090 about 4 minutes per 5 s clip. So Wan-class models on Iris Xe or CPU would almost certainly take tens of minutes to hours per short clip, and Wan's 8 GB VRAM floor already exceeds what this setup assumes. LTX-Video is 5-11x faster than Wan on the B70, but I found no iGPU or CPU data. Local video generation does not fit a 5-minute budget on this hardware.
- FLUX.1-schnell (4.5 min per 512px image on a desktop CPU, about 30 GB RAM) is ruled out.

### Gaps
- I found no published seconds-per-image figures for SD-Turbo, SDXL-Turbo or LCM on an Iris Xe **iGPU** (OpenVINO `GPU` device) or on 11th-13th gen U/P-series laptop CPUs.
- I found no ONNX Runtime DirectML benchmarks on Iris Xe.
- I found no CPU or Iris Xe timings for LTX-Video, Wan or AnimateDiff, and no download sizes for Wan 1.3B or LTX-Video (only Wan's VRAM figure).
- FastSD CPU's own install size and the exact download size of the SD-Turbo OpenVINO model were not captured.
