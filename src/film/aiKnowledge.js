/**
 * Comprehensive structured knowledge base for "The Last Thought" AI Companion.
 * Covers narrative symbolism, all 9 chapters, shaders, 3D geometry, Web Audio synthesis,
 * Studio controls, and common viewer questions.
 */

export const FILM_KNOWLEDGE = {
  overview: {
    title: 'The Last Thought',
    runtime: '96 seconds (01:36)',
    endingMessage: 'Life constantly changes shape, but every experience leaves a mark on the universe.',
    summary:
      'The Last Thought is an interactive 3D claymation short film that follows a single sphere of raw clay as it transforms across eight stages of human existence — Thought, Childhood Dreams, Learning, Time, Love, Ambition, and Impermanence — before gathering once more and igniting into a star among countless stars.',
    colorPalette: [
      'Warm Gold (#f5b855) — memory, illumination, starlight',
      'Deep Blue (#0d1b3e) — cosmic depth, contemplation, intellect',
      'Soft Orange (#e87444) — raw clay warmth, childhood, passion',
      'Cosmic Purple (#3b1e5e) — impermanence, dissolution, deep space',
      'Cinematic Black (#050508) — the void and canvas of creation',
    ],
  },

  sceneDetails: [
    {
      index: 0,
      badge: 'OPENING SHOT',
      title: 'The Sphere in the Void',
      timeRange: '00:00 – 00:10',
      keywords: ['opening', 'sphere', 'void', 'ball', 'clay', 'beginning', 'start', 'darkness', 'scene 0', 'scene zero', 'first scene', 'zero'],
      visuals:
        'A hand-sculpted terracotta clay sphere rotates slowly in complete darkness, accompanied by a tiny orbiting spark of golden light. Soft key light and warm gold rim lighting reveal fingerprint striations and organic clay imperfections.',
      symbolism:
        'Pure potential before form or memory — raw matter waiting for its first spark of consciousness.',
      cameraAndAudio:
        'Steady contemplative framing (`FOV 42`, `z = 5.1`) paired with an open, mysterious A5 ambient drone (`110 Hz` / `164.8 Hz` / `220 Hz`).',
    },
    {
      index: 1,
      badge: 'SCENE 1',
      title: 'Birth of an Idea',
      timeRange: '00:10 – 00:21',
      keywords: ['brain', 'idea', 'birth', 'thought', 'memory', 'memories', 'neural', 'synapse', 'scene 1', 'scene one', 'one'],
      visuals:
        'The sphere folds into two sculpted cerebral hemispheres with gyri/sulci convolutions, cerebellum, and brainstem. Cyan neural filament arcs pulse between the lobes while 280 golden memory particles emerge around the brain.',
      symbolism:
        'The awakening of consciousness — when raw matter first organizes itself into curiosity, memory, and self-awareness.',
      cameraAndAudio:
        'Slow intimate push-in (`z` glides closer) as the score shifts into a bright Cmaj7 wonder chord.',
    },
    {
      index: 2,
      badge: 'SCENE 2',
      title: 'Childhood Dreams',
      timeRange: '00:21 – 00:32',
      keywords: ['airplane', 'plane', 'toy', 'childhood', 'dreams', 'clouds', 'sky', 'fly', 'propeller', 'contrail', 'scene 2', 'scene two', 'two'],
      visuals:
        'A handmade clay toy airplane (sculpted fuselage, swept wings, cockpit canopy, landing wheels, and rapidly spinning propeller) banks playfully through a custom sunset-gold sky gradient dome and drifting sculpted clay clouds.',
      symbolism:
        'Playful innocence, boundless imagination, and the fearless joy of early dreams before life grows heavy.',
      cameraAndAudio:
        'Dynamic elevated tracking angle (`FOV 46`) with an uplifting Dmaj7 nostalgic harmonic progression.',
    },
    {
      index: 3,
      badge: 'SCENE 3',
      title: 'Learning',
      timeRange: '00:32 – 00:43',
      keywords: ['book', 'learning', 'pages', 'ancient', 'symbols', 'runes', 'knowledge', 'wisdom', 'bookmark', 'scene 3', 'scene three', 'three'],
      visuals:
        'An ancient open clay book with arched pages, sculpted raised script lines, and a draped red-clay bookmark ribbon gently breathes while 40 glowing geometric symbols rise upward from the spine.',
      symbolism:
        'Wisdom accumulated through curiosity — turning experience and questions into enduring light.',
      cameraAndAudio:
        'Circling orbital camera sweep around the book accompanied by a contemplative Bm7 chord and rising chimes.',
    },
    {
      index: 4,
      badge: 'SCENE 4',
      title: 'Time',
      timeRange: '00:43 – 00:54',
      keywords: ['clock', 'time', 'hands', 'seasons', 'spring', 'summer', 'autumn', 'winter', 'tick', 'scene 4', 'scene four', 'four'],
      visuals:
        'An ornate clay clock with 12 raised hour markers and rapidly spinning hour/minute hands sits inside an orbital ring of 340 seasonal particles and 4 sculpted clay charms representing Spring blossom, Summer sun, Autumn leaf, and Winter frost.',
      symbolism:
        'The relentless passage of years — how seasons bloom, burn, fade, and cycle regardless of human will.',
      cameraAndAudio:
        'Balanced studio shot (`FOV 44`) with procedural rhythmic clockwork ticks layered over an Fmaj9 chord.',
    },
    {
      index: 5,
      badge: 'SCENE 5',
      title: 'Love',
      timeRange: '00:54 – 01:04',
      keywords: ['heart', 'love', 'beat', 'heartbeat', 'pulse', 'embers', 'warmth', 'emotion', 'scene 5', 'scene five', 'five'],
      visuals:
        'A smooth sculpted clay heart beats with a realistic `lub-dub` double pulse, radiating expanding golden-rose light rings and warm floating embers against deep rose-burgundy lighting.',
      symbolism:
        'Empathy and devotion — the emotional core that warms everything around it and fuels all great human endeavors.',
      cameraAndAudio:
        'Close shallow-perspective framing (`FOV 38`) synced to a procedural `lub-dub` sub-bass heartbeat and a tender Fmaj7 pad.',
    },
    {
      index: 6,
      badge: 'SCENE 6',
      title: 'Ambition',
      timeRange: '01:04 – 01:15',
      keywords: ['city', 'ambition', 'skyline', 'buildings', 'towers', 'metropolis', 'futuristic', 'domes', 'skybridge', 'scene 6', 'scene six', 'six'],
      visuals:
        'A clay metropolis rises organically from a circular clay island: a towering central spire with a glowing beacon, 34 surrounding obelisks, stepped blocks, geodesic clay domes, glowing golden window bands, and an elevated skybridge ring.',
      symbolism:
        'Human ambition and legacy-building — channeling love and knowledge into monumental civilization.',
      cameraAndAudio:
        'Epic wide-angle crane sweep (`FOV 48`) with a grand Dm11 architectural chord.',
    },
    {
      index: 7,
      badge: 'SCENE 7',
      title: 'Impermanence',
      timeRange: '01:15 – 01:25',
      keywords: ['impermanence', 'collapse', 'crumble', 'dust', 'dissolve', 'destroy', 'fall', 'purple', 'scene 7', 'scene seven', 'seven'],
      visuals:
        'The clay metropolis fractures, tilts, and sinks inward as the island shrinks and 18,000 swirling clay-dust particles pull everything back toward a single gravitational center under deep cosmic purple light.',
      symbolism:
        'Impermanence and release — reminding us that every physical monument eventually returns to dust and memory.',
      cameraAndAudio:
        'Reflective descending perspective with a melancholic Am9 chord progression.',
    },
    {
      index: 8,
      badge: 'FINAL SCENE',
      title: 'A Mark on the Universe',
      timeRange: '01:25 – 01:36',
      keywords: ['star', 'final', 'ending', 'universe', 'space', 'cosmos', 'nebula', 'message', 'mark', 'scene 8', 'scene eight', 'eight'],
      visuals:
        'All remaining clay gathers into one luminous sphere that drifts upward into deep space, igniting into a radiant golden star with cross-flare rays, a cosmic purple nebula halo, and 3,400 twinkling multi-phase stars.',
      symbolism:
        'Transcendence — though forms dissolve, the essence of every thought, dream, and act of love endures as light in the universe.',
      cameraAndAudio:
        'Upward tracking ascent into deep cosmos paired with a radiant open Cmaj celestial score.',
    },
  ],

  techTopics: [
    {
      id: 'clay-shader',
      title: 'Procedural Clay Shader & Fingerprint Texture',
      keywords: ['shader', 'clay', 'texture', 'fingerprint', 'bump', 'material', 'glsl', 'subsurface', 'rim', 'melt', 'ripple'],
      answer:
        'Every clay sculpture uses a custom-enhanced `MeshStandardMaterial` (`src/film/clayMaterial.js`) paired with a 512×512 procedural bump map drawn on an offscreen canvas with organic thumbprint whorls and mineral clay grain. Via `onBeforeCompile`, a custom GLSL vertex & fragment injection adds:\n- **Subsurface-scattering rim glow** (`uRimColor`, `uRimStrength`) so light wraps softly around clay edges\n- **Organic melt wobble** (`uMelt`) during scene transitions\n- **Interactive touch ripple** (`uTouchPos`, `uTouchStrength`) when you hover or click the clay.',
    },
    {
      id: 'particle-morph',
      title: '18,000-Particle GPU Morphing Engine',
      keywords: ['particle', 'particles', 'morph', 'morphing', 'transition', 'transitions', 'barycentric', 'gpu', '18000', '18,000'],
      answer:
        'Transitions bridge two systems (`src/film/morphParticles.js` and `src/film/sculptures.js`):\n1. **Uniform Barycentric Surface Sampling**: At startup, 18,000 points are sampled across the actual triangle surfaces of every chapter\'s 3D meshes.\n2. **GPU Vertex Shader Interpolation**: When a scene reaches its final 24%, `uMorph` sweeps `0 → 1`, swirling the 18,000 particles in curl-like orbital bursts while the outgoing clay mesh melts down and the incoming sculpture rises.',
    },
    {
      id: 'postprocessing',
      title: 'Cinematic Post-Processing, Optics & Lighting',
      keywords: ['bloom', 'lighting', 'light', 'shadow', 'shadows', 'volumetric', 'ray', 'rays', 'post', 'effectcomposer', 'tone', 'aces', 'camera', 'chromatic', 'grain', 'dof', 'depth of field', 'blur', 'optics', 'vignette'],
      answer:
        'Rendering uses a 4-pass Three.js `EffectComposer` pipeline (`RenderPass` → `UnrealBloomPass` → `CinematicGradePass` → `OutputPass`) with `ACESFilmicToneMapping` (`src/film/FilmExperience.js` & `src/film/postShader.js`).\n- **CinematicGradePass**: Adds dynamic radial Chromatic Aberration (which spikes subtly during morph transitions), peripheral Depth-of-Field lens softness, animated 35mm film grain, and vignette.\n- **Studio Lighting**: Three-point rig (`keyLight` with `PCFSoftShadowMap`, `fillLight`, `rimLight`), volumetric Fresnel light cone, and per-chapter camera choreography.',
    },
    {
      id: 'audio',
      title: 'Procedural Web Audio Score & Narration',
      keywords: ['music', 'audio', 'sound', 'score', 'web audio', 'tick', 'heartbeat', 'chime', 'voice', 'narration', 'speech', 'mp3'],
      answer:
        'There are **zero external MP3/WAV files** — all music and sound effects are synthesized live in the browser via the Web Audio API (`src/film/audioEngine.js`):\n- A 4-voice detuned synth pad routed through a resonant low-pass filter and stereo feedback delay shifts harmonic modes per chapter (A5 → Cmaj7 → Dmaj7 → Bm7 → Fmaj9 → Fmaj7 → Dm11 → Am9 → Cmaj).\n- Procedural **clockwork ticks** play in Scene 4, **lub-dub heartbeats** play in Scene 5, and touching the clay triggers harmonic chimes.\n- Optional **Voice Narration** in the Studio drawer uses your browser\'s `speechSynthesis` API.',
    },
    {
      id: 'cadence',
      title: 'Stop-Motion Clay Cadence ("Shooting on Twos")',
      keywords: ['fps', 'cadence', 'stop motion', 'stop-motion', 'frame', 'framerate', 'choppy', 'smooth', '12', '15', '24', '60', 'twos', 'ones'],
      answer:
        'Traditional claymation uses **"Shooting on Twos"** — capturing 1 unique sculpted frame for every 2 cinema frames (`12 unique poses/sec` at `24 FPS`), giving hand-molded clay its signature physical weight and staccato charm.\n\nBy default, **The Last Thought** steps sculpture/timeline updates at **15 FPS** while keeping camera movement silky smooth. You can cycle `15 FPS`, `24 FPS` (cinema "on ones"), `60 FPS` (fluid), and `12 FPS` (classic claymation on twos) anytime from the top HUD.',
    },
    {
      id: 'seo-perf',
      title: 'WebGL Performance, Deep-Linking & SEO Metadata',
      keywords: ['seo', 'search', 'google', 'json', 'schema', 'metadata', 'performance', 'draw call', 'fps', 'deep link', 'url', 'share', 'accessibility'],
      answer:
        'Following industry WebGL best practices, **The Last Thought** includes:\n- **JSON-LD Schema.org (`Movie` + `CreativeWork`)**, OpenGraph/Twitter tags, and an accessible semantic DOM synopsis for rich search indexing.\n- **Deep-Link URL Routing (`?scene=0..8`)**: Jumping chapters updates the URL cleanly so any individual scene can be bookmarked or shared.\n- **Lean Render Budget**: Stays well under 100 draw calls per frame with `three` vendor chunk splitting and `Render Scale` (`1×–2×`) options.',
    },
    {
      id: 'controls',
      title: 'Interactive Controls, Studio & Shortcuts',
      keywords: ['control', 'controls', 'shortcut', 'shortcuts', 'keyboard', 'studio', 'storyboard', 'snapshot', 'capture', 'png', 'download', 'palette', 'theme', 'orbit', 'fullscreen', 'touch', 'interact', 'clean', 'hide', 'hud', 'ui', 'eye'],
      answer:
        'You can explore and customize the film in multiple ways:\n- **Hover / Click Clay**: Ripples the clay surface, swirls particles, and plays a chime.\n- **Drag / Scroll**: Gently orbit the camera or scrub through the timeline.\n- **Scenes (`S`)**: Open the 9-act Storyboard with director notes.\n- **Studio (`D`)**: Switch clay palettes (*Terracotta*, *Porcelain*, *Amethyst*, *Molten Gold*), change speed (`0.5×–2×`), adjust Bloom & Volume, or toggle Shadows, Volumetric Shaft, Auto-Orbit, and Voice Narration.\n- **Clean View (`V` or double-click)**: Hide all HUD overlays for pure unobstructed cinema.\n- **Capture (`P`)**: Download a crisp PNG snapshot of the current frame.\n- **Keyboard**: `Space` play/pause, `←`/`→` prev/next scene, `1–9` jump to scene, `A` AI Guide, `M` mute, `C` subtitles, `F` fullscreen.',
    },
    {
      id: 'sculpt-morph-lab',
      title: 'Live Clay Sculpt Brush, LUTs, Turntable & Poster Studio',
      keywords: ['sculpt', 'brush', 'deform', 'clay lab', 'morph lab', 'blender', 'manual morph', 'roughness', 'bump', 'restore', 'record', 'video', 'webm', 'atlas', 'telemetry', 'spectrum', 'json', 'export', 'data', 'lut', 'poster', 'wireframe', 'turntable', 'pedestal', 'haiku', 'commentary', 'loop', 'pad', 'chimes'],
      answer:
        'Open **Studio (`D`)** or **Atlas (`I`)** to unlock pro interactive tools:\n- **Director Tab**: Switch Clay Palettes, Caption Voice (*Poetic*, *Director Commentary*, or *Haiku*), play live harmonic chimes on the **5-note Sound Pad**, or toggle the **Sculptor\'s Clay Turntable**.\n- **Sculpt & Morph Tab**: Push or pinch 3D vertices with **Interactive Sculpt Brush**, toggle **Wireframe Topology**, tweak roughness/bump, or freeze & blend `0%–100%` between any two scenes.\n- **Optics & Rec Tab**: Pick from 5 **Cinema Color LUTs** (*Warm Cinema*, *Kodak Amber*, *Noir Gold*, *Cosmic Violet*, *Vibrant Clay*), Camera Lenses, Render Scale, **Create Framed Film Poster**, or record `.webm` video (`R`).\n- **Loop Scene (`L`)**: Lock and loop your favorite chapter endlessly.',
    },
    {
      id: 'ai-guide',
      title: 'About the Side AI Film Companion',
      keywords: ['ai', 'assistant', 'model', 'gemini', 'offline', 'api', 'key', 'how do you work', 'who are you', 'bot', 'help'],
      answer:
        'I am the built-in **AI Film Guide** docked on the side of *The Last Thought*. I work **100% locally offline** with full knowledge of all 9 scenes, symbolism, GLSL clay shaders, particle morphing, Web Audio synthesis, Sculpt & Morph Lab, WebM recording, and Film Atlas telemetry.\n\nTry live commands like *"Take me to Scene 5: Love"*, *"Blend Brain and Heart"*, *"Enable Sculpt Brush"*, *"Open Film Atlas"*, *"Switch to Molten Gold"*, or *"Set 24 FPS"*. Click the gear icon above to add an optional Gemini API key.',
    },
  ],
};

