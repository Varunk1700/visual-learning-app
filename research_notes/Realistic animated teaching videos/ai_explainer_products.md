# AI explainer / teaching video products: visual pipelines, costs, time, accuracy

Research date: 12 Dec 2026. Target-app constraints used for the compatibility notes: $0, Windows laptop with Intel Iris Xe (no NVIDIA GPU), whole video in under 5 minutes, at most 5 Gemini free-tier calls.

## Q1. What visual generation method does each product use (stated vs inferred)?

### Takeaway
The commercial tools split into four families: (a) generated stills animated over narration (Clipteach, NotebookLM standard Video Overviews), (b) text-to-video model clips stitched together (Dare explainers on Seedance 2; NotebookLM Cinematic on Veo 3), (c) avatar presenters (Synthesia, HeyGen, Colossyan), and (d) stock footage plus TTS assemblers (Pictory, Fliki, InVideo). Code-generated animation (Manim) is mostly found in open-source and academic systems and in local apps like MyLecture. Few vendors name their models; Dare and Google are the exceptions.

### Cited Findings
**Clipteach (clipteach.com)** — STATED by vendor, models NOT named
- It turns a PDF, slides, notes or a recording into a narrated, animated 1080p explainer. An AI "director" plans each scene and times each element's entrance to the word it illustrates. The page says "Pictures are generated in your style's own look." — [clipteach.com](https://clipteach.com)
- Three styles: 3D Body (3D anatomy), Doodle (whiteboard) and Interface (UI motion graphics and charts). No avatars and no stock footage. API and MCP access are offered. — [clipteach.com](https://clipteach.com)
- Prices: Starter $14.27/mo for 1,400 credits, Creator $42.84/mo for 5,000 credits, Studio $142.84/mo for 20,000 credits. Monthly plans are 30% off for the first 3 months. Credits roll over. Each video is priced by length and style, and the price is shown before you generate. "There is no free plan." The page gives no generation time. — [clipteach.com](https://clipteach.com)
- Web search found no independent reviews of clipteach.com. The search engine pointed to "Cliptutor" instead, a different product (a lecture Q&A and quiz tool). — [Product Hunt: Cliptutor](https://www.producthunt.com/products/cliptutor/launches)

**MyLecture (mylecture.ai)** — STATED, models NOT named
- A free Windows and Mac app. Study mode is "A live AI tutor that teaches on a blackboard": it draws equations, graphs, diagrams, maps and pictures as it explains. Create mode turns a topic or notes into an animated, narrated video. — [mylecture.ai](https://mylecture.ai)
- Voice, speech recognition and video rendering all run locally. Optional voice cloning uses OmniVoice locally. The user brings their own ChatGPT, Claude or Gemini plan or API key. "No subscription. No export credits." Source code is on GitHub (license not stated on the page). — [mylecture.ai](https://mylecture.ai)
- The page does not say whether visuals come from code (e.g. SVG or Manim), image models or AI video. It gives no render time; "2 min 49 sec" is the length of the sample video, not a render time. — [mylecture.ai](https://mylecture.ai)

**Dare (trydare.com, "Dare MCP" Explainer Studio)** — STATED by the vendor's MCP API (queried directly 12 Dec 2026)
- Explainer models are `seedance-2-mini` (shown as "Lite", the default) and `seedance-2` ("Pro"). The visuals are therefore ByteDance Seedance 2 text-to-video clips. — Dare MCP `explainer_options_get` (vendor tool response, no public URL; plans page [trydare.com/plans](https://trydare.com/plans))
- Styles: Cinematic 3D, Low poly, Polished CGI ("viral-3d"), Process 3D ("how-its-made": "Miniature factory cutaways that show how things are made, step by step"), Claymation (default), Pixel cartoon and 3D cartoon. Lengths: Short (about 50 s), Medium (about 1 min 10 s) and Long (about 2 min). Default aspect ratio is 9:16. The API rejected 16:9 for Long ("Long videos are vertical, 9:16 only"). There are 12 named TTS voices, and word-highlight captions are on by default. — Dare MCP `explainer_options_get` / `explainer_estimate`
- Credit estimates (no credits spent) for a Long (about 2 min) "Process 3D" explainer of a four-stroke engine: 480 credits on Seedance 2 mini and 840 credits on Seedance 2. — Dare MCP `explainer_estimate`
- The dollar value of a Dare credit could not be found: the plans page loads its content dynamically, and the fetch returned no plan data. — [trydare.com/plans](https://trydare.com/plans)

**Google NotebookLM Video Overviews** — STATED by Google
- Oct 2025: Nano Banana (Gemini 2.5 Flash Image) generates "contextual" illustrations from the uploaded sources, in six styles. — [Google blog](https://blog.google/technology/google-labs/video-overviews-nano-banana/); [9to5Google](https://9to5google.com/2025/10/13/notebooklm-video-overviews-styles/)
- Mar 2026: "Cinematic Video Overviews" use "a combination of our advanced AI models, including Gemini 3, Nano Banana Pro and Veo 3". Limited to Google AI Ultra subscribers aged 18+. — [Google blog](https://blog.google/innovation-and-ai/products/notebooklm/generate-your-own-cinematic-video-overviews-in-notebooklm/); [MacRumors](https://www.macrumors.com/2026/03/05/notebooklm-now-creates-cinematic-video-overviews/)
- Jun 2026: "Short Video Overviews" are 60-second portrait videos that use Nano Banana 2 Lite. — [9to5Google](https://9to5google.com/2026/06/30/notebooklm-short-video-overviews/)

**Avatar and stock assemblers (Synthesia, HeyGen, Pictory, Fliki, InVideo)** — figures from third-party aggregators, 2026, sources disagree
- Synthesia: a free plan with 1,200 credits/mo (about 10 min) and 9 avatars per one source; "demo only" per another. Starter is listed at $29/mo for 10 min, or renewing at $19/mo with Pro at $89. — [aivideopicks](https://aivideopicks.com/posts/ai-video-pricing-compared-2026.html); [Magic Hour](https://magichour.ai/blog/synthesia-pricing-2026)
- HeyGen: free plan of 3 videos/mo, watermarked, 1-minute cap (another source says 1 free credit). Creator is $29/mo ($24 annual) for 600 credits. A 5-minute Avatar IV video costs about $4.83 on HeyGen Creator vs $14.50 on Synthesia Starter. — [aimultiple](https://aimultiple.com/ai-video-pricing); [aistudios (prices checked 5 Nov 2026)](https://www.aistudios.com/ai-studios-vs-heygen-vs-synthesia-pricing)
- Pictory and Fliki are "assembler tools (stock footage + voiceover)" costing $0.08–$0.56/min. "A minute of Runway Gen-4 footage is fundamentally different from a minute of Pictory template video." Fliki's free plan is 5–10 min/mo, watermarked. — [aimultiple](https://aimultiple.com/ai-video-pricing)
- InVideo AI: watermarked free plan; paid from about $20–25/mo. InVideo AI converts lecture notes into a script plus "relevant visuals and narration". — [toolquestor](https://toolquestor.com/vs/invideo-vs-heygen); [InVideo](https://info.invideo.io/i-need-an-ai-that-can-convert-my-lecture-notes-into-an)

### Inferences
- Steve AI, Vyond Go, Colossyan and Google Vids were not researched individually because of the tool-call budget. Colossyan is an avatar product in the same class as Synthesia (from general product knowledge; not verified here).
- Clipteach's "3D Body" and "Doodle" styles plus per-scene "generated pictures" suggest an image model plus 2D motion compositing rather than a text-to-video model. This is an inference; the vendor does not say.
- Only the pipelines that use text-to-video models (Dare, NotebookLM Cinematic) produce "real-life-looking" motion. The others animate stills, avatars or stock clips.

### Gaps
- No vendor except Dare and Google names its image or video model. Clipteach's and MyLecture's models are unknown.
- Dare's $/credit and generation time are unknown.
- I found no public pages or reviews for "Math-To-Manim".

## Q2. Published per-second costs and typical latency of the underlying video models

### Takeaway
Hosted text-to-video in late 2026 costs roughly $0.02–$0.70 per second of output. A 2-minute video therefore costs about $3–$80 in model fees alone. Real-world latency is about 30 s to 4 min per 5–10 s clip, dominated by queueing. None of these models is free or usable on the target app's budget.

### Cited Findings
Official rates compiled by InVideo (published 6 Aug 2026, citing each vendor):
- Veo 3.1: $0.40/s at 720p–1080p and $0.60/s at 4K. Veo 3.1 Fast: $0.10/s (720p), $0.12/s (1080p), $0.30/s (4K). Veo 3.1 Lite: $0.05/s (720p), $0.08/s (1080p). Source cited: Google Gemini API pricing. — [InVideo, Aug 2026](https://invideo.io/blog/ai-video-model-pricing)
- Sora 2: $0.10/s at 720p. Sora 2 Pro: $0.70/s at 1080p. — [InVideo, Aug 2026](https://invideo.io/blog/ai-video-model-pricing)
- Kling 3.0 Turbo: ¥0.8/s (about $0.11) at 720p; 1080p is credit-based, with plans from $10/mo. — [InVideo, Aug 2026](https://invideo.io/blog/ai-video-model-pricing)
- Seedance is billed in tokens: BytePlus charges $7.00/M tokens without video input and $4.30/M with video input (720p). InVideo's own approximation is about $0.14/s for 1080p-class output and about $0.022/s for Seedance Mini. These are not official per-second rates. — [InVideo, Aug 2026](https://invideo.io/blog/ai-video-model-pricing)
- MiniMax-H3: $0.13/s at 2K. Older Hailuo: $0.28 per 6 s clip at 768p, $0.49 per 6 s at 1080p, about $0.08 per clip at 512p. Failed generations are not billed. — [InVideo, Aug 2026](https://invideo.io/blog/ai-video-model-pricing)
- Others: LTX-2.3 Fast $0.06–0.24/s; Grok Imagine Video 1.5 $0.08/s; Pruna P-Video $0.02/s (720p) and $0.04/s (1080p); Alibaba HappyHorse ¥0.9/s (about $0.125) at 720p. — [InVideo, Aug 2026](https://invideo.io/blog/ai-video-model-pricing)
- fal.ai resale prices (various 2026 dates, conflicting across sources): Wan 2.5 $0.05/s; Wan 2.2 A14B $0.04/s (480p) to $0.08/s (720p); Kling 2.5 Turbo Pro $0.07/s; Seedance 2.0 Fast $0.2419/s at 720p; Seedance 2.0 $0.3034/s at 720p and $0.682/s at 1080p; Wan 3.0 $0.05–0.20/s. — [fal.ai pricing](https://fal.ai/pricing); [fal Wan 3 vs Seedance 2.5](https://fal.ai/learn/devs/wan-3-vs-seedance-2-5); [Atlas Cloud](https://www.atlascloud.ai/blog/guides/cheapest-api-provider-seedance-2-kling-wan)
- A Google AI Studio pricing page (fetched 12 Dec 2026) lists newer Google video models, all "Not available" on the free tier: Gemini Omni 1.2 Flash at about $0.07/s (720p), $0.023/s (360p) and $0.104/s (1080p upsampled); Genie 4 at about $0.10/s (about $6.05/min). The Veo and Imagen rows were not in the fetched portion. — [aistudio.google.com/docs/pricing](https://aistudio.google.com/docs/pricing)
- Latency per clip, 2026, aggregator measurements that disagree:
  - Kling: 30–45 s per 5 s clip ([ModelsLab](https://modelslab.com/ai-video-generation-api-benchmarks)); about 77 s for 8 s at 720p and about 191 s at 1080p ([Higgsfield](https://higgsfield.ai/blog/how-long-ai-video-generation-takes)); Kling 3.0 Pro 398 s per 10 s clip ([LTX](https://ltx.io/blog/ai-video-model-speed-comparison)).
  - Veo 3.1: 70 s per 10 s clip ([LTX](https://ltx.io/blog/ai-video-model-speed-comparison)).
  - Seedance 2.0: 196 s per 10 s clip ([LTX](https://ltx.io/blog/ai-video-model-speed-comparison)); "three and a half to four minutes" for an 8 s 720p clip ([Higgsfield](https://higgsfield.ai/blog/how-long-ai-video-generation-takes)).
  - Runway Gen-3: 45–90 s per 5 s clip ([ModelsLab](https://modelslab.com/ai-video-generation-api-benchmarks)).
  - Queue wait often dominates ([GMI Cloud](https://www.gmicloud.ai/en/blog/what-we-learned-benchmarking-11-video-models)).
- Veo on paid Tier 1 is reportedly capped at 10 requests/day (Google forum reply), and users report 429 RESOURCE_EXHAUSTED errors despite having quota. — [Google AI forum](https://discuss.ai.google.dev/t/veo-3-1-returns-429-resource-exhausted-despite-paid-tier-1-and-zero-usage/179821)
- In Code2Video's benchmark, Veo3 took 2.3 min per topic and produced 8.0 s clips. Wan2.2-T2V-A14B took 17.4 min and OpenSora-v2 27.6 min (on the authors' hardware, which the paper does not state). — [Code2Video arXiv 2510.01174](https://arxiv.org/html/2510.01174v1)

### Inferences
- At $0.05–$0.40/s, a 2-minute (120 s) explainer costs about $6–$48 in Veo 3.1 Lite/Standard fees, or about $2.6 on Seedance Mini at InVideo's estimate. These are calculations from the cited rates.
- A 2-minute video needs about 12–24 clips of 5–10 s. At 30 s–4 min each, sequential generation takes 6–96 min; parallel generation is needed to get near 5 minutes.
- Open-weight Wan 2.2 needs a large NVIDIA GPU, so it is not runnable on Iris Xe in any useful time (inferred from the 17.4 min per topic on research GPUs).

### Gaps
- No official Runway 2026 per-second API price or Hailuo/Kling latency from the vendors themselves was retrieved.
- The Google pricing page's Veo and Imagen rows were not in the fetched portion.

## Q3. Truly free tiers (no card) usable programmatically; does the Gemini free tier include image or Veo?

### Takeaway
No. As of Dec 2026 the Gemini API free tier covers text models and TTS models only. Every Gemini/Nano Banana image model, Omni video model and Genie is "Not available" on the free tier, and Veo is effectively paid-only. Cloudflare Workers AI offers 10,000 free neurons per day, which covers FLUX-1-schnell images, but the target app would rely on a third-party service.

### Cited Findings
- On the Google AI Studio pricing page (fetched 12 Dec 2026), the free tier is "Not available" for: Nano Banana 3, Nano Banana 2.1, Gemini 3.1 Flash Image (Nano Banana 2), Gemini 3.1 Flash Lite Image, Gemini 3 Pro Image, Gemini 2.5 Flash Image (deprecated, shutdown 15 Mar 2027), Gemini Omni 1.2 Flash (video) and Genie 4. — [aistudio.google.com/docs/pricing](https://aistudio.google.com/docs/pricing)
- The same page lists "Free of charge" for these text models: Gemini 3.8 Flash, 3.6 Flash, 3.5 Flash-Lite, 3.1 Flash-Lite, 3 Flash Preview and 2.5 Flash-Lite. It lists "Free of charge" for these TTS models: Gemini 3.8 Flash TTS, 3.8 Flash-Lite TTS, 3.1 Flash TTS Preview and 2.5 Flash Preview TTS. Free-tier content "may be used to improve" Google products. — [aistudio.google.com/docs/pricing](https://aistudio.google.com/docs/pricing)
- On the rate-limits page, Nano Banana 3 and Gemini Omni Flash are "Not supported" on the free tier. The live limits are at aistudio.google.com/rate-limit, and limits are "not guaranteed". — [aistudio.google.com/docs/rate-limits](https://aistudio.google.com/docs/rate-limits)
- Google forum staff: Veo API access is "very limited for free tier"; paid Tier 1 Veo is 10/day. — [Google AI forum](https://discuss.ai.google.dev/t/tier-1-quota-ai-studio/173039)
- Third-party 2026 guide: Imagen 4 costs $0.02 (Fast), $0.04 (Standard) or $0.06 (Ultra) per image, with no free tier indicated. — [Puter Gemini pricing guide, Oct 2026](https://developer.puter.com/tutorials/gemini-api-pricing/)
- Cloudflare Workers AI gives "10,000 Neurons per day at no charge" on Workers Free. FLUX-1-schnell costs 4.80 neurons per 512×512 tile plus 9.60 per step. The page does not state whether a card is required. — [Cloudflare Workers AI pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/)
- Consumer free tiers (Fliki, HeyGen, InVideo, Synthesia) are all watermarked and/or capped at minutes per month. They are UI products, not free APIs. — [aimultiple](https://aimultiple.com/ai-video-pricing)

### Inferences
- My calculation: a 1024×1024 FLUX-schnell image at 4 steps is about 4×4.8 + 4×9.6 ≈ 58 neurons, so about 170 images/day fit in the free allocation. This would be a separate non-Gemini dependency.
- For the target app ($0, ≤5 Gemini calls), Gemini can supply the script/storyboard (text) and possibly narration (free TTS models). Visuals must come from local code (SVG, Canvas, Manim or a Python renderer), free icon/illustration libraries, or a non-Google free image API. Gemini image generation, Veo and every hosted text-to-video model above are ruled out by cost.
- Each free TTS call would count toward the 5-call budget if Gemini TTS is used. Local TTS (as MyLecture does) avoids that.

### Gaps
- Exact free-tier RPM/RPD numbers for the free text and TTS models were not retrieved; the live table is at aistudio.google.com/rate-limit.
- Whether Cloudflare's free tier needs a card was not confirmed.

## Q4. Physical and scientific accuracy of AI video for STEM mechanisms

### Takeaway
Benchmarks agree that text-to-video models look realistic but get physics wrong. Visual realism does not predict physical correctness, and in physics-critical scenes most generated clips contain a visible glitch. Students are worse than teachers at spotting the errors. This is a strong argument against using generated video for mechanism explanations, and for code- or diagram-driven visuals that are correct by construction.

### Cited Findings
- **Physics-IQ (2025):** every model scored far below the physical-variance baseline of 100. The best was VideoPoet (multiframe) at 29.5; Runway Gen 3 scored 22.8, Pika 1.0 13.0 and Sora (i2v) 10.0. Realism and physics were uncorrelated (r = -0.46, p = .249). Sora had the best realism score yet the lowest physics score. "Visual realism does not imply physical understanding." — [arXiv 2501.09038](https://arxiv.org/html/2501.09038v3)
- **PhyGenBench (ICML 2025):** 160 prompts across 27 physical laws. "Current models struggle to generate videos that comply with physical commonsense." Kling had the highest semantic-adherence score (human eval 0.89), but semantic scores were good while physics scores were poor. — [arXiv 2410.05363](https://arxiv.org/html/2410.05363v1)
- **VideoPhy:** existing models "severely lack" physical commonsense. In a later evaluation, Wan-1.3B and Wan-14B both scored PC = 0.24, and PhysVid 0.32. — [arXiv 2406.03520](https://arxiv.org/abs/2406.03520); [PhysVid arXiv 2603.26285](https://arxiv.org/pdf/2603.26285)
- **Physion-Eval (Mar 2026):** in physics-critical scenarios, 83.3% of exocentric and 93.5% of egocentric generated videos showed at least one human-identifiable physical glitch. — [arXiv 2603.19607](https://arxiv.org/html/2603.19607)
- **PhyEduVideo (WACV 2026, physics-education benchmark):** videos are "visually coherent" with smooth motion, but "conceptual accuracy is less reliable". Mechanics, fluids and optics did better; electromagnetism and thermodynamics were worse. The model list and scores are in the full paper (not retrieved). — [arXiv 2601.00943](https://arxiv.org/abs/2601.00943v1)
- **Educator evidence (APS 2024):** students identified Sora's "inaccurate physics" less often than experienced physics teachers did. — [APS abstract](https://meetings-archive.aps.org/eglss/2024/q06/4)
- **Gear anecdote (LinkedIn, not peer-reviewed):** an AI helical-gear clip got oil supply and churning losses wrong, yet about half of viewers mistook it for the physics simulation. — [LinkedIn post](https://be.linkedin.com/in/saschavanheusden)

### Inferences
- Mechanism topics such as engines, gears and circuits are exactly where text-to-video fails and where learners cannot tell. Vendor "how it's made" styles (e.g. Dare's Process 3D on Seedance 2) carry this risk; none of the vendors studied publishes accuracy checks.

### Gaps
- No study found that specifically measures gear meshing or anatomy hallucination rates in 2026 models (Veo 3.1, Seedance 2, Kling 3).

## Q5. How academic systems structure the pipeline and what times they report

### Takeaway
The academic pattern is LLM planner → storyboard/scene plan → coder agent writes Manim → render → error-fix retry loop (→ optional VLM critic for layout) → TTS. Reported end-to-end times are about 9–40 minutes per video, with dozens of LLM calls. That is far beyond a 5-minute, 5-call budget, though code-rendered visuals are accurate and free to render.

### Cited Findings
- **TheoremExplainAgent (ACL 2025, arXiv 2502.19400):**
  - Pipeline: planner agent (scene plan → visual elements, animations, transitions), then coding agent writes Manim with agentic RAG, then TTS voiceover, then run and retry up to N=5.
  - Videos run over 5 minutes, up to 10 minutes; agentless baselines manage only about 20 s.
  - Per-video time and cost: GPT-4o 1120 s / $1.71 / 55.0% success; o3-mini 1680 s / $1.16 / 93.8%; Gemini 2.0-Flash 1120 s / $0.10 / 14.6%; Claude 3.5 Sonnet 2240 s / $2.42 / 2.1%.
  - Failure modes: Manim API hallucinations, LaTeX errors, and layout defects (overlapping text; o3-mini element-layout score 0.61).
  - — [arXiv 2502.19400v2](https://arxiv.org/html/2502.19400v2)
- **Code2Video (NeurIPS 2025 workshop, arXiv 2510.01174, NUS Show Lab):**
  - Pipeline: Planner (outline, storyboard, reference assets), Coder (parallel per-section Manim plus "ScopeRefine" debugging) and Critic (Gemini-2.5 Pro VLM with visual-anchor prompts for layout).
  - Per-topic time: GPT-5 8.8 min / 19.3K tokens; Claude Opus 4.1 13.8 min; Gemini-2.5 Pro 15.5 min. Without parallelism, 86.6 min; with no parallelism and no ScopeRefine, 149.8 min.
  - Resulting videos are about 1.6–2.0 min long, against 16.9 min for 3Blue1Brown originals.
  - It reports about 40% improvement over direct code generation.
  - — [arXiv 2510.01174](https://arxiv.org/html/2510.01174v1); [NeurIPS](https://neurips.cc/virtual/2025/131666)
- **ManimCode (arXiv 2611.08294, 2026):** using its visual self-correcting scene generator inside TheoremExplainAgent raised completed videos from 53/239 to 239/239. — [arXiv 2611.08294](https://arxiv.org/pdf/2611.08294)
- **Other 2025 systems:** "Generating Narrated Lecture Videos from Slides with Synchronized Highlights" ([arXiv 2505.02966](https://arxiv.org/html/2505.02966v1)) and "Generative Lecture" with AI clone instructors ([arXiv 2512.21796](https://arxiv.org/html/2512.21796)) were found but not read in detail.

### Inferences
- The time sinks are per-scene LLM code generation plus render-fail-retry loops. A design that fits the target budget would use one or two Gemini calls to emit a structured scene spec (JSON) for a pre-built, deterministic local renderer (templates, SVG, Canvas or Manim scenes written ahead of time). This avoids free-form code generation and retries. This is an inference from where the papers report time and failures.
- Manim's CPU rendering on Iris Xe is feasible for 2D scenes. No paper reported render time on integrated GPUs, so the 5-minute target would need to be benchmarked locally.

### Gaps
- No paper reported render time separately from LLM time, or on low-end hardware.
- "Math-To-Manim" was not found in this search pass.
