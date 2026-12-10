import { CHAPTERS } from './chapters.js';
import { FILM_KNOWLEDGE } from './aiKnowledge.js';

/**
 * Local Semantic AI Engine + Optional External Gemini API Bridge
 * for "The Last Thought" Side-Panel Assistant.
 *
 * Always works 100% locally with zero network dependencies, and can also
 * execute live film actions (jump to scene, change theme, cadence, playback, snapshot)
 * directly from natural-language user questions.
 */

const STORAGE_KEY_API = 'tlt_gemini_api_key';

function tokenize(text) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

function scoreMatch(queryLower, tokens, keywords) {
  let score = 0;
  for (const kw of keywords) {
    if (queryLower.includes(kw)) {
      score += kw.includes(' ') ? 5 : 3;
    } else if (tokens.includes(kw)) {
      score += 2;
    }
  }
  return score;
}

export class FilmAIAssistant {
  constructor(experience) {
    this.experience = experience;
    this.apiKey = localStorage.getItem(STORAGE_KEY_API) || '';
    this.useExternalLLM = false;
    this.history = [];
  }

  setApiKey(key) {
    this.apiKey = (key || '').trim();
    if (this.apiKey) {
      localStorage.setItem(STORAGE_KEY_API, this.apiKey);
    } else {
      localStorage.removeItem(STORAGE_KEY_API);
    }
  }

  getLiveContextSummary(currentIndex) {
    const ch = CHAPTERS[currentIndex] || CHAPTERS[0];
    return {
      sceneIndex: currentIndex,
      badge: ch.badge,
      title: ch.title,
      cadence: `${this.experience.cadenceOptions[this.experience.cadenceIndex]} FPS`,
      theme: this.experience.activeThemeKey,
      isPlaying: this.experience.isPlaying,
      audioEnabled: this.experience.audio.enabled,
    };
  }

  /**
   * Detects and executes natural-language commands on the live film experience.
   */
  detectAndRunAction(q) {
    const actions = [];

    // 1. Jump to specific scene by number, word, or name
    const wantsNav =
      /\b(go to|jump to|show me|open|play|watch|skip to|take me to|visit)\b/.test(q);
    if (wantsNav && !/\b(storyboard|studio|scenes modal|help)\b/.test(q)) {
      const wordNums = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8 };
      for (const s of FILM_KNOWLEDGE.sceneDetails) {
        const hitName = q.includes(s.title.toLowerCase());
        const hitKeyword = s.keywords.some((kw) => kw.length > 4 && q.includes(kw));
        const wordEntry = Object.entries(wordNums).find(([w, idx]) => idx === s.index && q.includes(`scene ${w}`));
        const hitNum =
          q.includes(`scene ${s.index}`) ||
          Boolean(wordEntry) ||
          (s.index === 0 && (q.includes('opening') || q.includes('beginning'))) ||
          (s.index === 8 && (q.includes('final') || q.includes('ending scene')));
        if (hitName || hitNum || hitKeyword) {
          this.experience.jumpToChapter(s.index);
          actions.push({ type: 'jump', sceneIndex: s.index, label: `${s.badge}: ${s.title}` });
          break;
        }
      }
    }

    // 2. Play / Pause
    if (/\b(pause|stop|freeze)\b/.test(q) && /\b(film|video|movie|playback|it)\b/.test(q)) {
      this.experience.isPlaying = false;
      this.experience.updatePlayButtonUI();
      actions.push({ type: 'pause', label: 'Paused film playback' });
    } else if (/\b(resume|unpause|start playing)\b/.test(q)) {
      this.experience.isPlaying = true;
      this.experience.updatePlayButtonUI();
      actions.push({ type: 'play', label: 'Resumed film playback' });
    }

    // 3. Clay Theme Switch
    if (/\b(amethyst|purple clay)\b/.test(q) && /\b(switch|change|set|make|use|turn)\b/.test(q)) {
      this.experience.setClayTheme('amethyst');
      actions.push({ type: 'theme', label: 'Switched clay palette to Cosmic Amethyst' });
    } else if (/\b(porcelain|white clay|ivory)\b/.test(q) && /\b(switch|change|set|make|use|turn)\b/.test(q)) {
      this.experience.setClayTheme('porcelain');
      actions.push({ type: 'theme', label: 'Switched clay palette to Moonlight Porcelain' });
    } else if (/\b(molten gold|gold clay)\b/.test(q) && /\b(switch|change|set|make|use|turn)\b/.test(q)) {
      this.experience.setClayTheme('gold');
      actions.push({ type: 'theme', label: 'Switched clay palette to Molten Gold' });
    } else if (/\b(terracotta)\b/.test(q) && /\b(switch|change|set|make|use|turn)\b/.test(q)) {
      this.experience.setClayTheme('terracotta');
      actions.push({ type: 'theme', label: 'Switched clay palette to Classic Terracotta' });
    }

    // 4. Cadence FPS switch
    const fpsMatch = q.match(/\b(12|15|24|60)\s*fps\b/);
    if (fpsMatch && /\b(set|change|switch|make|use)\b/.test(q)) {
      const targetFps = parseInt(fpsMatch[1], 10);
      const idx = this.experience.cadenceOptions.indexOf(targetFps);
      if (idx !== -1) {
        this.experience.cadenceIndex = idx;
        this.experience.dom.cadenceValue.textContent = `${targetFps} FPS`;
        actions.push({ type: 'cadence', label: `Set clay cadence to ${targetFps} FPS` });
      }
    }

    // 5. Auto-Orbit toggle
    if (/\bauto[\s-]?orbit\b/.test(q)) {
      if (/\b(on|enable|start|turn on)\b/.test(q)) {
        this.experience.autoOrbitEnabled = true;
        this.experience.dom.chkAutoorbit.checked = true;
        actions.push({ type: 'orbit', label: 'Enabled Gentle Auto-Orbit' });
      } else if (/\b(off|disable|stop|turn off)\b/.test(q)) {
        this.experience.autoOrbitEnabled = false;
        this.experience.dom.chkAutoorbit.checked = false;
        actions.push({ type: 'orbit', label: 'Disabled Gentle Auto-Orbit' });
      }
    }

    // 6. Snapshot capture
    if (/\b(snapshot|screenshot|capture frame|take a photo|take picture)\b/.test(q) && /\b(take|capture|save|make|download)\b/.test(q)) {
      this.experience.captureFrame();
      actions.push({ type: 'snapshot', label: 'Captured PNG snapshot' });
    }

    // 7. Audio mute/unmute
    if (/\b(mute|silence|turn off sound|turn off audio|turn off music)\b/.test(q)) {
      this.experience.audio.setEnabled(false);
      this.experience.updateAudioUI(false);
      actions.push({ type: 'audio', label: 'Muted score' });
    } else if (/\b(unmute|turn on sound|turn on audio|turn on music)\b/.test(q)) {
      this.experience.audio.setEnabled(true);
      this.experience.updateAudioUI(true);
      actions.push({ type: 'audio', label: 'Turned score on' });
    }

    // 8. Studio / Storyboard / Atlas / Sculpt / Morph Blender / Recording commands
    if (/\bopen\b.*\b(storyboard|scenes)\b/.test(q)) {
      this.experience.toggleModal('storyboard', true);
      actions.push({ type: 'ui', label: 'Opened Storyboard grid' });
    } else if (/\bopen\b.*\b(atlas|telemetry|data|dossier)\b/.test(q)) {
      this.experience.toggleModal('atlas', true);
      actions.push({ type: 'ui', label: 'Opened Film Atlas & Telemetry' });
    } else if (/\bopen\b.*\bstudio\b/.test(q)) {
      this.experience.toggleStudio(true);
      actions.push({ type: 'ui', label: "Opened Director's Studio" });
    } else if (/\breset\b.*\bcamera\b/.test(q)) {
      this.experience.targetPointerOffset.set(0, 0);
      this.experience.pointerOffset.set(0, 0);
      actions.push({ type: 'camera', label: 'Reset camera angle' });
    } else if (/\b(clean view|hide ui|hide hud|cinema mode)\b/.test(q)) {
      this.experience.toggleCleanView(true);
      actions.push({ type: 'ui', label: 'Enabled Clean Cinema View' });
    } else if (/\b(enable|turn on|start)\b.*\bsculpt\b/.test(q)) {
      this.experience.setSculptMode('push');
      this.experience.toggleStudio(true, 'sculpt');
      actions.push({ type: 'sculpt', label: 'Enabled Sculpt Brush (Push Out)' });
    } else if (/\b(disable|turn off|stop)\b.*\bsculpt\b/.test(q)) {
      this.experience.setSculptMode('off');
      actions.push({ type: 'sculpt', label: 'Disabled Sculpt Brush' });
    } else if (/\b(reset|restore)\b.*\bclay\b/.test(q)) {
      this.experience.restoreOriginalClay();
      actions.push({ type: 'sculpt', label: 'Restored original clay geometry' });
    } else if (/\bblend\b/.test(q)) {
      const matched = FILM_KNOWLEDGE.sceneDetails
        .filter((s) => q.includes(s.title.toLowerCase()) || s.keywords.some((kw) => kw.length > 3 && q.includes(kw)))
        .map((s) => s.index);
      if (matched.length >= 2) {
        this.experience.enableManualMorph(matched[0], matched[1], 0.5);
        this.experience.toggleStudio(true, 'sculpt');
        actions.push({
          type: 'morph',
          label: `Blending ${CHAPTERS[matched[0]].title} ↔ ${CHAPTERS[matched[1]].title} (50%)`,
        });
      }
    } else if (/\bstart\b.*\brecord/.test(q)) {
      this.experience.startRecordingClip();
      actions.push({ type: 'record', label: 'Started WebM clip recording' });
    } else if (/\bstop\b.*\brecord/.test(q)) {
      this.experience.stopRecordingClip();
      actions.push({ type: 'record', label: 'Stopped recording & saved .webm' });
    } else if (/\b(macro|close[\s-]?up)\b/.test(q) && /\b(camera|lens|view|switch|set)\b/.test(q)) {
      this.experience.setCameraPreset('macro');
      actions.push({ type: 'camera', label: 'Camera Lens: Macro Clay Close-Up' });
    } else if (/\bwide\b/.test(q) && /\b(camera|lens|view|switch|set)\b/.test(q)) {
      this.experience.setCameraPreset('wide');
      actions.push({ type: 'camera', label: 'Camera Lens: Epic Wide Angle' });
    } else if (/\boverhead\b/.test(q) && /\b(camera|lens|view|switch|set)\b/.test(q)) {
      this.experience.setCameraPreset('overhead');
      actions.push({ type: 'camera', label: 'Camera Lens: Top Crane Overhead' });
    } else if (/\b(standard|normal|director)\b/.test(q) && /\b(camera|lens|view|switch|set)\b/.test(q)) {
      this.experience.setCameraPreset('standard');
      actions.push({ type: 'camera', label: 'Camera Lens: Director Cut' });
    } else if (/\bkodak\b/.test(q)) {
      this.experience.setLutPreset('kodak');
      actions.push({ type: 'lut', label: 'Cinema LUT: Kodak Amber' });
    } else if (/\bnoir\b/.test(q)) {
      this.experience.setLutPreset('noir');
      actions.push({ type: 'lut', label: 'Cinema LUT: Noir Gold' });
    } else if (/\b(cosmic violet|violet lut)\b/.test(q)) {
      this.experience.setLutPreset('violet');
      actions.push({ type: 'lut', label: 'Cinema LUT: Cosmic Violet' });
    } else if (/\bvibrant\b/.test(q)) {
      this.experience.setLutPreset('vibrant');
      actions.push({ type: 'lut', label: 'Cinema LUT: Vibrant Clay' });
    } else if (/\bwarm cinema\b/.test(q)) {
      this.experience.setLutPreset('warm');
      actions.push({ type: 'lut', label: 'Cinema LUT: Warm Cinema' });
    } else if (/\bwireframe\b/.test(q)) {
      const turnOn = !/\b(off|disable|hide)\b/.test(q);
      this.experience.setWireframeMode(turnOn);
      actions.push({ type: 'wireframe', label: `Wireframe ${turnOn ? 'On' : 'Off'}` });
    } else if (/\b(turntable|pedestal)\b/.test(q)) {
      const turnOn = !/\b(off|disable|hide)\b/.test(q);
      this.experience.setTurntableEnabled(turnOn);
      actions.push({ type: 'turntable', label: `Clay Turntable ${turnOn ? 'On' : 'Off'}` });
    } else if (/\bhaiku\b/.test(q)) {
      this.experience.setCaptionMode('haiku');
      actions.push({ type: 'caption', label: 'Caption Voice: Haiku' });
    } else if (/\bcommentary\b/.test(q)) {
      this.experience.setCaptionMode('commentary');
      actions.push({ type: 'caption', label: 'Caption Voice: Director Commentary' });
    } else if (/\bpoetic\b/.test(q)) {
      this.experience.setCaptionMode('poetic');
      actions.push({ type: 'caption', label: 'Caption Voice: Poetic' });
    } else if (/\bunloop\b|\bstop loop\b/.test(q)) {
      this.experience.toggleLoopScene(false);
      actions.push({ type: 'loop', label: 'Scene Loop Off' });
    } else if (/\bloop\b/.test(q)) {
      this.experience.toggleLoopScene(true);
      actions.push({ type: 'loop', label: 'Looping Current Scene' });
    } else if (/\bposter\b/.test(q) && /\b(create|make|download|save|generate)\b/.test(q)) {
      this.experience.createPoster();
      actions.push({ type: 'poster', label: 'Created Framed Film Poster PNG' });
    }

    const speedMatch = q.match(/\b(0\.5|1\.5|1|2)\s*x\b/);
    if (speedMatch && /\b(speed|set|change|make)\b/.test(q)) {
      const sp = parseFloat(speedMatch[1]);
      this.experience.playbackSpeed = sp;
      this.experience.dom.speedButtons.querySelectorAll('.seg-btn').forEach((b) =>
        b.classList.toggle('is-active', parseFloat(b.dataset.speed) === sp)
      );
      actions.push({ type: 'speed', label: `Set playback speed to ${sp}×` });
    }

    return actions;
  }

  /**
   * Answers any user question using the local structured film & engineering knowledge base.
   */
  answerLocally(question, currentSceneIndex) {
    const q = question.toLowerCase().trim();
    const tokens = tokenize(q);
    const live = this.getLiveContextSummary(currentSceneIndex);
    const executedActions = this.detectAndRunAction(q);

    // Refresh current scene if action jumped to a new scene
    const activeSceneIdx =
      executedActions.find((a) => a.type === 'jump')?.sceneIndex ?? currentSceneIndex;
    const currentScene = FILM_KNOWLEDGE.sceneDetails[activeSceneIdx];

    // Special case: "this scene" / "right now" / "currently"
    const asksCurrentScene = /\b(this scene|current scene|right now|what is this|what am i watching|currently|here)\b/.test(q);
    if (asksCurrentScene && !/\b(shader|music|audio|control|all)\b/.test(q)) {
      return {
        text: `You are currently watching **${currentScene.badge} — ${currentScene.title}** (${currentScene.timeRange}).\n\n**What you see:** ${currentScene.visuals}\n\n**Symbolism:** ${currentScene.symbolism}\n\n**Cinematography & Score:** ${currentScene.cameraAndAudio}`,
        relatedScenes: [currentScene.index],
        actions: executedActions,
        source: 'Local Film AI',
      };
    }

    // Special case: list all 9 scenes / full story arc
    if (
      (/\b(all|every|list|full|entire|whole)\b/.test(q) && /\b(scene|scenes|chapter|chapters|story|transformation|transformations|plot|arc)\b/.test(q)) ||
      /\bwhat happens\b/.test(q)
    ) {
      const lines = FILM_KNOWLEDGE.sceneDetails
        .map((s) => `- **${s.badge} (${s.title})**: ${s.symbolism}`)
        .join('\n');
      return {
        text: `**${FILM_KNOWLEDGE.title}** (${FILM_KNOWLEDGE.runtime}) traces one lump of clay through 9 acts:\n\n${lines}\n\n**Ending Message:** *"${FILM_KNOWLEDGE.endingMessage}"*`,
        relatedScenes: [0, 1, 2, 3, 4, 5, 6, 7, 8],
        actions: executedActions,
        source: 'Local Film AI',
      };
    }

    // Special case: ending message / meaning / philosophy / moral
    if (/\b(meaning|message|moral|philosophy|theme|ending|quote|why clay|last thought)\b/.test(q) && !/\bscene\b/.test(q)) {
      return {
        text: `${FILM_KNOWLEDGE.overview.summary}\n\n**Ending Message:** *"${FILM_KNOWLEDGE.overview.endingMessage}"*\n\n**Why Clay?** Clay is the ideal metaphor for human life: soft enough to be reshaped by ideas, dreams, knowledge, love, and ambition — yet humble enough to dissolve back into dust while leaving behind light.\n\n**Color Palette:**\n${FILM_KNOWLEDGE.overview.colorPalette.map((c) => `- ${c}`).join('\n')}`,
        relatedScenes: [0, 5, 8],
        actions: executedActions,
        source: 'Local Film AI',
      };
    }

    // Score every scene and technical topic to find best matches
    const sceneScores = FILM_KNOWLEDGE.sceneDetails.map((s) => ({
      item: s,
      score: scoreMatch(q, tokens, s.keywords),
    }));
    const techScores = FILM_KNOWLEDGE.techTopics.map((t) => ({
      item: t,
      score: scoreMatch(q, tokens, t.keywords),
    }));

    sceneScores.sort((a, b) => b.score - a.score);
    techScores.sort((a, b) => b.score - a.score);

    const bestScene = sceneScores[0];
    const bestTech = techScores[0];

    // If action was executed with minimal question text (e.g. "Go to Love" or "Switch to Amethyst")
    if (executedActions.length > 0 && bestTech.score < 2 && bestScene.score <= 3) {
      const actionSummary = executedActions.map((a) => `✓ ${a.label}`).join('\n');
      const jumpAction = executedActions.find((a) => a.type === 'jump');
      if (jumpAction) {
        const s = FILM_KNOWLEDGE.sceneDetails[jumpAction.sceneIndex];
        return {
          text: `${actionSummary}\n\n**${s.badge} — ${s.title}** (${s.timeRange}): ${s.visuals}\n\n**Meaning:** ${s.symbolism}`,
          relatedScenes: [s.index],
          actions: executedActions,
          source: 'Local Film AI',
        };
      }
      return {
        text: `${actionSummary}\n\nCurrent status: **${live.badge} (${live.title})** • Clay Cadence: \`${this.experience.cadenceOptions[this.experience.cadenceIndex]} FPS\` • Palette: \`${this.experience.activeThemeKey}\`.`,
        relatedScenes: [activeSceneIdx],
        actions: executedActions,
        source: 'Local Film AI',
      };
    }

    if (bestTech.score > bestScene.score && bestTech.score >= 2) {
      const secondaryTech = techScores[1]?.score >= 2 ? `\n\n**Related — ${techScores[1].item.title}:**\n${techScores[1].item.answer}` : '';
      return {
        text: `**${bestTech.item.title}**\n\n${bestTech.item.answer}${secondaryTech}`,
        relatedScenes: [],
        actions: executedActions,
        source: 'Local Film AI',
      };
    }

    if (bestScene.score >= 2) {
      const s = bestScene.item;
      return {
        text: `**${s.badge} — ${s.title}** (${s.timeRange})\n\n**Visuals:** ${s.visuals}\n\n**Symbolism:** ${s.symbolism}\n\n**Camera & Score:** ${s.cameraAndAudio}`,
        relatedScenes: [s.index],
        actions: executedActions,
        source: 'Local Film AI',
      };
    }

    // Fallback comprehensive helpful answer with current live context
    return {
      text: `I'm the **The Last Thought AI Guide** (currently in **${currentScene.badge}: ${currentScene.title}**).\n\n${FILM_KNOWLEDGE.overview.summary}\n\nHere are a few things you can ask me:\n- **Story & Symbolism:** *"What does this scene symbolize?"*, *"Explain all 9 scenes"*, *"What is the ending message?"*\n- **Technical Craft:** *"How does the clay shader work?"*, *"How do 18,000 particles morph?"*, *"How is the music generated?"*\n- **Live Commands:** *"Take me to Scene 5: Love"*, *"Switch to Cosmic Amethyst"*, *"Set 24 FPS"*, *"Capture a snapshot"*`,
      relatedScenes: [currentScene.index],
      actions: executedActions,
      source: 'Local Film AI',
    };
  }

  /**
   * Main async entry point: runs live action commands, optionally queries Gemini if
   * the user configured their own API key, or answers immediately via Local Film AI.
   */
  async ask(question, currentSceneIndex) {
    const localReply = this.answerLocally(question, currentSceneIndex);

    if (this.useExternalLLM && this.apiKey) {
      try {
        const live = this.getLiveContextSummary(currentSceneIndex);
        const systemPrompt = `You are the concise, warm AI Film Director & Technical Guide embedded inside "The Last Thought", an interactive 3D claymation short film built with Three.js, custom GLSL clay shaders, 18,000-particle GPU morphing, EffectComposer bloom, and procedural Web Audio synthesis. Current viewer state: ${JSON.stringify(live)}. Ending quote: "${FILM_KNOWLEDGE.overview.endingMessage}". Answer clearly and concisely.`;

        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(this.apiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [
                {
                  role: 'user',
                  parts: [{ text: `${systemPrompt}\n\nViewer question: ${question}` }],
                },
              ],
            }),
          }
        );

        if (res.ok) {
          const data = await res.json();
          const llmText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
          if (llmText) {
            return {
              text: llmText,
              relatedScenes: localReply.relatedScenes,
              actions: localReply.actions,
              source: 'Gemini Live + Film Context',
            };
          }
        }
      } catch {
        // Gracefully fall back to local built-in knowledge AI
      }
    }

    return localReply;
  }
}

