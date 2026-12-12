# Free realistic visual assets for an automated teaching-video generator: sources and licences

All pages were checked on 2026-12-12. Licence wording comes from each source's own page where it could be fetched. If a page could not be fetched (it is rendered by JavaScript or returned 403/404), the finding says the information came from a search summary. Those findings need a manual re-check before anyone relies on them.

Context: $0 budget, public GitHub repo, and the videos may be shared publicly. That makes **CC0 / public domain** the safest choice. **CC-BY** is fine if the pipeline stores and renders credits. **CC-BY-SA** forces share-alike on the derivative, which affects the video and possibly the repo if the assets are committed there. **NC** (non-commercial) and **ND** (no derivatives) licences should be excluded by default.

## 1. 3D model sources: licences, attribution, APIs, formats

### Takeaway
The safest 3D sources for automated use are Poly Haven, Kenney, Quaternius, Smithsonian 3D, NASA 3D Resources and RCSB PDB:
- Poly Haven, Kenney, Quaternius and Smithsonian 3D are CC0. Smithsonian and Poly Haven have APIs.
- NASA 3D Resources is US-government material, not subject to US copyright, with NASA's endorsement and insignia rules.
- RCSB PDB data is CC0.

Sketchfab and NIH 3D are mixed-licence platforms, so the licence must be checked and stored per model. Sketchfab's download API also needs a user-authenticated account. Z-Anatomy (anatomy) is CC BY-SA 4.0, which means share-alike.

### Cited Findings
**Poly Haven (HDRIs, textures, 3D models)**
- All assets are "licensed as CC0". Attribution is not required, and commercial use and redistribution are allowed ("You can use our assets for any purpose", "You can redistribute them"). — [Poly Haven License](https://polyhaven.com/license)
- The CC0 grant does not cover other site content: logos, avatars, example renders, user renders and text are "protected by intellectual property laws". — [Poly Haven License](https://polyhaven.com/license)
- The Terms of Service prohibit "Web scraping or data mining without express permission", so the official API should be used instead of scraping. — [Poly Haven License](https://polyhaven.com/license)
- The Public API at api.polyhaven.com is "Free to use for any purpose, personal or commercial, forever", but "building on the live API specifically requires a small 'Powered by Poly Haven' credit". The README links a separate ToS.md that was not reviewed. — [Poly-Haven/Public-API README](https://github.com/Poly-Haven/Public-API)

**Sketchfab**
- The licences page fetched describes only the paid "Standard" and "Editorial" licences. Editorial "cannot be used for any commercial or promotional use". — [Sketchfab Licenses](https://sketchfab.com/licenses)
- Free downloadable models carry Creative Commons licences chosen by the uploader. Sketchfab says "500,000+ free models" are under CC, and "giving credit is a necessity (unless the model is licensed as CC0)". *(from a search summary)* — [Sketchfab: Crediting users](https://help.sketchfab.com/en/articles/16152215-crediting-users-for-3d-model-downloads); [Intro to CC licenses](https://sketchfab.com/blogs/community/an-introduction-to-creative-commons-licenses)
- The Download API (an extension of the Data API) serves models as glTF, GLB and USDZ, not as the source FBX or OBJ files. "Downloading models requires users to be authenticated with a Sketchfab account". Apps must contact Sketchfab to download without end-user authentication. Integrations must display the model's CC licence and say that it comes from Sketchfab. *(from a search summary of the developer docs)* — [Download API](https://api.sketchfab.com/developers/download-api); [Download API Guidelines](https://sketchfab.com/developers/download-api/guidelines)
- The API Agreement requires the account holder to be 18 or older. *(from a search summary)* — [Sketchfab API Agreement](https://sketchfab.com/developers/terms)
- The Data API search can filter by licence. Researchers used it to collect only CC-licensed models. — [arXiv 2407.17205](https://arxiv.org/html/2407.17205v1)
- Sketchfab no longer lets uploaders apply a "NoAI" tag to new CC-licensed uploads, because the CC licence may permit that use regardless. — [Restricting Generative AI Use of Free Models](https://sketchfab.com/blogs/community/restricting-generative-ai-use-of-free-models)

**NASA 3D Resources**
- The GitHub repo describes its models, textures and images as "free and without copyright", and refers users to NASA's media usage guidelines. — [nasa/NASA-3D-Resources](https://github.com/nasa/NASA-3D-Resources)
- NASA media "generally are not subject to copyright in the United States", and this explicitly includes 3D model assets. Requirements:
  - "NASA should be acknowledged as the source of the material."
  - The insignia and logotype are not public domain.
  - Commercial uses "must not explicitly or implicitly convey NASA's endorsement".
  - Third-party images hosted on NASA sites may be copyrighted.

  Source: [NASA Images and Media Usage Guidelines](https://www.nasa.gov/nasa-brand-center/images-and-media/)
- Asset pages list GLB and STL downloads (e.g. Deep Space 1, NEAR Shoemaker), sometimes with Blender source files. Some entries carry contributor credits, e.g. "NASA/Christopher R. Meaney". — [nasa3d.arc.nasa.gov DS1](https://nasa3d.arc.nasa.gov/detail/jpl-vtad-ds1); [NEAR](https://nasa3d.arc.nasa.gov/detail/jpl-vtad-near)

**Smithsonian Open Access / Smithsonian 3D**
- Images and data are released as CC0. Smithsonian's FAQ notes that CC0 only covers copyright, so other permissions may still be needed. Objects with copyright limits have CC0 metadata but no media file. *(si.edu returned 403 to the fetch; from a search summary)* — [Smithsonian Open Access FAQ](https://dashboard.si.edu/openaccess/faq); [3d.si.edu/cc0](https://3d.si.edu/cc0)
- 3D downloads come as glTF/GLB and OBJ, in 150k and full-resolution versions, plus Voyager scenes. A 2020 article counted about 2,200 3D models. — [3d.si.edu](https://3d.si.edu/explore); [Digital Production 2020](https://digitalproduction.com/2020/03/04/open-access-mehr-als-2000-3d-modelle/)
- There is an API on api.data.gov that needs a free key (sign-up required). A bulk mirror on Source Cooperative includes a `3d` directory and is updated weekly. — [si.edu/openaccess/devtools](https://www.si.edu/openaccess/devtools); [Source Cooperative mirror](https://source.coop/harvard-lil/smithsonian-open-access)

**NIH 3D (formerly NIH 3D Print Exchange)**
- Licensing is set per entry: "many entries fall under public domain or Creative Commons licenses (e.g., CC-BY), others may have more restrictive terms". Models are "for illustrative and educational purposes only". *(from a search summary of the terms)* — [NIH 3D Terms](https://3d.nih.gov/terms); [NIH 3D FAQs](https://3d.nih.gov/faqs)
- Downloads are typically offered as GLB, STL, X3D and WRL. — [NIH 3D download pages](https://3d.nih.gov/entries/download/11700/2)

**BodyParts3D / Z-Anatomy (human anatomy)**
- The official BodyParts3D README asks for this attribution: "BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International". Older OBJ files and secondary sites cite CC BY-SA 2.1 Japan, so the sources conflict. — [BodyParts3D README](https://dbarchive.biosciencedbc.jp/data/bodyparts3d/LATEST/README_e.html)
- Z-Anatomy's repo puts its code and content under CC BY-SA 4.0, says it derives from BodyParts3D, and draws definitions from Wikipedia. — [Z-Anatomy/Models-of-human-anatomy](https://github.com/Z-Anatomy/Models-of-human-anatomy); [Z-Anatomy/The-blend](https://github.com/Z-Anatomy/The-blend)
- A Slicer forum post (informal) says the Z-Anatomy project appears inactive. — [Slicer discourse](https://discourse.slicer.org/t/open-source-human-anatomy-atlas/17734?page=2)
- Open3DModel (anatomytool.org) is another open anatomy model project. Its licence was not verified in this pass. — [anatomytool.org Open 3D Model](https://anatomytool.org/node/63904)

**Kenney / Quaternius (stylised, low-poly)**
- Kenney: "all game assets on the asset pages are public domain licensed (CC0)". "Attribution is not required." — [Kenney support](https://kenney.nl/support)
- Quaternius: third-party guides describe the library as CC0, with about 80 packs and 1,100+ models in glTF/GLB and FBX, downloadable as a ZIP per pack. *(not confirmed on quaternius.com)* — [licenseorg guide](https://licenseorg.com/guide/3d-assets/quaternius); [Cinevva 2026 guide](https://app.cinevva.com/guides/free-3d-model-sites)

**Khronos glTF Sample Assets**
- Licences vary per model and are listed in each model's `README.md`. Some models are CC BY 4.0. Assets without suitable licences have been removed. The repo footer says "Licensed as CC-BY-4.0 International", but it is unclear whether that covers every model. — [KhronosGroup/glTF-Sample-Assets](https://github.com/KhronosGroup/glTF-Sample-Assets)

**RCSB PDB (molecules, proteins, DNA)**
- PDB archive data is "available under the CC0 1.0 Universal (CC0 1.0) Public Domain Dedication". "All data provided by RCSB PDB programmatic APIs are available under the same license", and Structure Summary images are covered on the same terms. — [RCSB PDB Usage Policy](https://www.rcsb.org/pages/usage-policy)
- "Molecule of the Month" illustrations (David S. Goodsell) are CC-BY-4.0. The articles themselves are copyrighted. — [RCSB PDB Usage Policy](https://www.rcsb.org/pages/usage-policy)

**PubChem (small molecules, 3D conformers)**
- PubChem asks that scripts make "not more than 5 requests per second". Third-party docs add limits of 400 requests per minute and 300 s running time per minute, with temporary blocks for violators. — [PubChem Programmatic Access](https://pubchem.ncbi.nlm.nih.gov/docs/programmatic-access); [PUG-REST guide (pubchempy docs)](https://sources.debian.org/src/python-pubchempy/1.0.5-1/docs/guide/pugrest.md)

### Inferences
- **Default allow-list for automated download:** Poly Haven (API, with the "Powered by Poly Haven" credit), Kenney, Quaternius, Smithsonian 3D (CC0, API key), NASA 3D (credit NASA, no logos) and RCSB PDB (CC0).
- **Per-asset licence check:** Sketchfab, NIH 3D, Khronos samples and Wikimedia need per-asset licence capture. Reject NC, ND and SA licences automatically, and store author, licence and URL in a credits manifest.
- **Sketchfab's user-auth rule:** fully unattended server-side bulk download is not supported without contacting Sketchfab. A practical workaround is for the developer to curate and download models once, then commit them, but only CC0 or CC-BY models, with a credits file.
- **Z-Anatomy:** its BY-SA means any video using it should be released CC BY-SA. Committing the meshes to a public repo is allowed, but the repo's asset folder then carries BY-SA. Re-deriving from BodyParts3D (CC BY 4.0 per the current README) could avoid share-alike, but the licence conflict should be verified first.

### Gaps
- Exact Sketchfab CC licence menu and Data API rate limits: the help-centre page returned 404 and only search summaries were used.
- No NIH 3D API was confirmed. The 3d.nih.gov/faq page returned 404.
- PubChem 3D conformer endpoint syntax (e.g. `/compound/cid/{cid}/SDF?record_type=3d`) was not confirmed from the official docs in this pass. PubChem's data licence was not checked: PubChem aggregates data from depositors, and NCBI's general policy was not reviewed.
- Thingiverse, Printables and Open3DModel: licence filters and APIs were not researched. Search returned nothing relevant.
- Typical file sizes (MB per model) were not measured. Smithsonian's 150k-polygon variants suggest a lighter tier exists.
- Coverage of specific teaching objects (heart, cell, DNA, engine, transistor, CPU, eye, ear, lungs, neuron, motor, generator, pulley, lever) was not counted per source. Expected coverage:
  - Anatomy: NIH 3D, BodyParts3D/Z-Anatomy and Sketchfab.
  - DNA and proteins: PDB.
  - Spacecraft and planets: NASA.
  - Electronics and mechanisms (CPU, transistor, motor, pulley): likely only on Sketchfab, Printables or Thingiverse. Procedural generation is also an option.

  None of this was verified.

## 2. Image sources: licences, metadata, APIs

### Takeaway
- **Wikimedia Commons:** usable through the MediaWiki API, with per-file licence and author in `extmetadata`. A descriptive User-Agent is mandatory.
- **Openverse:** aggregates CC media with licence filters, and anonymous access is rate-limited.
- **NASA Image and Video Library:** has a keyless public API.
- **Servier Medical Art:** CC BY 4.0, with a set credit format.
- **OpenStax:** not uniformly CC BY. Some books are CC BY-NC-SA, so it is risky unless checked per book.

### Cited Findings
**Wikimedia Commons**
- Reusers must credit "the content creator ... not the uploader", identify the specific licence where required, link to or copy the licence where required, and share derivatives alike under SA licences. For public-domain files, "attribution is recommended". — [Commons: Reusing content outside Wikimedia](https://commons.wikimedia.org/wiki/Commons:Reusing_content_outside_Wikimedia)
- Machine-readable licence data comes from `prop=imageinfo&iiprop=extmetadata` (CommonsMetadata extension), with fields such as `LicenseShortName`, `Artist`, `Credit` and `LicenseUrl`. `Artist` is HTML and may be messy, and the metadata is parsed from free text, so it is "not perfect". — [Extension:CommonsMetadata](https://www.mediawiki.org/wiki/Extension:CommonsMetadata/en); [Commons:Machine-readable data](https://commons.wikipedia.com/wiki/Commons:MRD); [Openverse provider notes](https://make.wordpress.org/openverse/handbook/openverse-catalog/provider-api-wikimedia-commons/)
- "Clients making requests without a User-Agent header may be blocked without notice". The preferred format is `client name/version (contact information) library/version`. — [Wikimedia APIs Access policy](https://www.mediawiki.org/wiki/Wikimedia_APIs/Access_policy)
- Commons' own credit-line guidance — [Commons:Credit line](https://commons.wikimedia.org/wiki/Commons:Credit_line/en)

**Openverse (WordPress project, formerly CC Search)**
- Anonymous requests "should be sufficient for most users". Exceeding the limit returns 429. Registering at `/v1/auth_tokens/register/` gives OAuth2 client credentials, and an email address is required. An older post cites an anonymous limit of 1 request per second. — [Openverse auth & throttling docs](https://wordpress.github.io/openverse-api/reference/api/authentication_and_throttling.html); [Make Openverse post](https://make.wordpress.org/openverse/2022/06/17/mitigating-out-of-terms-api-usage/)
- `license` (e.g. cc0, by, by-sa) and `license_type` (commercial, modification) filter parameters exist, per third-party docs. These were not confirmed on the official page, which renders with JavaScript. — [Jentic Openverse API summary](https://jentic.com/apis/openverse.org/openverse)

**NASA Image and Video Library**
- The public JSON API at `https://images-api.nasa.gov/search?q=...&media_type=image` needs no key. `media_type` accepts image, video and audio. Video file URLs need a second call. — [images.nasa.gov API docs (PDF)](https://images.nasa.gov/docs/images.nasa.gov_api_docs.pdf)
- The usage rules are the NASA Images and Media Usage Guidelines listed in section 1: generally not copyrighted, credit NASA, no endorsement, and watch for third-party copyrighted items. — [NASA guidelines](https://www.nasa.gov/nasa-brand-center/images-and-media/)

**Servier Medical Art (SMART)**
- The image library is under CC BY 4.0. Users must credit Servier Medical Art, link the licence and note changes. The suggested credit is "Images provided by Servier Medical Art" with links, or "Image adapted from…" for modified images. Site content outside the image library is not covered. *(from a search summary of Servier's own pages)* — [SMART Terms of use](https://smart.servier.com/terms-of-use); [Using SMART images](https://smart.servier.com/using-smart-images-what-you-can-do/)

**OpenStax**
- The sources conflict:
  - The official help article says textbooks are CC BY-NC-SA.
  - Several book prefaces credit uncredited art as "Copyright Rice University, OpenStax, under CC BY 4.0 license" (e.g. College Physics 2e).
  - Others use BY-NC-SA wording (e.g. Introduction to Behavioral Neuroscience).
  - Commercial reuse of NC books needs permission.

  Sources: [OpenStax licensing help](https://help.openstax.org/s/article/Licensing-information-of-OpenStax-textbooks); [College Physics 2e preface](https://openstax.org/books/college-physics-2e/pages/preface); [Behavioral Neuroscience preface](https://openstax.org/books/introduction-behavioral-neuroscience/pages/preface)
- OpenStax has a help page on "Using OpenStax Content with AI Tools" (not read). — [OpenStax help](https://help.openstax.org/0TO6f0000003F84GAE)

### Inferences
- For an AI pipeline, Openverse is the best single search endpoint for "CC0 / BY only" images. It indexes Wikimedia, Flickr, museums and others. Final licence and author details should still be re-checked against the source page, because Openverse's index can lag.
- Wikimedia queries can be limited to PD and CC0 by keeping only results whose `extmetadata.LicenseShortName` matches a "Public domain"/"CC0" pattern, or by searching categories such as "CC-Zero" or "PD-USGov". This is the approach, not a documented filter.
- Gray's Anatomy plates (1918 US edition) are public domain by age and are widely hosted on Commons as PD-old. The specific Commons files were not verified in this pass.
- OpenStax figures should only be used from books whose preface states CC BY 4.0. Each figure caption can also carry third-party credits with different licences.

### Gaps
- Not researched in this pass:
  - NOAA and USGS image licences. Both are US-government material and generally public domain, but some third-party credits apply.
  - Library of Congress (rights vary per item; it has a loc.gov JSON API).
  - BioRender: it is a paid or freemium SaaS whose free plan reportedly restricts publication use. **Treat it as not usable at $0 until verified.**
- Openverse's official current anonymous rate limits were not confirmed from the official docs.

## 3. Textures and materials (PBR) for realism

### Takeaway
Poly Haven and ambientCG are both CC0 with no attribution required, and both offer APIs. They cover the bulk of PBR textures (metal, wood, concrete, fabric, ground) and HDRIs for lighting.

### Cited Findings
- ambientCG: "All ambientCG assets are provided under the Creative Commons CC0 1.0 Universal License", including preview renders. "You don't need to give credit." Users "can copy, modify, distribute and perform the assets, even for commercial purposes, all without asking permission" and can "include the raw files in your project". The page links to a separate API section that was not read. — [ambientCG License](https://docs.ambientcg.com/license/)
- Poly Haven covers HDRIs, textures and models, all CC0, with an API and the "Powered by Poly Haven" credit for API integrations (see section 1). — [Poly Haven License](https://polyhaven.com/license); [Public-API](https://github.com/Poly-Haven/Public-API)

### Inferences
- Pitch-black or white studio backgrounds with realistic objects are best achieved with a studio HDRI from Poly Haven for reflections, combined with a solid background colour. This matches the user's style feedback (no blue glow).
- Use 1K–2K texture resolutions for 1080p video to keep repo and render size small.

### Gaps
- Exact resolution tiers (Poly Haven reportedly offers 1K–16K, ambientCG 1K–8K) and per-file sizes were not confirmed on official pages in this pass.
- ambientCG API rate limits and terms were not read.

## 4. Open data for physically accurate animation

### Takeaway
- **Planets:** Astronomy Engine (MIT, about ±1 arcminute) plus JPL Horizons, an official API for verification or high-precision runs.
- **Molecules:** PDB (CC0) gives atom coordinates for proteins and DNA. PubChem gives small-molecule data at a limit of 5 requests per second or less.

### Cited Findings
- Astronomy Engine is under the MIT License, "Copyright (c) 2019-2025 Don Cross". — [cosinekitty/astronomy LICENSE](https://raw.githubusercontent.com/cosinekitty/astronomy/master/LICENSE)
- The library is "accurate to within ±1 arcminute", based on VSOP87 and NOVAS C 3.1, and unit-tested against NOVAS, JPL Horizons and other sources. It is available for JS, Python, C, C# and Kotlin. — [Astronomy Engine README](https://raw.githubusercontent.com/cosinekitty/astronomy/master/README.md)
- JPL Horizons has an API documented at ssd-api.jpl.nasa.gov/doc/horizons.html. JPL also publishes approximate Keplerian elements for planet positions. — [Horizons manual](https://ssd.jpl.nasa.gov/horizons/manual.html); [JPL approx positions](https://ssd.jpl.nasa.gov/planets/approx_pos.html)
- PDB coordinates and API data are CC0. — [RCSB PDB Usage Policy](https://www.rcsb.org/pages/usage-policy)
- The PubChem rate limit is 5 requests per second or less, and throttling state is returned in HTTP headers. — [PubChem Programmatic Access](https://pubchem.ncbi.nlm.nih.gov/docs/programmatic-access)

### Inferences
- **Solar system:** Astronomy Engine runs locally in Node or Python with no network or keys, which suits a $0 pipeline that runs on GitHub. The real orbital ratios can drive the animation; planet sizes have to be scaled up for visibility.
- **DNA and protein:** fetch a PDB entry (e.g. B-DNA 1BNA) and render atoms and bonds procedurally. No mesh licence is involved, because the data is CC0.
- **Gears and mechanisms:** involute gear geometry can be generated procedurally from formulas (module, tooth count, pressure angle 20°), which removes the need for model licences.

### Gaps
- No primary source was fetched for gear standards (ISO 53 basic rack, AGMA). ISO standards themselves are paid documents. Only the textbook formulas are free.
- No independent error table comparing Astronomy Engine against Horizons was found.

## 5. Practical notes: sizes, coverage of common teaching objects, risks

### Takeaway
No source alone covers every teaching object. A mix is needed:
- Anatomy: NIH 3D, BodyParts3D/Z-Anatomy and Servier for 2D.
- Space: NASA.
- Molecules: PDB and PubChem.
- Generic props: Poly Haven, Kenney and Quaternius.
- Mechanisms and electronics: Sketchfab CC-BY (curated by hand), or procedural generation.

Licence metadata has to travel with every asset.

### Cited Findings
- Smithsonian offers 150k-polygon and full-resolution 3D variants. — [3d.si.edu](https://3d.si.edu/explore)
- Sketchfab's API serves glTF/GLB/USDZ only, and Khronos glTF samples are a test-oriented set with mixed licences. — [Sketchfab Download API](https://api.sketchfab.com/developers/download-api); [glTF-Sample-Assets](https://github.com/KhronosGroup/glTF-Sample-Assets)
- NIH 3D models are "for illustrative and educational purposes only" and not for diagnosis. — [NIH 3D Terms](https://3d.nih.gov/terms)

### Inferences
- **Licence-risk summary**, from best to worst for a public repo and publicly shared videos:
  1. CC0/PD: Poly Haven, ambientCG, Kenney, Quaternius, Smithsonian, PDB.
  2. US Gov: NASA, plus probably NOAA and USGS.
  3. CC BY: Servier, BodyParts3D, some NIH 3D, some Sketchfab, OpenStax books marked CC BY.
  4. CC BY-SA: Z-Anatomy, many Wikimedia files.
  5. Exclude: NC or ND licences, Sketchfab Standard or Editorial, BioRender.
- **Recommended pipeline rule:** maintain `assets/credits.json` with source URL, author, licence SPDX ID, licence URL, date retrieved and modifications. Render the credits in the video's end card and description.
- Before relying on Wikimedia, Openverse or Sketchfab bulk access, confirm the current rate limits and terms in a browser. Several official pages could not be fetched by the tool.

### Gaps
- Typical model sizes (MB) and polygon counts per source were not measured.
- No quantitative count was made of available models per teaching topic (heart, eye, ear, lungs, neuron, CPU, transistor, electric motor, generator, pulley, lever).
- Not researched for lack of tool budget:
  - Thingiverse and Printables licence filters and APIs. Both host many CC-licensed mechanism models (gears, pulleys), but many of them are NC.
  - Library of Congress, NOAA, USGS and BioRender.
