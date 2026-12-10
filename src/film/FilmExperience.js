import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

import { CHAPTERS, CLAY_THEMES, TOTAL_DURATION, getChapterAtTime } from './chapters.js';
import { buildAllSculptures } from './sculptures.js';
import { createMorphParticleSystem } from './morphParticles.js';
import { CinematicAudioEngine, MODE_CHORDS } from './audioEngine.js';
import { FilmAIAssistant } from './aiAssistant.js';
import { createCinematicGradePass, LUT_PRESETS } from './postShader.js';
import { FilmClipRecorder } from './recorder.js';
import { FILM_KNOWLEDGE } from './aiKnowledge.js';
import { generateFilmPoster } from './posterMaker.js';

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function formatAIMarkdown(raw) {
  const lines = escapeHtml(raw).split('\n');
  let html = '';
  let inList = false;

  const formatInline = (text) =>
    text
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.+?)\*/g, '<em>$1</em>')
      .replace(/`([^`]+)`/g, '<code>$1</code>');

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith('- ')) {
      if (!inList) {
        html += '<ul>';
        inList = true;
      }
      html += `<li>${formatInline(trimmed.slice(2))}</li>`;
    } else {
      if (inList) {
        html += '</ul>';
        inList = false;
      }
      if (trimmed.length > 0) {
        html += `<p>${formatInline(trimmed)}</p>`;
      }
    }
  }
  if (inList) html += '</ul>';
  return html;
}

function formatTimecode(sec) {
  const s = Math.max(0, Math.floor(sec));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export class FilmExperience {
  constructor(container) {
    this.container = container;
    this.audio = new CinematicAudioEngine();
    this.ai = new FilmAIAssistant(this);

    this.isStarted = false;
    this.isPlaying = false;
    this.filmTime = 0;
    this.playbackSpeed = 1.0;
    this.bloomMultiplier = 1.0;
    this.volumetricEnabled = true;
    this.shadowsEnabled = true;
    this.autoOrbitEnabled = false;
    this.subtitlesEnabled = true;
    this.cleanViewEnabled = false;
    this.activeThemeKey = 'terracotta';
    this.captionMode = 'poetic'; // 'poetic' | 'commentary' | 'haiku'
    this.loopSceneEnabled = false;
    this.turntableEnabled = false;
    this.wireframeEnabled = false;
    this.lutMode = 'warm';

    this.sculptMode = 'off'; // 'off' | 'push' | 'pinch'
    this.manualMorphEnabled = false;
    this.morphFromIdx = 0;
    this.morphToIdx = 1;
    this.manualMorphProgress = 0;
    this.chromaticScale = 1.8;
    this.dofScale = 1.0;
    this.grainScale = 0.028;
    this.cameraPreset = 'standard'; // 'standard' | 'macro' | 'wide' | 'overhead'
    this.maxPixelRatio = 2.0;
    this.reducedMotion = Boolean(
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    );
    this.lastUrlScene = -1;
    this.fpsCounterFrames = 0;
    this.fpsLastCheck = performance.now();
    this.measuredFps = 60;

    this.cadenceOptions = [15, 24, 60, 12];
    this.cadenceIndex = 0;
    this.stopMotionAccum = 0;
    this.elapsedVisual = 0;

    // Interactive camera look-around & raycasting clay touch
    this.pointerOffset = new THREE.Vector2(0, 0);
    this.targetPointerOffset = new THREE.Vector2(0, 0);
    this.pointerNDC = new THREE.Vector2(0, 0);
    this.raycaster = new THREE.Raycaster();
    this.touchPos = new THREE.Vector3(0, 0, 0);
    this.touchStrength = 0;
    this.isDragging = false;
    this.lastPointer = new THREE.Vector2();
    this.toastTimer = null;

    this.initRendererAndScene();
    if (!this.renderer) return;
    this.initSculpturesAndParticles();
    this.initUI();
    this.bindEvents();

    // Deep-link scene support (?scene=0..8)
    const params = new URLSearchParams(window.location.search);
    const reqScene = parseInt(params.get('scene') || '', 10);
    if (!Number.isNaN(reqScene) && reqScene >= 0 && reqScene < CHAPTERS.length) {
      this.filmTime = CHAPTERS[reqScene].startTime + 0.05;
      this.snapCameraNext = true;
    }

    this.applyFilmState(this.filmTime);
    this.startRenderLoop();
  }

  initRendererAndScene() {
    const width = window.innerWidth;
    const height = window.innerHeight;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#050508');
    this.scene.fog = new THREE.FogExp2('#050508', 0.042);

    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 140);
    this.camera.position.set(0, 0.25, 5.1);
    this.cameraLookTarget = new THREE.Vector3(0, 0, 0);

    try {
      this.renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: true, // Enables crisp frame PNG snapshot capture
      });
    } catch {
      const msg = document.createElement('div');
      msg.style.cssText =
        'position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:#050508;color:#f6f1e7;padding:2rem;text-align:center;z-index:50;font-family:sans-serif;';
      msg.innerHTML =
        '<div><h2>WebGL Required</h2><p>Please enable hardware acceleration / WebGL to experience The Last Thought in 3D.</p></div>';
      document.body.appendChild(msg);
      this.renderer = null;
      return;
    }
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.container.appendChild(this.renderer.domElement);

    // Three-point Studio Lighting with soft key shadows
    this.ambientLight = new THREE.AmbientLight('#20263b', 0.92);
    this.scene.add(this.ambientLight);

    this.keyLight = new THREE.DirectionalLight('#f5b855', 2.9);
    this.keyLight.position.set(4.5, 6.5, 5.0);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.near = 1.0;
    this.keyLight.shadow.camera.far = 22.0;
    this.keyLight.shadow.camera.left = -4.5;
    this.keyLight.shadow.camera.right = 4.5;
    this.keyLight.shadow.camera.top = 4.5;
    this.keyLight.shadow.camera.bottom = -4.5;
    this.keyLight.shadow.bias = -0.0008;
    this.scene.add(this.keyLight);

    this.fillLight = new THREE.DirectionalLight('#1f3b73', 1.2);
    this.fillLight.position.set(-5.0, 1.5, 3.0);
    this.scene.add(this.fillLight);

    this.rimLight = new THREE.DirectionalLight('#e87444', 1.9);
    this.rimLight.position.set(0.5, 3.0, -5.5);
    this.scene.add(this.rimLight);

    // Post-Processing Pipeline: RenderPass -> UnrealBloomPass -> OutputPass
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));

    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      0.42,
      0.55,
      0.68
    );
    this.composer.addPass(this.bloomPass);

    this.gradePass = createCinematicGradePass();
    this.gradePass.uniforms.uResolution.value.set(width, height);
    this.composer.addPass(this.gradePass);

    this.composer.addPass(new OutputPass());
    this.recorder = new FilmClipRecorder(this.renderer.domElement, this.audio);
  }

  initSculpturesAndParticles() {
    this.sculptures = buildAllSculptures();

    const added = new Set();
    for (const grp of this.sculptures.groups) {
      if (!added.has(grp)) {
        grp.visible = false;
        this.scene.add(grp);
        added.add(grp);
      }
    }

    this.scene.add(this.sculptures.bgStars);
    this.scene.add(this.sculptures.volumetricBeam.mesh);
    this.scene.add(this.sculptures.turntableGroup);

    this.morphSystem = createMorphParticleSystem(
      this.sculptures.morphTargets,
      this.sculptures.particleCount
    );
    this.scene.add(this.morphSystem.points);
  }

  initUI() {
    this.dom = {
      titleCurtain: document.getElementById('title-curtain'),
      topHud: document.getElementById('top-hud'),
      narrativeOverlay: document.getElementById('narrative-overlay'),
      bottomHud: document.getElementById('bottom-hud'),
      endingOverlay: document.getElementById('ending-overlay'),

      btnStartSound: document.getElementById('btn-start-sound'),
      btnStartSilent: document.getElementById('btn-start-silent'),

      btnAi: document.getElementById('btn-ai'),
      aiPanel: document.getElementById('ai-panel'),
      aiModeBadge: document.getElementById('ai-mode-badge'),
      btnAiSettings: document.getElementById('btn-ai-settings'),
      btnAiClear: document.getElementById('btn-ai-clear'),
      btnCloseAi: document.getElementById('btn-close-ai'),
      aiContextText: document.getElementById('ai-context-text'),
      aiSettingsBox: document.getElementById('ai-settings-box'),
      inputGeminiKey: document.getElementById('input-gemini-key'),
      btnSaveKey: document.getElementById('btn-save-key'),
      chkExternalLlm: document.getElementById('chk-external-llm'),
      aiMessages: document.getElementById('ai-messages'),
      aiSuggestions: document.getElementById('ai-suggestions'),
      aiForm: document.getElementById('ai-form'),
      aiInput: document.getElementById('ai-input'),

      btnStoryboard: document.getElementById('btn-storyboard'),
      btnAtlas: document.getElementById('btn-atlas'),
      btnStudio: document.getElementById('btn-studio'),
      recBadge: document.getElementById('rec-badge'),
      recTimer: document.getElementById('rec-timer'),
      btnSnapshot: document.getElementById('btn-snapshot'),
      btnCadence: document.getElementById('btn-cadence'),
      cadenceValue: document.getElementById('cadence-value'),
      btnAudio: document.getElementById('btn-audio'),
      audioLabel: document.getElementById('audio-label'),
      btnSubtitles: document.getElementById('btn-subtitles'),
      btnCleanView: document.getElementById('btn-clean-view'),
      btnExitClean: document.getElementById('btn-exit-clean'),
      btnFullscreen: document.getElementById('btn-fullscreen'),
      btnHelp: document.getElementById('btn-help'),

      studioPanel: document.getElementById('studio-panel'),
      btnCloseStudio: document.getElementById('btn-close-studio'),
      studioTabs: document.getElementById('studio-tabs'),
      themeSwatches: document.getElementById('theme-swatches'),
      speedButtons: document.getElementById('speed-buttons'),
      sliderBloom: document.getElementById('slider-bloom'),
      bloomVal: document.getElementById('bloom-val'),
      sliderVolume: document.getElementById('slider-volume'),
      volumeVal: document.getElementById('volume-val'),
      chkVolumetric: document.getElementById('chk-volumetric'),
      chkShadows: document.getElementById('chk-shadows'),
      chkTurntable: document.getElementById('chk-turntable'),
      chkAutoorbit: document.getElementById('chk-autoorbit'),
      chkNarration: document.getElementById('chk-narration'),
      btnResetCamera: document.getElementById('btn-reset-camera'),
      captionModeButtons: document.getElementById('caption-mode-buttons'),
      harmonicPad: document.getElementById('harmonic-pad'),

      sculptModeButtons: document.getElementById('sculpt-mode-buttons'),
      sliderRoughness: document.getElementById('slider-roughness'),
      roughnessVal: document.getElementById('roughness-val'),
      sliderBump: document.getElementById('slider-bump'),
      bumpVal: document.getElementById('bump-val'),
      chkWireframe: document.getElementById('chk-wireframe'),
      btnRestoreClay: document.getElementById('btn-restore-clay'),
      chkManualMorph: document.getElementById('chk-manual-morph'),
      selectMorphFrom: document.getElementById('select-morph-from'),
      selectMorphTo: document.getElementById('select-morph-to'),
      sliderManualMorph: document.getElementById('slider-manual-morph'),
      manualMorphVal: document.getElementById('manual-morph-val'),

      sliderChromatic: document.getElementById('slider-chromatic'),
      chromaticVal: document.getElementById('chromatic-val'),
      sliderDof: document.getElementById('slider-dof'),
      dofVal: document.getElementById('dof-val'),
      sliderGrain: document.getElementById('slider-grain'),
      grainVal: document.getElementById('grain-val'),
      selectLut: document.getElementById('select-lut'),
      selectCameraPreset: document.getElementById('select-camera-preset'),
      selectQuality: document.getElementById('select-quality'),
      btnPosterStudio: document.getElementById('btn-poster-studio'),
      btnRecordClip: document.getElementById('btn-record-clip'),

      atlasModal: document.getElementById('atlas-modal'),
      btnCloseAtlas: document.getElementById('btn-close-atlas'),
      btnExportJson: document.getElementById('btn-export-json'),
      telFps: document.getElementById('tel-fps'),
      telCalls: document.getElementById('tel-calls'),
      telTris: document.getElementById('tel-tris'),
      telChord: document.getElementById('tel-chord'),
      atlasSpectrum: document.getElementById('atlas-spectrum'),
      atlasScenesList: document.getElementById('atlas-scenes-list'),

      storyboardModal: document.getElementById('storyboard-modal'),
      storyboardGrid: document.getElementById('storyboard-grid'),
      btnCloseStoryboard: document.getElementById('btn-close-storyboard'),

      helpModal: document.getElementById('help-modal'),
      btnCloseHelp: document.getElementById('btn-close-help'),
      toastBanner: document.getElementById('toast-banner'),

      chapterNumber: document.getElementById('chapter-number'),
      chapterName: document.getElementById('chapter-name'),
      subtitleBox: document.getElementById('subtitle-box'),
      subtitleText: document.getElementById('subtitle-text'),

      btnPrev: document.getElementById('btn-prev'),
      btnPlayPause: document.getElementById('btn-play-pause'),
      btnNext: document.getElementById('btn-next'),
      btnLoopScene: document.getElementById('btn-loop-scene'),
      chapterMarkers: document.getElementById('chapter-markers'),
      timelineTrack: document.getElementById('timeline-track'),
      timelineFill: document.getElementById('timeline-fill'),
      timelineThumb: document.getElementById('timeline-thumb'),
      timeCurrent: document.getElementById('time-current'),
      timeTotal: document.getElementById('time-total'),

      btnReplay: document.getElementById('btn-replay'),
      btnEndingPoster: document.getElementById('btn-ending-poster'),
      btnExploreStar: document.getElementById('btn-explore-star'),
    };

    this.dom.timeTotal.textContent = formatTimecode(TOTAL_DURATION);

    // Populate Chapter Timeline Markers
    this.chapterDotButtons = CHAPTERS.map((ch) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chapter-dot';
      btn.textContent = ch.shortLabel;
      btn.addEventListener('click', () => this.jumpToChapter(ch.index));
      this.dom.chapterMarkers.appendChild(btn);
      return btn;
    });

    // Populate Storyboard Grid Cards
    this.storyCards = CHAPTERS.map((ch) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'story-card';
      card.innerHTML = `
        <div class="story-top">
          <span>${ch.badge} &bull; ${formatTimecode(ch.startTime)}</span>
          <span class="story-swatch" style="background:${ch.clayColor}"></span>
        </div>
        <div class="story-title">${ch.title}</div>
        <div class="story-note">${ch.directorNote}</div>
      `;
      card.addEventListener('click', () => {
        this.jumpToChapter(ch.index);
        this.toggleModal('storyboard', false);
      });
      this.dom.storyboardGrid.appendChild(card);
      return card;
    });

    // Populate Clay Theme Swatches
    this.themeButtons = {};
    Object.entries(CLAY_THEMES).forEach(([key, theme]) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `swatch-btn ${key === this.activeThemeKey ? 'is-active' : ''}`;
      btn.innerHTML = `
        <span class="swatch-dot" style="background:${theme.swatch}"></span>
        <span>${theme.label.split(' ')[1] || theme.label}</span>
      `;
      btn.addEventListener('click', () => this.setClayTheme(key));
      this.dom.themeSwatches.appendChild(btn);
      this.themeButtons[key] = btn;
    });

    if (this.ai.apiKey) {
      this.dom.inputGeminiKey.value = this.ai.apiKey;
    }
    this.resetAIConversation();

    // Populate Manual Morph Selectors & Film Atlas Scene Dossier Cards
    CHAPTERS.forEach((ch) => {
      const optA = document.createElement('option');
      optA.value = String(ch.index);
      optA.textContent = ch.shortLabel;
      this.dom.selectMorphFrom.appendChild(optA);

      const optB = document.createElement('option');
      optB.value = String(ch.index);
      optB.textContent = ch.shortLabel;
      this.dom.selectMorphTo.appendChild(optB);
    });
    this.dom.selectMorphFrom.value = '0';
    this.dom.selectMorphTo.value = '1';

    this.atlasCards = FILM_KNOWLEDGE.sceneDetails.map((detail) => {
      const ch = CHAPTERS[detail.index];
      const chord = MODE_CHORDS[ch.audioMode] || [];
      const card = document.createElement('div');
      card.className = 'atlas-scene-card';
      card.innerHTML = `
        <div class="story-top">
          <span>${detail.badge} &bull; ${detail.timeRange}</span>
          <div class="atlas-swatches">
            <span class="atlas-dot" title="Clay" style="background:${ch.clayColor}"></span>
            <span class="atlas-dot" title="Key" style="background:${ch.keyColor}"></span>
            <span class="atlas-dot" title="Fill" style="background:${ch.fillColor}"></span>
            <span class="atlas-dot" title="Rim" style="background:${ch.rimColor}"></span>
          </div>
        </div>
        <div class="story-title">${detail.title}</div>
        <p class="story-note">${detail.symbolism}</p>
        <div class="atlas-meta-row">
          <span class="atlas-tag">FOV ${ch.fov}&deg;</span>
          <span class="atlas-tag">Cam [${ch.cameraPos.join(', ')}]</span>
          <span class="atlas-tag">${chord.map((n) => Math.round(n)).join('/')} Hz</span>
        </div>
      `;
      card.addEventListener('click', () => {
        this.jumpToChapter(detail.index);
        this.toggleModal('atlas', false);
      });
      this.dom.atlasScenesList.appendChild(card);
      return card;
    });
  }

  bindEvents() {
    window.addEventListener('resize', () => this.onResize());

    this.dom.btnStartSound.addEventListener('click', () => this.beginFilm(true));
    this.dom.btnStartSilent.addEventListener('click', () => this.beginFilm(false));

    this.dom.btnPlayPause.addEventListener('click', () => this.togglePlay());
    this.dom.btnPrev.addEventListener('click', () => {
      const { index } = getChapterAtTime(this.filmTime);
      this.jumpToChapter(Math.max(0, index - 1));
    });
    this.dom.btnNext.addEventListener('click', () => {
      const { index } = getChapterAtTime(this.filmTime);
      this.jumpToChapter(Math.min(CHAPTERS.length - 1, index + 1));
    });
    this.dom.btnLoopScene.addEventListener('click', () => this.toggleLoopScene());

    this.dom.btnCadence.addEventListener('click', () => this.cycleCadence());
    this.dom.btnAudio.addEventListener('click', () => this.toggleAudio());
    this.dom.btnSubtitles.addEventListener('click', () => this.toggleSubtitles());
    this.dom.btnCleanView.addEventListener('click', () => this.toggleCleanView());
    this.dom.btnExitClean.addEventListener('click', () => this.toggleCleanView(false));
    this.dom.btnSnapshot.addEventListener('click', () => this.captureFrame());
    this.dom.btnFullscreen.addEventListener('click', () => this.toggleFullscreen());

    this.dom.btnStoryboard.addEventListener('click', () => this.toggleModal('storyboard'));
    this.dom.btnCloseStoryboard.addEventListener('click', () => this.toggleModal('storyboard', false));
    this.dom.storyboardModal.addEventListener('click', (e) => {
      if (e.target === this.dom.storyboardModal) this.toggleModal('storyboard', false);
    });

    this.dom.btnAtlas.addEventListener('click', () => this.toggleModal('atlas'));
    this.dom.btnCloseAtlas.addEventListener('click', () => this.toggleModal('atlas', false));
    this.dom.atlasModal.addEventListener('click', (e) => {
      if (e.target === this.dom.atlasModal) this.toggleModal('atlas', false);
    });
    this.dom.btnExportJson.addEventListener('click', () => this.exportFilmJSON());

    this.dom.btnStudio.addEventListener('click', () => this.toggleStudio());
    this.dom.btnCloseStudio.addEventListener('click', () => this.toggleStudio(false));
    this.dom.studioTabs.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => this.switchStudioTab(btn.dataset.tab));
    });

    // Sculpt & Morph Controls
    this.dom.sculptModeButtons.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => this.setSculptMode(btn.dataset.sculpt));
    });
    this.dom.sliderRoughness.addEventListener('input', (e) => {
      const val = parseFloat(e.target.value);
      this.dom.roughnessVal.textContent = val.toFixed(2);
      for (const mat of this.sculptures.clayMaterials) {
        mat.roughness = val;
      }
    });
    this.dom.sliderBump.addEventListener('input', (e) => {
      const val = parseFloat(e.target.value);
      this.dom.bumpVal.textContent = val.toFixed(3);
      for (const mat of this.sculptures.clayMaterials) {
        mat.bumpScale = val;
      }
    });
    this.dom.btnRestoreClay.addEventListener('click', () => this.restoreOriginalClay());
    this.dom.chkWireframe.addEventListener('change', (e) => this.setWireframeMode(e.target.checked));

    this.dom.chkManualMorph.addEventListener('change', (e) => {
      this.manualMorphEnabled = e.target.checked;
      if (this.manualMorphEnabled) {
        this.isPlaying = false;
        this.updatePlayButtonUI();
      }
      this.applyFilmState(this.filmTime);
    });
    this.dom.selectMorphFrom.addEventListener('change', (e) => {
      this.morphFromIdx = parseInt(e.target.value, 10);
      this.applyFilmState(this.filmTime);
    });
    this.dom.selectMorphTo.addEventListener('change', (e) => {
      this.morphToIdx = parseInt(e.target.value, 10);
      this.applyFilmState(this.filmTime);
    });
    this.dom.sliderManualMorph.addEventListener('input', (e) => {
      this.manualMorphProgress = parseFloat(e.target.value);
      this.dom.manualMorphVal.textContent = `${Math.round(this.manualMorphProgress * 100)}%`;
      if (!this.manualMorphEnabled) {
        this.manualMorphEnabled = true;
        this.dom.chkManualMorph.checked = true;
      }
      this.applyFilmState(this.filmTime);
    });

    // Optics & Recording Controls
    this.dom.sliderChromatic.addEventListener('input', (e) => {
      this.chromaticScale = parseFloat(e.target.value);
      this.dom.chromaticVal.textContent = this.chromaticScale.toFixed(1);
    });
    this.dom.sliderDof.addEventListener('input', (e) => {
      this.dofScale = parseFloat(e.target.value);
      this.dom.dofVal.textContent = `${this.dofScale.toFixed(1)}×`;
    });
    this.dom.sliderGrain.addEventListener('input', (e) => {
      this.grainScale = parseFloat(e.target.value);
      this.dom.grainVal.textContent = this.grainScale.toFixed(3);
      this.gradePass.uniforms.uGrain.value = this.grainScale;
    });
    this.dom.selectLut.addEventListener('change', (e) => {
      this.setLutPreset(e.target.value);
    });
    this.dom.selectCameraPreset.addEventListener('change', (e) => {
      this.setCameraPreset(e.target.value);
    });
    this.dom.selectQuality.addEventListener('change', (e) => {
      this.setRenderQuality(parseFloat(e.target.value));
    });
    this.dom.btnPosterStudio.addEventListener('click', () => this.createPoster());
    this.dom.btnRecordClip.addEventListener('click', () => {
      if (this.recorder.isRecording) this.stopRecordingClip();
      else this.startRecordingClip();
    });

    // Side AI Companion Events
    this.dom.btnAi.addEventListener('click', () => this.toggleAIPanel());
    this.dom.btnCloseAi.addEventListener('click', () => this.toggleAIPanel(false));
    this.dom.btnAiClear.addEventListener('click', () => this.resetAIConversation());
    this.dom.btnAiSettings.addEventListener('click', () => {
      this.dom.aiSettingsBox.classList.toggle('is-hidden');
    });
    this.dom.btnSaveKey.addEventListener('click', () => {
      this.ai.setApiKey(this.dom.inputGeminiKey.value);
      this.updateAIModeBadge();
      this.showToast(this.ai.apiKey ? 'Gemini key saved locally' : 'Gemini key cleared');
    });
    this.dom.chkExternalLlm.addEventListener('change', (e) => {
      this.ai.useExternalLLM = e.target.checked;
      this.updateAIModeBadge();
    });
    this.dom.aiSuggestions.querySelectorAll('.ai-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        const q = chip.dataset.q;
        if (q) this.submitAIQuestion(q);
      });
    });
    this.dom.aiForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const q = this.dom.aiInput.value.trim();
      if (!q) return;
      this.dom.aiInput.value = '';
      this.submitAIQuestion(q);
    });

    this.dom.btnHelp.addEventListener('click', () => this.toggleModal('help'));
    this.dom.btnCloseHelp.addEventListener('click', () => this.toggleModal('help', false));
    this.dom.helpModal.addEventListener('click', (e) => {
      if (e.target === this.dom.helpModal) this.toggleModal('help', false);
    });

    // Studio Controls
    this.dom.speedButtons.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.playbackSpeed = parseFloat(btn.dataset.speed);
        this.dom.speedButtons.querySelectorAll('.seg-btn').forEach((b) =>
          b.classList.toggle('is-active', b === btn)
        );
      });
    });

    this.dom.sliderBloom.addEventListener('input', (e) => {
      this.bloomMultiplier = parseFloat(e.target.value);
      this.dom.bloomVal.textContent = `${this.bloomMultiplier.toFixed(2).replace(/\.00$/, '.0')}×`;
      this.applyFilmState(this.filmTime);
    });

    this.dom.sliderVolume.addEventListener('input', (e) => {
      const vol = parseFloat(e.target.value);
      this.audio.setVolume(vol);
      this.dom.volumeVal.textContent = `${Math.round(vol * 100)}%`;
    });

    this.dom.chkVolumetric.addEventListener('change', (e) => {
      this.volumetricEnabled = e.target.checked;
      this.sculptures.volumetricBeam.mesh.visible = this.volumetricEnabled;
    });

    this.dom.chkShadows.addEventListener('change', (e) => {
      this.shadowsEnabled = e.target.checked;
      this.renderer.shadowMap.enabled = this.shadowsEnabled;
      this.keyLight.castShadow = this.shadowsEnabled;
    });

    this.dom.chkTurntable.addEventListener('change', (e) => {
      this.setTurntableEnabled(e.target.checked);
    });

    this.dom.captionModeButtons.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => this.setCaptionMode(btn.dataset.caption));
    });

    this.dom.harmonicPad.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const deg = parseInt(btn.dataset.note, 10);
        const hz = this.audio.playHarmonicNote(deg);
        this.updateAudioUI(true);
        this.touchStrength = 0.85;
        this.showToast(`Chime: ${hz} Hz`);
      });
    });

    this.dom.chkAutoorbit.addEventListener('change', (e) => {
      this.autoOrbitEnabled = e.target.checked;
    });

    this.dom.chkNarration.addEventListener('change', (e) => {
      this.audio.setNarrationEnabled(e.target.checked);
      if (e.target.checked) {
        const { chapter, index } = getChapterAtTime(this.filmTime);
        this.audio.speakChapterSubtitle(index, chapter.subtitle);
      }
    });

    this.dom.btnResetCamera.addEventListener('click', () => {
      this.targetPointerOffset.set(0, 0);
      this.pointerOffset.set(0, 0);
      this.showToast('Camera angle reset');
    });

    this.dom.btnReplay.addEventListener('click', () => {
      this.dom.endingOverlay.classList.add('is-hidden');
      this.filmTime = 0;
      this.isPlaying = true;
      this.updatePlayButtonUI();
    });

    this.dom.btnEndingPoster.addEventListener('click', () => this.createPoster());

    this.dom.btnExploreStar.addEventListener('click', () => {
      this.dom.endingOverlay.classList.add('is-hidden');
      this.isPlaying = false;
      this.updatePlayButtonUI();
    });

    // Timeline scrubbing
    let scrubbing = false;
    const scrubToEvent = (e) => {
      const rect = this.dom.timelineTrack.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      this.filmTime = ratio * TOTAL_DURATION;
      if (this.filmTime < TOTAL_DURATION - 0.5) {
        this.dom.endingOverlay.classList.add('is-hidden');
      }
      this.applyFilmState(this.filmTime);
    };

    this.dom.timelineTrack.addEventListener('pointerdown', (e) => {
      scrubbing = true;
      scrubToEvent(e);
    });
    window.addEventListener('pointermove', (e) => {
      if (scrubbing) scrubToEvent(e);
    });
    window.addEventListener('pointerup', () => {
      scrubbing = false;
    });

    // Interactive Clay Touch Raycasting + Orbit Drag
    const canvas = this.renderer.domElement;
    canvas.addEventListener('dblclick', () => {
      if (this.isStarted) this.toggleCleanView();
    });
    canvas.addEventListener('pointerdown', (e) => {
      this.isDragging = true;
      this.lastPointer.set(e.clientX, e.clientY);
      this.triggerClayTouch(e.clientX, e.clientY, true);
    });

    window.addEventListener('pointermove', (e) => {
      this.pointerNDC.set(
        (e.clientX / window.innerWidth) * 2 - 1,
        -(e.clientY / window.innerHeight) * 2 + 1
      );
      if (this.isDragging) {
        const dx = (e.clientX - this.lastPointer.x) / window.innerWidth;
        const dy = (e.clientY - this.lastPointer.y) / window.innerHeight;
        this.targetPointerOffset.x = THREE.MathUtils.clamp(
          this.targetPointerOffset.x - dx * 2.5,
          -1.6,
          1.6
        );
        this.targetPointerOffset.y = THREE.MathUtils.clamp(
          this.targetPointerOffset.y + dy * 1.6,
          -1.0,
          1.0
        );
        this.lastPointer.set(e.clientX, e.clientY);
      } else if (this.isStarted) {
        const nx = (e.clientX / window.innerWidth - 0.5) * 0.45;
        const ny = (e.clientY / window.innerHeight - 0.5) * 0.3;
        this.targetPointerOffset.x = THREE.MathUtils.lerp(this.targetPointerOffset.x, nx, 0.14);
        this.targetPointerOffset.y = THREE.MathUtils.lerp(this.targetPointerOffset.y, -ny, 0.14);
        this.triggerClayTouch(e.clientX, e.clientY, false);
      }
    });

    window.addEventListener('pointerup', () => {
      this.isDragging = false;
    });

    window.addEventListener(
      'wheel',
      (e) => {
        if (!this.isStarted) return;
        this.filmTime = THREE.MathUtils.clamp(
          this.filmTime + e.deltaY * 0.012,
          0,
          TOTAL_DURATION
        );
        if (this.filmTime < TOTAL_DURATION - 0.4) {
          this.dom.endingOverlay.classList.add('is-hidden');
        }
        this.applyFilmState(this.filmTime);
      },
      { passive: true }
    );

    // Keyboard Shortcuts (ignored while typing inside inputs)
    window.addEventListener('keydown', (e) => {
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') {
        if (e.code === 'Escape') {
          e.target.blur();
        }
        return;
      }
      if (!this.isStarted) {
        if (e.code === 'Space' || e.code === 'Enter') {
          this.beginFilm(true);
        }
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        this.togglePlay();
      } else if (e.code === 'ArrowRight') {
        const { index } = getChapterAtTime(this.filmTime);
        this.jumpToChapter(Math.min(CHAPTERS.length - 1, index + 1));
      } else if (e.code === 'ArrowLeft') {
        const { index } = getChapterAtTime(this.filmTime);
        this.jumpToChapter(Math.max(0, index - 1));
      } else if (e.key >= '1' && e.key <= '9') {
        this.jumpToChapter(parseInt(e.key, 10) - 1);
      } else if (e.key.toLowerCase() === 'a') {
        this.toggleAIPanel();
      } else if (e.key.toLowerCase() === 's') {
        this.toggleModal('storyboard');
      } else if (e.key.toLowerCase() === 'i') {
        this.toggleModal('atlas');
      } else if (e.key.toLowerCase() === 'd') {
        this.toggleStudio();
      } else if (e.key.toLowerCase() === 'r') {
        if (this.recorder.isRecording) this.stopRecordingClip();
        else this.startRecordingClip();
      } else if (e.key.toLowerCase() === 'l') {
        this.toggleLoopScene();
      } else if (e.key.toLowerCase() === 'p') {
        this.captureFrame();
      } else if (e.key.toLowerCase() === 'm') {
        this.toggleAudio();
      } else if (e.key.toLowerCase() === 'c') {
        this.toggleSubtitles();
      } else if (e.key.toLowerCase() === 'v') {
        this.toggleCleanView();
      } else if (e.key.toLowerCase() === 'f') {
        this.toggleFullscreen();
      } else if (e.key === '?' || e.key.toLowerCase() === 'h') {
        this.toggleModal('help');
      } else if (e.code === 'Escape') {
        if (this.cleanViewEnabled) this.toggleCleanView(false);
        this.toggleAIPanel(false);
        this.toggleModal('storyboard', false);
        this.toggleModal('atlas', false);
        this.toggleModal('help', false);
        this.toggleStudio(false);
      }
    });
  }

  triggerClayTouch(clientX, clientY, isClick) {
    const { index } = getChapterAtTime(this.filmTime);
    const activeIdx = this.manualMorphEnabled ? this.morphFromIdx : index;
    const activeGroup = this.sculptures.groups[activeIdx];
    if (!activeGroup || !activeGroup.visible) return;

    this.pointerNDC.set(
      (clientX / window.innerWidth) * 2 - 1,
      -(clientY / window.innerHeight) * 2 + 1
    );
    this.raycaster.setFromCamera(this.pointerNDC, this.camera);
    const hits = this.raycaster.intersectObject(activeGroup, true);
    const validHit = hits.find((h) => h.object.isMesh && !h.object.userData.skipSample);
    if (validHit) {
      this.touchPos.copy(validHit.point);
      this.touchStrength = isClick ? 1.15 : Math.max(this.touchStrength, 0.55);

      if (this.sculptMode !== 'off' && (isClick || this.isDragging)) {
        const delta = this.sculptMode === 'push' ? 0.065 : -0.065;
        this.sculptures.sculptAtWorldPoint(validHit.object, validHit.point, 0.42, delta);
      }
      if (isClick) {
        this.audio.playTouchChime();
      }
    }
  }

  setClayTheme(themeKey) {
    const theme = CLAY_THEMES[themeKey];
    if (!theme) return;
    this.activeThemeKey = themeKey;
    const themeTarget = new THREE.Color(theme.swatch);
    const accent = new THREE.Color(theme.accent);

    for (const mat of this.sculptures.clayMaterials) {
      if (themeKey === 'terracotta') {
        mat.color.copy(mat.userData.baseColor);
      } else {
        // Preserve light/dark contrast of each clay piece while shifting hue to the theme
        const lum =
          mat.userData.baseColor.r * 0.299 +
          mat.userData.baseColor.g * 0.587 +
          mat.userData.baseColor.b * 0.114;
        const shaded = themeTarget.clone().multiplyScalar(0.65 + lum * 0.65);
        mat.color.copy(mat.userData.baseColor).lerp(shaded, 0.85);
      }
      mat.userData.uRimColor.value.copy(accent);
    }

    Object.entries(this.themeButtons).forEach(([k, btn]) => {
      btn.classList.toggle('is-active', k === themeKey);
    });
    this.showToast(`Palette: ${theme.label}`);
  }

  cycleCadence() {
    this.cadenceIndex = (this.cadenceIndex + 1) % this.cadenceOptions.length;
    this.dom.cadenceValue.textContent = `${this.cadenceOptions[this.cadenceIndex]} FPS`;
  }

  toggleAudio() {
    const next = !this.audio.enabled;
    this.audio.setEnabled(next);
    this.updateAudioUI(next);
  }

  toggleSubtitles() {
    this.subtitlesEnabled = !this.subtitlesEnabled;
    this.dom.btnSubtitles.classList.toggle('is-active', this.subtitlesEnabled);
    this.dom.subtitleBox.classList.toggle('is-hidden', !this.subtitlesEnabled);
  }

  toggleCleanView(force) {
    this.cleanViewEnabled = typeof force === 'boolean' ? force : !this.cleanViewEnabled;
    const hide = this.cleanViewEnabled;
    this.dom.topHud.classList.toggle('is-hidden', hide);
    this.dom.bottomHud.classList.toggle('is-hidden', hide);
    this.dom.narrativeOverlay.classList.toggle('is-hidden', hide);
    this.dom.btnExitClean.classList.toggle('is-hidden', !hide);
    if (hide) {
      this.toggleAIPanel(false);
      this.toggleStudio(false);
    }
  }

  toggleStudio(force, tabName) {
    const willOpen =
      typeof force === 'boolean' ? force : this.dom.studioPanel.classList.contains('is-hidden');
    this.dom.studioPanel.classList.toggle('is-hidden', !willOpen);
    this.dom.btnStudio.classList.toggle('is-active', willOpen);
    this.dom.narrativeOverlay.classList.toggle('has-studio-panel', willOpen);
    if (tabName) this.switchStudioTab(tabName);
  }

  switchStudioTab(tabName) {
    this.dom.studioTabs.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.tab === tabName);
    });
    this.dom.studioPanel.querySelectorAll('.studio-tab-body').forEach((panel) => {
      panel.classList.toggle('is-hidden', panel.dataset.tabPanel !== tabName);
    });
  }

  setSculptMode(mode) {
    this.sculptMode = mode;
    this.dom.sculptModeButtons.querySelectorAll('.seg-btn').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.sculpt === mode);
    });
    if (mode !== 'off') {
      this.showToast(`Sculpt Brush: ${mode === 'push' ? 'Push Out' : 'Pinch In'}`);
    }
  }

  restoreOriginalClay() {
    this.sculptures.restoreAllSculptedClay();
    this.showToast('Restored original sculpted clay');
  }

  setCameraPreset(preset) {
    this.cameraPreset = preset;
    if (this.dom.selectCameraPreset) {
      this.dom.selectCameraPreset.value = preset;
    }
    const labels = {
      standard: 'Director Cut',
      macro: 'Macro Clay Close-Up',
      wide: 'Epic Wide Angle',
      overhead: 'Top Crane Overhead',
    };
    this.showToast(`Camera: ${labels[preset] || preset}`);
  }

  setRenderQuality(scale) {
    this.maxPixelRatio = Math.max(0.75, Math.min(2.0, scale));
    const pr = Math.min(window.devicePixelRatio || 1, this.maxPixelRatio);
    this.renderer.setPixelRatio(pr);
    this.morphSystem.material.uniforms.uPixelRatio.value = pr;
    this.showToast(`Render Scale: ${scale}×`);
  }

  setLutPreset(key) {
    const preset = LUT_PRESETS[key];
    if (!preset) return;
    this.lutMode = key;
    this.gradePass.uniforms.uLutMode.value = preset.id;
    if (this.dom.selectLut) this.dom.selectLut.value = key;
    this.showToast(`LUT: ${preset.label}`);
  }

  setTurntableEnabled(enabled) {
    this.turntableEnabled = Boolean(enabled);
    this.sculptures.turntableGroup.visible = this.turntableEnabled;
    if (this.dom.chkTurntable) this.dom.chkTurntable.checked = this.turntableEnabled;
    this.showToast(this.turntableEnabled ? 'Clay Turntable On' : 'Clay Turntable Off');
  }

  setWireframeMode(enabled) {
    this.wireframeEnabled = Boolean(enabled);
    this.sculptures.setWireframe(this.wireframeEnabled);
    if (this.dom.chkWireframe) this.dom.chkWireframe.checked = this.wireframeEnabled;
    this.showToast(this.wireframeEnabled ? 'Wireframe Topology On' : 'Wireframe Topology Off');
  }

  setCaptionMode(mode) {
    if (!['poetic', 'commentary', 'haiku'].includes(mode)) return;
    this.captionMode = mode;
    this.dom.captionModeButtons?.querySelectorAll('.seg-btn').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.caption === mode);
    });
    this.applyFilmState(this.filmTime);
    this.showToast(`Captions: ${mode.charAt(0).toUpperCase() + mode.slice(1)}`);
  }

  toggleLoopScene(force) {
    this.loopSceneEnabled = typeof force === 'boolean' ? force : !this.loopSceneEnabled;
    this.dom.btnLoopScene?.classList.toggle('is-active', this.loopSceneEnabled);
    this.showToast(this.loopSceneEnabled ? 'Looping Current Scene' : 'Scene Loop Off');
  }

  createPoster() {
    this.composer.render();
    const { chapter } = getChapterAtTime(this.filmTime);
    const dataUrl = generateFilmPoster(this.renderer.domElement, chapter);
    this.showToast(`Poster Saved: ${chapter.title}`);
    return dataUrl;
  }

  enableManualMorph(fromIdx, toIdx, progress = 0.5) {
    this.manualMorphEnabled = true;
    this.morphFromIdx = fromIdx;
    this.morphToIdx = toIdx;
    this.manualMorphProgress = progress;
    this.isPlaying = false;
    this.updatePlayButtonUI();
    this.dom.chkManualMorph.checked = true;
    this.dom.selectMorphFrom.value = String(fromIdx);
    this.dom.selectMorphTo.value = String(toIdx);
    this.dom.sliderManualMorph.value = String(progress);
    this.dom.manualMorphVal.textContent = `${Math.round(progress * 100)}%`;
    this.applyFilmState(this.filmTime);
  }

  startRecordingClip() {
    if (!this.recorder.isSupported()) {
      this.showToast('WebM recording unsupported in this browser');
      return false;
    }
    if (this.recorder.start()) {
      this.dom.recBadge.classList.remove('is-hidden');
      this.dom.btnRecordClip.textContent = '■ Stop & Save .webm';
      this.showToast('Recording started...');
      return true;
    }
    return false;
  }

  stopRecordingClip() {
    if (this.recorder.stop()) {
      this.dom.recBadge.classList.add('is-hidden');
      this.dom.btnRecordClip.textContent = '● Start Recording (R)';
      this.showToast('Saved WebM film clip');
      return true;
    }
    return false;
  }

  exportFilmJSON() {
    const payload = {
      title: FILM_KNOWLEDGE.overview.title,
      runtimeSeconds: TOTAL_DURATION,
      endingMessage: FILM_KNOWLEDGE.overview.endingMessage,
      palette: FILM_KNOWLEDGE.overview.colorPalette,
      chapters: FILM_KNOWLEDGE.sceneDetails.map((d) => {
        const ch = CHAPTERS[d.index];
        return {
          ...d,
          cameraPos: ch.cameraPos,
          cameraTarget: ch.cameraTarget,
          fov: ch.fov,
          colors: {
            bg: ch.bgColor,
            clay: ch.clayColor,
            key: ch.keyColor,
            fill: ch.fillColor,
            rim: ch.rimColor,
          },
          audioChordHz: MODE_CHORDS[ch.audioMode],
        };
      }),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'the-last-thought-film-dossier.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2500);
    this.showToast('Exported Film Dossier JSON');
    return payload;
  }

  toggleAIPanel(force) {
    const willOpen =
      typeof force === 'boolean' ? force : this.dom.aiPanel.classList.contains('is-hidden');
    this.dom.aiPanel.classList.toggle('is-hidden', !willOpen);
    this.dom.btnAi.classList.toggle('is-active', willOpen);
    this.dom.narrativeOverlay.classList.toggle('has-ai-panel', willOpen);
    if (willOpen) {
      setTimeout(() => this.dom.aiInput.focus(), 50);
    }
  }

  updateAIModeBadge() {
    const live = this.ai.useExternalLLM && Boolean(this.ai.apiKey);
    this.dom.aiModeBadge.textContent = live ? 'Gemini Live' : 'Local AI';
  }

  resetAIConversation() {
    if (!this.dom?.aiMessages) return;
    this.dom.aiMessages.innerHTML = '';
    this.appendAIMessage({
      role: 'bot',
      text: `Welcome! I am the **The Last Thought AI Guide**.\n\nAsk me anything about any of the 9 scenes, their symbolism, the procedural clay & particle shaders, the Web Audio score, or give live commands like *"Take me to Scene 5: Love"* or *"Switch to Cosmic Amethyst"*.`,
      relatedScenes: [0],
    });
  }

  appendAIMessage({ role, text, relatedScenes = [] }) {
    const msg = document.createElement('div');
    msg.className = `ai-msg ${role === 'user' ? 'ai-msg-user' : 'ai-msg-bot'}`;

    if (role === 'user') {
      msg.textContent = text;
    } else {
      const body = document.createElement('div');
      body.innerHTML = formatAIMarkdown(text);
      msg.appendChild(body);

      const footer = document.createElement('div');
      footer.className = 'ai-msg-footer';

      relatedScenes.slice(0, 4).forEach((sceneIdx) => {
        const ch = CHAPTERS[sceneIdx];
        if (!ch) return;
        const jumpBtn = document.createElement('button');
        jumpBtn.type = 'button';
        jumpBtn.className = 'ai-jump-pill';
        jumpBtn.textContent = `Go to ${ch.shortLabel}`;
        jumpBtn.addEventListener('click', () => this.jumpToChapter(sceneIdx));
        footer.appendChild(jumpBtn);
      });

      const speakBtn = document.createElement('button');
      speakBtn.type = 'button';
      speakBtn.className = 'ai-speak-btn';
      speakBtn.title = 'Read response aloud';
      speakBtn.textContent = '🔊 Read';
      speakBtn.addEventListener('click', () => {
        if ('speechSynthesis' in window) {
          try {
            window.speechSynthesis.cancel();
            const plain = text.replace(/[*`#]/g, '');
            const u = new SpeechSynthesisUtterance(plain);
            u.rate = 0.95;
            window.speechSynthesis.speak(u);
          } catch {}
        }
      });
      footer.appendChild(speakBtn);
      msg.appendChild(footer);
    }

    this.dom.aiMessages.appendChild(msg);
    this.dom.aiMessages.scrollTop = this.dom.aiMessages.scrollHeight;
  }

  async submitAIQuestion(question) {
    this.appendAIMessage({ role: 'user', text: question });
    const { index } = getChapterAtTime(this.filmTime);
    const reply = await this.ai.ask(question, index);
    this.appendAIMessage({
      role: 'bot',
      text: reply.text,
      relatedScenes: reply.relatedScenes,
    });
    return reply;
  }

  toggleModal(type, force) {
    const modal =
      type === 'storyboard'
        ? this.dom.storyboardModal
        : type === 'atlas'
          ? this.dom.atlasModal
          : this.dom.helpModal;
    const btn =
      type === 'storyboard'
        ? this.dom.btnStoryboard
        : type === 'atlas'
          ? this.dom.btnAtlas
          : this.dom.btnHelp;
    const willOpen = typeof force === 'boolean' ? force : modal.classList.contains('is-hidden');
    modal.classList.toggle('is-hidden', !willOpen);
    if (btn) btn.classList.toggle('is-active', willOpen);
    if (type === 'atlas' && willOpen) {
      this.updateAtlasTelemetry();
    }
  }

  toggleFullscreen() {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }

  captureFrame() {
    this.composer.render();
    const dataUrl = this.renderer.domElement.toDataURL('image/png');
    const { index } = getChapterAtTime(this.filmTime);
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `the-last-thought-scene-${index}.png`;
    link.click();
    this.showToast(`Captured Scene ${index} PNG`);
    return dataUrl;
  }

  showToast(message) {
    if (!this.dom.toastBanner) return;
    this.dom.toastBanner.textContent = message;
    this.dom.toastBanner.classList.remove('is-hidden');
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.dom.toastBanner.classList.add('is-hidden');
    }, 2100);
  }

  beginFilm(withSound) {
    this.isStarted = true;
    this.isPlaying = true;
    this.dom.titleCurtain.classList.add('is-hidden');
    this.dom.topHud.classList.remove('is-hidden');
    this.dom.narrativeOverlay.classList.remove('is-hidden');
    this.dom.bottomHud.classList.remove('is-hidden');

    this.audio.setEnabled(withSound);
    this.updateAudioUI(withSound);
    this.updatePlayButtonUI();
  }

  togglePlay() {
    if (this.filmTime >= TOTAL_DURATION) {
      this.filmTime = 0;
      this.dom.endingOverlay.classList.add('is-hidden');
    }
    this.isPlaying = !this.isPlaying;
    this.updatePlayButtonUI();
  }

  jumpToChapter(index) {
    const ch = CHAPTERS[index];
    if (!ch) return;
    this.filmTime = ch.startTime + 0.05;
    this.dom.endingOverlay.classList.add('is-hidden');
    this.snapCameraNext = true;
    this.applyFilmState(this.filmTime);
  }

  updatePlayButtonUI() {
    this.dom.btnPlayPause.innerHTML = this.isPlaying ? '&#10074;&#10074;' : '&#9654;';
  }

  updateAudioUI(enabled) {
    this.dom.audioLabel.textContent = enabled ? 'Score On' : 'Score Off';
    this.dom.btnAudio.classList.toggle('is-active', enabled);
  }

  applyFilmState(timeSec) {
    const baseState = getChapterAtTime(timeSec);
    const index = this.manualMorphEnabled ? this.morphFromIdx : baseState.index;
    const nextIndex = this.manualMorphEnabled
      ? this.morphToIdx
      : Math.min(CHAPTERS.length - 1, index + 1);
    const chapter = CHAPTERS[index];
    const nextChapter = CHAPTERS[nextIndex];
    const localT = this.manualMorphEnabled ? 0.5 : baseState.localT;

    const transitionStart = 0.76;
    const isTransitioning = this.manualMorphEnabled || (index < CHAPTERS.length - 1 && localT > transitionStart);
    const morphProgress = this.manualMorphEnabled
      ? this.manualMorphProgress
      : isTransitioning
        ? THREE.MathUtils.smoothstep(localT, transitionStart, 1.0)
        : 0.0;

    // 1. Visibility & Clay Melt/Scale Morphing
    const uniqueGroups = new Set(this.sculptures.groups);
    for (const grp of uniqueGroups) {
      grp.visible = false;
      grp.scale.setScalar(1);
    }

    const activeGroup = this.sculptures.groups[index];
    activeGroup.visible = true;

    const entryScale = index === 0 ? 1.0 : THREE.MathUtils.smoothstep(localT, 0.0, 0.16);
    const exitScale = isTransitioning ? 1.0 - morphProgress * 0.65 : 1.0;

    if (index === 6 && isTransitioning) {
      activeGroup.scale.setScalar(1.0);
    } else {
      activeGroup.scale.setScalar(Math.max(0.08, entryScale * exitScale));
    }

    // Decay clay touch ripple smoothly
    this.touchStrength *= 0.92;
    const meltAmount =
      (index > 0 && localT < 0.16 ? 1.0 - localT / 0.16 : 0.0) +
      (isTransitioning ? morphProgress : 0.0);
    for (const mat of this.sculptures.clayMaterials) {
      mat.userData.uMelt.value = Math.min(1.0, meltAmount);
      mat.userData.uTouchPos.value.copy(this.touchPos);
      mat.userData.uTouchStrength.value = this.touchStrength;
    }

    // 2. GPU Particle Morph Cloud
    const targetPairIndex = isTransitioning ? nextIndex : index;
    this.morphSystem.setMorphPair(index, targetPairIndex);
    this.morphSystem.material.uniforms.uMorph.value = morphProgress;
    this.morphSystem.material.uniforms.uOpacity.value = isTransitioning
      ? 0.24 + Math.sin(morphProgress * Math.PI) * 0.42
      : index === 7
        ? 0.62
        : 0.14;
    this.morphSystem.material.uniforms.uVortex.value = index === 7 ? THREE.MathUtils.smoothstep(localT, 0.1, 0.9) : 0.0;
    this.morphSystem.material.uniforms.uTouchPos.value.copy(this.touchPos);
    this.morphSystem.material.uniforms.uTouchStrength.value = this.touchStrength;
    this.morphSystem.points.position.y = index === 8 ? activeGroup.position.y : 0;

    // Update Cinematic Grade Post-Processing
    if (this.gradePass) {
      this.gradePass.uniforms.uTime.value = this.elapsedVisual;
      const morphSpike = Math.sin(morphProgress * Math.PI) * 0.0028;
      this.gradePass.uniforms.uChromatic.value = this.chromaticScale * 0.001 + morphSpike;
      const sceneDof = index === 5 ? 0.0045 : index === 8 ? 0.0025 : 0.0012;
      this.gradePass.uniforms.uDofBlur.value = sceneDof * this.dofScale;
      this.gradePass.uniforms.uGrain.value = this.grainScale;
    }

    // 3. Background, Fog, Volumetric Shaft & Lighting
    const blendFactor = morphProgress * 0.85;
    const bgCol = new THREE.Color(chapter.bgColor).lerp(
      new THREE.Color(nextChapter.bgColor),
      blendFactor
    );
    this.scene.background.copy(bgCol);
    this.scene.fog.color.copy(bgCol);

    this.keyLight.color
      .set(chapter.keyColor)
      .lerp(new THREE.Color(nextChapter.keyColor), blendFactor);
    this.keyLight.intensity = THREE.MathUtils.lerp(
      chapter.keyIntensity,
      nextChapter.keyIntensity,
      blendFactor
    );

    this.fillLight.color
      .set(chapter.fillColor)
      .lerp(new THREE.Color(nextChapter.fillColor), blendFactor);
    this.fillLight.intensity = THREE.MathUtils.lerp(
      chapter.fillIntensity,
      nextChapter.fillIntensity,
      blendFactor
    );

    this.rimLight.color
      .set(chapter.rimColor)
      .lerp(new THREE.Color(nextChapter.rimColor), blendFactor);
    this.rimLight.intensity = THREE.MathUtils.lerp(
      chapter.rimIntensity,
      nextChapter.rimIntensity,
      blendFactor
    );

    this.sculptures.volumetricBeam.mat.uniforms.uColor.value.copy(this.keyLight.color);
    const audioBoost = this.audio.getAudioEnergy() * 0.12;
    this.sculptures.volumetricBeam.mat.uniforms.uIntensity.value =
      (index === 2 || index === 8 ? 0.08 : 0.16) + audioBoost;
    this.sculptures.volumetricBeam.mesh.visible = this.volumetricEnabled && index !== 2;

    this.bloomPass.strength =
      THREE.MathUtils.lerp(chapter.bloomStrength, nextChapter.bloomStrength, blendFactor) *
      this.bloomMultiplier;

    // 4. Camera Choreography + Optional Auto-Orbit + Cursor Parallax
    this.pointerOffset.lerp(this.targetPointerOffset, 0.08);
    const camPos = new THREE.Vector3(...chapter.cameraPos).lerp(
      new THREE.Vector3(...nextChapter.cameraPos),
      blendFactor
    );

    if (index === 1) {
      camPos.z -= localT * 0.75;
    } else if (index === 3) {
      const orbitA = localT * Math.PI * 1.1;
      camPos.x = Math.sin(orbitA) * 4.3;
      camPos.z = Math.cos(orbitA) * 4.3;
    } else if (index === 6) {
      const sweep = -0.55 + localT * 1.1;
      camPos.x = Math.sin(sweep) * 8.6;
      camPos.z = Math.cos(sweep) * 8.6;
      camPos.y = 3.1 + localT * 1.1;
    } else if (index === 8) {
      camPos.y = 0.1 + localT * 0.65;
      camPos.z = 4.6 + localT * 1.8;
    }

    if (this.autoOrbitEnabled && !this.reducedMotion) {
      const orbitAngle = this.elapsedVisual * 0.35;
      const r = Math.hypot(camPos.x, camPos.z);
      camPos.x = Math.sin(orbitAngle) * r;
      camPos.z = Math.cos(orbitAngle) * r;
    }

    if (this.cameraPreset === 'macro') {
      camPos.multiplyScalar(0.72);
    } else if (this.cameraPreset === 'wide') {
      camPos.multiplyScalar(1.32);
    } else if (this.cameraPreset === 'overhead') {
      camPos.y += 3.2;
      camPos.z *= 0.65;
    }

    camPos.x += this.pointerOffset.x;
    camPos.y += this.pointerOffset.y * 0.6;
    if (this.snapCameraNext) {
      this.camera.position.copy(camPos);
    } else {
      this.camera.position.lerp(camPos, 0.12);
    }

    // Prevent camera chord interpolation from ever cutting inside the hero sculpture
    const minRadius = Math.max(3.2, Math.hypot(camPos.x, camPos.z) * 0.72);
    const curRadius = Math.hypot(this.camera.position.x, this.camera.position.z);
    if (curRadius > 0.001 && curRadius < minRadius) {
      const push = minRadius / curRadius;
      this.camera.position.x *= push;
      this.camera.position.z *= push;
    }

    const lookTarget = new THREE.Vector3(...chapter.cameraTarget).lerp(
      new THREE.Vector3(...nextChapter.cameraTarget),
      blendFactor
    );
    if (this.snapCameraNext) {
      this.cameraLookTarget.copy(lookTarget);
      this.snapCameraNext = false;
    } else {
      this.cameraLookTarget.lerp(lookTarget, 0.12);
    }
    this.camera.lookAt(this.cameraLookTarget);

    const targetFov = THREE.MathUtils.lerp(chapter.fov, nextChapter.fov, blendFactor) +
      (this.cameraPreset === 'wide' ? 8 : this.cameraPreset === 'macro' ? -6 : 0);
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, 0.1);
      this.camera.updateProjectionMatrix();
    }

    if (this.lastUrlScene !== index && this.isStarted) {
      this.lastUrlScene = index;
      try {
        const url = new URL(window.location.href);
        url.searchParams.set('scene', String(index));
        window.history.replaceState(null, '', url.toString());
      } catch {}
    }

    // 5. Update Sculpture & Particle internal animations
    const animState = this.sculptures.updateSceneAnimations(index, localT, this.elapsedVisual);
    if (animState?.seasonTint && index === 4) {
      this.rimLight.color.lerp(animState.seasonTint, 0.72);
    }
    this.morphSystem.material.uniforms.uTime.value = this.elapsedVisual;

    // 6. Audio & Optional Voice Narration
    this.audio.setChapterMode(chapter.audioMode);
    if (this.isStarted) {
      this.audio.speakChapterSubtitle(index, chapter.subtitle);
    }

    // 7. Narrative, Storyboard & Timeline HUD
    this.dom.chapterNumber.textContent = chapter.badge;
    this.dom.chapterName.textContent = chapter.title;
    const captionText =
      this.captionMode === 'commentary'
        ? chapter.commentary
        : this.captionMode === 'haiku'
          ? chapter.haiku
          : chapter.subtitle;
    this.dom.subtitleText.textContent = captionText;
    if (this.dom.aiContextText) {
      this.dom.aiContextText.textContent = `Watching: ${chapter.badge} — ${chapter.title}`;
    }

    const pct = (timeSec / TOTAL_DURATION) * 100;
    this.dom.timelineFill.style.width = `${pct}%`;
    this.dom.timelineThumb.style.left = `${pct}%`;
    this.dom.timelineTrack.setAttribute('aria-valuenow', String(Math.round(pct)));
    this.dom.timeCurrent.textContent = formatTimecode(timeSec);

    this.chapterDotButtons.forEach((btn, i) => btn.classList.toggle('is-active', i === index));
    this.storyCards.forEach((card, i) => card.classList.toggle('is-active', i === index));
    if (this.atlasCards) {
      this.atlasCards.forEach((card, i) => card.classList.toggle('is-active', i === index));
    }

    if (timeSec >= TOTAL_DURATION - 0.25 && this.isStarted && !this.manualMorphEnabled) {
      this.dom.endingOverlay.classList.remove('is-hidden');
      this.isPlaying = false;
      this.updatePlayButtonUI();
    }
  }

  updateAtlasTelemetry() {
    if (!this.dom.atlasModal || this.dom.atlasModal.classList.contains('is-hidden')) return;
    const baseState = getChapterAtTime(this.filmTime);
    const activeIdx = this.manualMorphEnabled ? this.morphFromIdx : baseState.index;
    const chapter = CHAPTERS[activeIdx];
    const activeGroup = this.sculptures.groups[activeIdx];

    let meshCalls = 2; // bgStars + morphSystem
    let totalTris = 0;
    if (activeGroup) {
      activeGroup.traverse((obj) => {
        if (obj.isMesh && obj.visible && obj.geometry) {
          meshCalls += 1;
          const idxAttr = obj.geometry.index;
          const posAttr = obj.geometry.attributes.position;
          if (idxAttr) totalTris += idxAttr.count / 3;
          else if (posAttr) totalTris += posAttr.count / 3;
        }
      });
    }

    this.dom.telFps.textContent = String(this.measuredFps);
    this.dom.telCalls.textContent = String(meshCalls);
    this.dom.telTris.textContent = Math.round(totalTris).toLocaleString();
    const chord = MODE_CHORDS[chapter.audioMode] || [];
    this.dom.telChord.textContent = chord.map((f) => Math.round(f)).join(' / ');

    // Draw live audio spectrum bars
    const canvas = this.dom.atlasSpectrum;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const bins = this.audio.getSpectrumData();
    const barCount = 48;
    const gap = 4;
    const barW = (w - gap * (barCount - 1)) / barCount;

    for (let i = 0; i < barCount; i++) {
      const mag = bins ? bins[i % bins.length] / 255 : 0.14 + 0.1 * Math.sin(this.elapsedVisual * 4 + i * 0.4);
      const barH = Math.max(4, mag * (h - 6));
      const grad = ctx.createLinearGradient(0, h - barH, 0, h);
      grad.addColorStop(0, '#f5b855');
      grad.addColorStop(1, '#e87444');
      ctx.fillStyle = grad;
      ctx.fillRect(i * (barW + gap), h - barH, barW, barH);
    }
  }

  startRenderLoop() {
    const clock = new THREE.Clock();

    const tick = () => {
      this.rafId = requestAnimationFrame(tick);
      const dt = Math.min(0.1, clock.getDelta());

      this.fpsCounterFrames += 1;
      const nowMs = performance.now();
      if (nowMs - this.fpsLastCheck >= 500) {
        this.measuredFps = Math.round((this.fpsCounterFrames * 1000) / (nowMs - this.fpsLastCheck));
        this.fpsCounterFrames = 0;
        this.fpsLastCheck = nowMs;
      }

      if (this.recorder.isRecording) {
        this.dom.recTimer.textContent = `REC ${formatTimecode(this.recorder.getElapsedSeconds())}`;
      }

      const targetFps = this.cadenceOptions[this.cadenceIndex];
      const frameInterval = 1 / targetFps;
      this.stopMotionAccum += dt;

      if (targetFps === 60 || this.stopMotionAccum >= frameInterval) {
        const stepDt = targetFps === 60 ? dt : this.stopMotionAccum;
        this.stopMotionAccum = targetFps === 60 ? 0 : this.stopMotionAccum % frameInterval;

        this.elapsedVisual += stepDt * this.playbackSpeed;
        if (this.isPlaying && !this.manualMorphEnabled) {
          const prevState = getChapterAtTime(this.filmTime);
          this.filmTime = Math.min(TOTAL_DURATION, this.filmTime + stepDt * this.playbackSpeed);
          if (this.loopSceneEnabled && this.filmTime >= prevState.chapter.endTime - 0.15) {
            this.filmTime = prevState.chapter.startTime + 0.05;
          }
        }
        this.applyFilmState(this.filmTime);
      }

      this.composer.render();
      this.updateAtlasTelemetry();
    };

    tick();
  }

  onResize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.composer.setSize(width, height);
    const pr = Math.min(window.devicePixelRatio || 1, this.maxPixelRatio);
    this.renderer.setPixelRatio(pr);
    this.morphSystem.material.uniforms.uPixelRatio.value = pr;
    if (this.gradePass) {
      this.gradePass.uniforms.uResolution.value.set(width, height);
    }
  }

  dispose() {
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.audio.dispose();
    this.scene?.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m) => {
          Object.values(m).forEach((val) => {
            if (val && typeof val.dispose === 'function') val.dispose();
          });
          m.dispose();
        });
      }
    });
    this.renderer?.dispose();
  }
}
