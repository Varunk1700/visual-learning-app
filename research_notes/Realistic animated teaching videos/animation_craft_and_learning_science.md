# Animation craft and learning science for explaining real-world mechanisms

Scope: visual techniques used by respected mechanism explainers, and the learning-science evidence behind them, turned into rules an automatic pipeline could put into a JSON storyboard (Class 11, Class 12 and university learners).

Method note: about 22 search and fetch calls. Mayer's 2023 APA chapter (which reports the Mayer 2021 meta-analysis) was read in full from its PDF. Most other academic claims come from abstracts, publisher pages or secondary summaries, and are marked where that matters. Primary process material from creators was thin (see Gaps in section 1).

---

## 1. What techniques do respected mechanism explainers use, and how?

### Takeaway
Few creators have published their methods. The documented ones (Jared Owen, Kurzgesagt) work the same way: research and script first, expert fact-checking, narration recorded before or alongside the animation, "let the visuals do the talking", and testing with a non-expert viewer. The best-documented rules for cutaways and exploded views come from graphics research that encoded the conventions of technical illustrators (Li, Agrawala et al.), not from YouTube creators.

### Cited Findings
**Jared Owen (Blender, "how it works" 3D)**
- He makes his explainers in Blender. His method is to research a subject, then take real objects apart to see how they work. He says 3D "can explain things" that words or 2D animation cannot. — [BlenderNation, Meet the Artist: Jared Owen (2018)](https://www.blendernation.com/2018/11/19/meet-the-artist-jared-owen/)
- Workflow: he writes the script, records his voice, edits the audio in Audacity, then "match[es] my voice up with the animation". The voice track comes first and the animation is timed to it. He shows a near-final cut to family and friends before rendering. Renders take 20–100 hours. He uses Python scripting and the Animation Nodes add-on for repeated parts, for example 88 piano hammers. — [BlenderNation (2018)](https://www.blendernation.com/2018/11/19/meet-the-artist-jared-owen/)
- His core principle is to "let the visuals do a good chunk of the talking", with narration and on-screen text in support. 3D lets him show things that live footage cannot, such as a planet growing, shrinking and fading from a classroom diagram into its true scale (a scale-change technique). He explains basic terms on purpose, for example nautical terms in the Titanic video, even though experts may find this redundant. — [Diginomica interview (2024)](https://diginomica.com/telling-3d-stories-about-things-learnings-jared-owen-provide-digital-twins-and-industrial-metaverse)
- Testing: he pauses the draft with a non-expert viewer (his wife), notes where she gets confused, and rewrites the explanation until she understands. Turning reference images into 3D shapes is the slowest step. He found ChatGPT "as likely to get facts wrong as right" for research and contacts experts directly. — [Diginomica (2024)](https://diginomica.com/telling-3d-stories-about-things-learnings-jared-owen-provide-digital-twins-and-industrial-metaverse)

**Kurzgesagt**
- Every video starts with a deep dive into books and primary research papers, and experts check the facts. The style is vector and pixel illustration plus infographics, "classic 2D flat animation combined with 3D elements". — [Kurzgesagt, Our video process](https://kurzgesagt.org/youtube/)
- A video takes about 1,200 hours. The script is rewritten many times and is the slowest part of the work. — [Kottke summary of "How to make a Kurzgesagt video in 1200 hours"](https://kottke.org/20/02/how-to-make-a-kurzgesagt-video-in-just-1200-hours) (secondary summary of Kurzgesagt's own video)

**Animagraffs (Jacob O'Neal)**
- The About page names cross-section books such as Stephen Biesty's as an influence, and says he grew up taking things apart. It does not describe the animation method. — [Animagraffs About](https://animagraffs.com/about/)

**Encoded conventions from technical illustration (exploded views and cutaways)**
- Exploded views: a system encodes how parts move apart in an "explosion graph". When the viewer picks target parts, it exposes them without exploding everything else. Limiting explosion directions to the main (canonical) axes makes it easier to see how each part moved from its original position. Cutaways give context inside an exploded view. — [Li, Agrawala, Curless & Salesin, SIGGRAPH 2008, project page](https://grail.cs.washington.edu/projects/exview3D); [paper PDF](https://grail.cs.washington.edu/projects/exview3D/exview3D-SIG08.pdf)
- Cutaways: cuts should follow the geometry of the part being cut. The system uses the conventions of traditional scientific and technical illustration. — [Li et al., Interactive Cutaway Illustrations of Complex 3D Models, SIGGRAPH 2007](https://grail.cs.washington.edu/projects/cutaways)

**General explainer-studio practice (weak sources, trade press)**
- Use 2D for step-by-step diagrams and 3D when viewers need to see a structure from different angles. Let understanding build up gradually instead of showing the whole system at once. — [Nerdbot (2026), motion studio article](https://nerdbot.com/2026/11/30/from-first-sketch-to-final-screen-how-a-motion-studio-brings-complex-ideas-to-life/) (trade blog, low authority)

### Inferences
- (Interpretation) Both documented creators record narration first and time the animation to it. A pipeline should do the same: generate the TTS voice track per scene, get word timestamps, and key visual events to those timestamps. This also follows from temporal contiguity (section 2).
- (Interpretation) The Li/Agrawala conventions translate directly into storyboard parameters. For example: `exploded_view: {targets:[...], axes:"canonical_only", others:"stay_assembled"}` and `cutaway: {cut_shape:"follows_part_geometry", keep_context:true}`.
- (Interpretation) Owen's "explain basic terms even if experts find it redundant" is the creator version of Mayer's pre-training principle (section 2). It supports a "name the parts first" scene before the mechanism runs.
- (Interpretation) Showing a classroom diagram fading into true scale suggests a reusable "schematic to realistic morph" or "scale-change" shot type.

### Gaps
- I found no primary interviews or process write-ups for Branch Education, Lesics, The Engineering Mindset, Real Engineering, Zygote, Visible Body, Osmosis (its "How Osmosis videos are made" blog returned HTTP 403), Bozeman Science or Professor Dave. Statements about how these channels use colour-coded flows, x-ray transparency, orbit cameras, leader-line labels or slow motion would come from watching their videos, not from cited sources, so I have left them out.
- I found no creator source on the exact colour conventions they use for fluids or currents (for example red/blue for hot/cold or oxygenated/deoxygenated blood).

---

## 2. Learning science: Mayer's principles, animation-vs-static meta-analyses, cueing, learner control

### Takeaway
Mayer's principles have large median effects (d ≈ 0.67–1.31) except redundancy (d = 0.10, with boundary conditions). On average, animation beats static pictures only modestly (d = 0.37, then g ≈ 0.23 in later meta-analyses). The benefit grows when what must be learned is the change itself (g up to 0.65). For complex animations, cues work best when they sit inside the moving thing (spreading colour) and are timed to the event, rather than added on as arrows.

### Cited Findings
**Mayer (2021) meta-analysis medians, as reported in Mayer's 2023 APA chapter** — [Mayer, "Research-Based Principles for Designing Multimedia Instruction", in Overson et al. (eds.), APA Div. 2, 2023](https://www.unh.edu/teaching-learning-resource-hub/sites/default/files/media/2023-06/itow-research-based-principles-for-designing-multimedia-instruction-mayer.pdf)
- Multimedia (words + graphics rather than words alone): median d = 1.35.
- **Coherence** (cut extraneous material): 18 of 19 tests, d = 0.86. Example: a lightning lesson worked better without added video clips of real lightning strikes. Strongest when learners have low working memory, the lesson is system-paced (as in video), and the extra material is highly interesting ("seductive details").
- **Signaling** (highlight essential material): 26 of 28 tests, d = 0.70. Verbal signaling (outline, headings, pointer words such as "first, second", vocal stress) 15 of 16 tests, d = 0.69. Visual signaling (arrows, flashing, spotlighting, pointing) 11 of 12 tests, d = 0.71. Strongest for low-knowledge learners, complex material, and when signals are used sparingly.
- **Redundancy** (do not add on-screen captions that repeat the narration): 8 of 12 tests, d = 0.10. The effect shrinks or reverses when the lesson is slow or learner-paced, the on-screen text is short or reworded, the learner is working in a second language, or there are no graphics.
- **Spatial contiguity** (put printed words next to the part they describe): 9 of 9 tests, d = 0.82. Example: lightning labels placed next to the relevant part beat a caption at the bottom of the screen. Strongest for low prior knowledge and complex lessons.
- **Temporal contiguity** (narrate at the same time as the matching graphic, not before or after): 8 of 8 tests, d = 1.31. Example: a tire pump animation. Strongest for long, system-paced lessons.
- **Segmenting** (learner-paced segments): 7 of 7 tests, d = 0.67. Example: a lightning animation split into **16 segments of about 10 seconds**, each with a "continue" button (Mayer & Chandler 2001). Strongest for complex, fast-paced material.
- **Pre-training** (teach names and characteristics of key parts first): 10 of 10 tests, d = 0.78. Example: a brakes lesson that introduced the piston and brake shoe beforehand. May not help high-prior-knowledge learners, simple material, or slow or learner-paced lessons.
- **Modality** (spoken rather than printed words): 18 of 19 tests, d = 1.00. Boundary conditions: printed words can work better for technical terms, second-language learners, or learner-paced lessons. Spoken words work better for fast-paced lessons and familiar words.
- **Personalization** (conversational "your lungs" rather than formal "the lungs"): 13 of 15 tests, d = 1.00. May not hold for experienced learners or long lessons.
- **Voice** (human rather than machine voice): 6 of 7 tests, d = 0.74. The chapter notes that newer studies with modern text-to-speech (Craig & Schroeder 2017, 2018) narrow this gap.
- **Embodiment** (on-screen agent with human-like gestures): d = 0.58. **Image** (just showing the agent's face): d = 0.19, with 3 negative results, so it does not reliably help.
- **Generative activities** (learner-side): summarizing d = 0.50, mapping 0.62, drawing 0.40, imagining 0.65, self-testing 0.57, self-explaining 0.61, teaching 0.77, enacting 0.51.
- Threshold used: d > 0.40 counts as educationally important (following Hattie 2009).
- Note on differing numbers: Mayer's 2017 JCAL review gives different medians, for example segmenting d = 0.70, pre-training 0.46, modality 0.72, personalization 0.79, voice 0.74, embodiment 0.36 — [Mayer (2017), Using multimedia for e-learning, JCAL 33(5)](https://zendy.io/title/10.1111/jcal.12197) (via secondary snippets). Cite the 2021 values from the 2023 chapter as current.

**Other meta-analyses on segmenting, learner pace and split attention**
- Segmenting: d = 0.35 (transfer) and 0.42 (retention). Learner pace control: d = 0.45 (transfer) and 0.19 (retention, not significant) (Rey et al. 2019). Segment at idea boundaries, never mid-sentence or mid-idea. Changing camera angle at a transition helps somewhat but less than a pause. Cue with spotlighting, zooming or colour change. Added hands or pointing elements can add load. — [Castro-Alonso, de Koning, Fiorella & Paas (2021), Educational Psychology Review 33(4)](https://pmc.ncbi.nlm.nih.gov/articles/PMC7940870)
- Split attention and spatial contiguity: Ginns (2006) d = 0.72; Schroeder & Cenkci (2018) g = 0.63. — [Castro-Alonso et al. (2021)](https://pmc.ncbi.nlm.nih.gov/articles/PMC7940870)

**Signaling meta-analyses**
- Schneider, Beege, Nebel & Rey (2018), Educational Research Review 23: retention g+ = 0.53, transfer g+ = 0.33. — [ACU summary](https://inspire.acu.edu.au/articles/signalling) (secondary; check against the original)
- Richter, Scheiter & Eitel (2016): r = 0.17 [0.11, 0.22] for signaling text–picture relations. Moderated by prior knowledge (helps low-knowledge learners more). Alpizar, Adesope & Wong (2020): d = 0.38. — [search summary pointing to WSU record](https://rex.libraries.wsu.edu/esploro/outputs/journalArticle/A-meta-analysis-of-signaling-principle-in/99900601052901842) (secondary)

**Animation vs static pictures**
- Höffler & Leutner (2007): 26 studies, 76 comparisons. Overall d = 0.37 [0.25, 0.49] in favour of animation. d = 0.40 when the animation shows the content (representational) rather than decorating it. d = 0.76 [0.39, 1.13] for **highly realistic (e.g., video-based)** animations. Studies date from 1973 to 2003. — [Leibniz-IPN record](https://www.leibniz-ipn.de/en/research/publications/instructional-animation-versus-static-pictures-a-meta-analysis); [PDF](https://wikicap.ulb.be/images/e/ef/Hoffler_Leutner_2007.pdf)
- Berney & Bétrancourt (2016), Computers & Education 101: 140 comparisons, more than 7,000 participants, g = 0.226 in favour of animation. Castro-Alonso et al. (2019): 82 comparisons, g = 0.23. — [Ploetzner, Berney & Bétrancourt (2021), Instructional Science](https://link.springer.com/article/10.1007/s11251-021-09541-w); [UNIGE archive](https://archive-ouverte.unige.ch/unige:92234)
- Re-analysis: animations are "considerably more effective" when learners must learn the **specifics of change**. g = 0.340 for simple change features and g = 0.647 for complex ones. — [Ploetzner, Berney & Bétrancourt (2021)](https://link.springer.com/article/10.1007/s11251-021-09541-w) (from abstract and snippets)
- Tversky, Morrison & Bétrancourt (2002): animations often break the **Apprehension principle** (too fast or complex to perceive, and cannot be re-inspected) and the **Congruence principle** (people think of continuous events as discrete steps). Animation helps more with real-time reorientation in space and time. — [Tversky et al., IJHCS 57 (2002)](https://hci.stanford.edu/courses/cs448b/papers/Tversky_AnimationFacilitate_IJHCS02.pdf)

**Cueing in complex mechanism animations (Lowe & Boucheix)**
- Piano mechanism: **spreading-colour cues** (colour that flows along the causal chain inside the parts) beat arrow cues and no cues in comprehension. They also directed eye fixations better to the relevant parts. A second experiment found cues work only when **synchronised** in space and time with the start of the relevant event. — [Boucheix & Lowe (2010), Learning and Instruction 20(2)](https://lead.ube.fr/wp-content/uploads/2023/09/000191-an-eye-tracking-comparison-of-external-pointing-cues-and-internal-continuous-cues-in-learning-with-complex-animations.pdf)
- Conventional visuospatial cueing (contrast or highlight) is often ineffective in animations because movement is more noticeable than the cue and pulls attention to irrelevant moving parts. — [Putri, Boucheix & Lowe, via LEAD summary](https://lead.ube.fr/publications/improving-animations-compositional-anti-cueing-makes-conventional-designs-more-effective/)
- **Composition approach**: split the mechanism into event units and show small "relation sets" one after another **along the causal chain**. In the piano study this produced better mental models than a conventional all-at-once animation. Eye tracking showed more relational processing. — [Lowe & Boucheix (2016), "Principled animation design improves comprehension of complex dynamics", Learning and Instruction 45](https://eld.bl.uk/catalog/100070272576_0x000001); [LEAD PDF](https://lead.ube.fr/wp-content/uploads/2023/09/001280-the-effectiveness-of-compositional-animation-design-evidence-from-eye-tracking.pdf)

### Inferences
- (Interpretation) Storyboard defaults these results support:
  - `narration_sync: "simultaneous"` (temporal contiguity, d = 1.31)
  - `labels.placement: "on_part_with_leader_line"` rather than a bottom caption (spatial contiguity, d = 0.82)
  - `on_screen_text: "keywords_only"`, with no full-sentence captions repeating the narration (redundancy and modality)
  - `pre_training_scene: true` that names parts before the mechanism runs (d = 0.78)
  - `decorative_elements: false` (coherence, d = 0.86)
  - narration in second person (personalization, d = 1.00)
  - `max_simultaneous_cues: 1–2` (signaling works best "sparingly")
- (Interpretation) The user's "box per keyword" style fits with redundancy if each box holds a short keyword or term rather than the spoken sentence. The redundancy boundary conditions say short, reworded on-screen text is acceptable. Technical terms are a case where printed words help (modality boundary). Many Indian Class 11/12 students learn science in English as a second language, which also weakens the redundancy penalty, so keyword boxes are well supported.
- (Interpretation) Cue type: prefer `cue: "colour_flow_along_path"` (spreading colour through the fuel line, wire or vessel, timed to the event start) over `cue: "arrow"`. Arrows and hands add load (Castro-Alonso 2021) and lost to spreading colour (Boucheix & Lowe 2010).
- (Interpretation) Animate only when the learning goal is the change itself (motion, sequence, timing, causal chain), per Ploetzner 2021. For static structure or "what the parts are", a still labelled frame is enough and cheaper. The storyboard could carry `scene.goal: "structure" | "change"` and switch between a held still and a full animation.
- (Interpretation) The composition approach maps onto a storyboard as an ordered list of `causal_steps`. Each scene shows one relation set (2–3 interacting parts), and a final "run it all together" scene shows the whole mechanism. This also answers Tversky's congruence point by breaking continuous action into discrete steps.

### Gaps
- I did not read the full Schneider et al. (2018) or Richter et al. (2016) papers. Their values here come from secondary summaries.
- I found no meta-analytic estimate specific to colour-coding of flows (such as fuel or current) beyond the single piano study (Boucheix & Lowe 2010).
- No study I found tests these principles specifically with Indian Class 11/12 students.

---

## 3. When is a realistic depiction better than a schematic, and when worse?

### Takeaway
Neither always wins. Realism helps when the task is recognising or remembering real shapes, especially when the test also uses realistic images, and it showed larger effects in the older animation meta-analysis. Schematic or abstract depictions often win for understanding how a mechanism works, because realistic detail adds extraneous load. 3D or realistic anatomy tools show positive average effects, but learners with low spatial ability can be disadvantaged.

### Cited Findings
- Skulmowski, Nebel, Rey & Remmele (2021) define realism along three dimensions: geometry, shading and rendering. Evidence is mixed. Several studies find abstract visualisations more effective, but tasks about learning concrete visual information can gain from realism. The benefit of realism appears mainly when the **test uses an equally realistic image**. In a kidney anatomy study, the most realistic model improved retention but also **raised extraneous cognitive load**. — [Skulmowski et al. (2021), "Is a preference for realism really naive after all?", Educational Psychology Review](https://link.springer.com/article/10.1007/s10648-021-09638-1)
- Skulmowski (2022): the best level of realism may sit toward the realistic end for tasks about **memorising shapes** that are tested with images. The evidence is not conclusive. — [search summary of Skulmowski 2022, Cognitive Processing](https://link.springer.com/10.1007/s10339-022-01123-z)
- Scheiter, Gerjets, Huk, Imhof & Kammerer (2009), Learning and Instruction 19: they compared realistic with schematic dynamic visualisations and are cited as evidence that **abstract versions can beat realistic ones**, explained by the load of realistic detail. A follow-up (Nugteren, Tabbers, Scheiter & Paas 2014) combined realistic and schematic mitosis visualisations. — [Skulmowski et al. (2021) review](https://link.springer.com/article/10.1007/s10648-021-09638-1); [Springer record](https://link.springer.com/article/10.1007/s11251-009-9116-7) (findings via review, not the full paper)
- Contrast: Höffler & Leutner (2007) found **highly realistic (e.g., video-based)** animations gave the largest advantage over static pictures (d = 0.76). — [Leibniz-IPN](https://www.leibniz-ipn.de/en/research/publications/instructional-animation-versus-static-pictures-a-meta-analysis). This compares realistic animation with static pictures, not realistic with schematic animation, so the two findings do not directly contradict each other.
- Coherence evidence: adding real video clips of lightning strikes to a schematic narrated animation **reduced** transfer. — [Mayer (2023 chapter)](https://www.unh.edu/teaching-learning-resource-hub/sites/default/files/media/2023-06/itow-research-based-principles-for-designing-multimedia-instruction-mayer.pdf)
- Anatomy: Yammine & Violato (2015), 36 studies (78% randomised), found 3D visualisation tools gave higher factual and spatial anatomy knowledge than traditional methods. Learner satisfaction d = 0.28. — [ERIC EJ1112795](https://eric.ed.gov/?id=EJ1112795); [secondary review PMC6916638](https://pmc.ncbi.nlm.nih.gov/articles/PMC6916638). Bogomolova et al. (2020) caution that comparisons in this literature are often confounded, and found stereoscopic depth to be important. — [PMC7984401](https://pmc.ncbi.nlm.nih.gov/articles/PMC7984401)
- Visual-spatial ability strongly affects learning of spatial anatomy, with "a great disadvantage for low performing students". — [Leiden/Erasmus repository results surfaced in search](https://repub.eur.nl/pub/130045/Repub_130045_O-A.pdf) (snippet; not read in full)

### Inferences
- (Interpretation) Rule for the pipeline: choose `render_style` by learning goal.
  - "Identify or recognise the real object or part" (for example, a cell under a microscope or an engine part): realistic or semi-realistic.
  - "Understand causal mechanism" (for example, how a transformer or a nephron works): schematic or simplified, with only the parts that matter shown and the rest ghosted or greyed.
- (Interpretation) A practical hybrid, consistent with Owen's "classroom diagram fades into reality" shot and the Nugteren et al. combined design: open with one realistic establishing shot so learners anchor the concept to the real thing, then cut or morph to a schematic for the mechanism, and return to realistic at the end. This fits the user's "start from basics" and studio-look preferences, but no study I found directly tests this ordering.
- (Interpretation) Because low-spatial-ability learners struggle with 3D, the storyboard should limit free camera orbits: at most one slow orbit to establish 3D shape, then fixed canonical views (front, side, section) while the mechanism runs. This matches Li et al.'s canonical-axes convention.

### Gaps
- I found no study directly comparing realistic 3D with simplified 3D for **engineering mechanisms** (engines, motors) with effect sizes. Evidence is mostly from biology and anatomy and from meteorology/lightning.
- I could not get the pooled effect sizes for factual and spatial knowledge in Yammine & Violato (2015). The snippets were truncated.

---

## 4. How long should a segment or scene be, and how should narration sync with visuals?

### Takeaway
Narration should play at the same time as the matching visual event (temporal contiguity, d = 1.31), and visual cues should start at the moment the relevant event starts. Break content at idea boundaries into short segments: the classic experiment used about 10-second segments, and MOOC data suggest whole videos under about 6 minutes. Pauses between segments help more than camera-angle changes.

### Cited Findings
- Temporal contiguity: present spoken words **at the same time as** the matching graphics, not before or after. 8 of 8 tests, d = 1.31. Strongest for long, system-paced lessons. — [Mayer (2023 chapter)](https://www.unh.edu/teaching-learning-resource-hub/sites/default/files/media/2023-06/itow-research-based-principles-for-designing-multimedia-instruction-mayer.pdf)
- Segmenting example: lightning animation broken into **16 segments of about 10 seconds**, each ending with a learner "continue" button (Mayer & Chandler 2001). — [Mayer (2023 chapter)](https://www.unh.edu/teaching-learning-resource-hub/sites/default/files/media/2023-06/itow-research-based-principles-for-designing-multimedia-instruction-mayer.pdf)
- Segment at idea boundaries with short pauses. Do not cut mid-sentence or mid-idea. A camera-angle change at a transition helps somewhat but less than a pause. Learner pace control: transfer d = 0.45. — [Castro-Alonso et al. (2021)](https://pmc.ncbi.nlm.nih.gov/articles/PMC7940870)
- Cue timing: cues help only when they are coordinated in space and time with the **start** of thematically relevant animation events. — [Boucheix & Lowe (2010)](https://lead.ube.fr/wp-content/uploads/2023/09/000191-an-eye-tracking-comparison-of-external-pointing-cues-and-internal-continuous-cues-in-learning-with-complex-animations.pdf)
- Video length: 6.9 million edX viewing sessions showed shorter videos are much more engaging. Recommendation: segment into chunks **under 6 minutes**. Informal talking-head and Khan-style tablet drawing videos were more engaging than polished studio lectures. — [Guo, Kim & Rubin (2014), L@S](https://up.csail.mit.edu/other-pubs/las2014-pguo-engagement.pdf?_blank)
- Animations that are too fast cannot be perceived accurately and cannot be re-inspected (Apprehension principle). — [Tversky et al. (2002)](https://hci.stanford.edu/courses/cs448b/papers/Tversky_AnimationFacilitate_IJHCS02.pdf)
- Creator practice: Jared Owen records and edits his narration first, then matches the animation to the voice. — [BlenderNation (2018)](https://www.blendernation.com/2018/11/19/meet-the-artist-jared-owen/)

### Inferences
- (Interpretation) Pipeline timing rules:
  1. Generate the TTS audio for each scene first and get word-level timestamps.
  2. Give each visual event (part appears, label pops, colour starts flowing) an `at_word` or `at_ms` anchor tied to the word that names it. The cue starts at the event onset, within about 0–300 ms of the word. That window is my assumption; no source gave a millisecond tolerance.
  3. One idea per scene. Aim for about 8–20 seconds per scene, extrapolated from Mayer & Chandler's 10-second segments. Insert a 0.5–1.5 second "breath" pause or hold frame between causal steps. The pause length is my assumption; sources only say "short pauses".
  4. Keep total video length at or under 6 minutes, or split into parts (Guo et al.).
  5. Hold a slow-motion or freeze frame on the key causal moment, because Tversky's apprehension principle warns against motion that is too fast to perceive.
- (Interpretation) Because the user's app produces non-interactive videos, the "learner-paced" part of segmenting can be approximated with chapter markers and the player's pause and rewind (learner pace control, d = 0.45 for transfer). Built-in pauses between segments are the system-paced substitute.

### Gaps
- I found no peer-reviewed source giving an optimal scene or shot length in seconds for system-paced video, beyond the 10-second segments in one classic experiment.
- I found no study that quantifies how much lag between narration and visual is tolerable.
- No source compared the effect of slow motion or freeze-frame directly in mechanism animations. The rule above is inferred from the apprehension principle.
