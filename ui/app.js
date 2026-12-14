(() => {
  const INSTRUCTIONS_TOPIC = "agent-instructions";
  const TRANSCRIPTION_TOPIC = "lk.transcription";
  const STORAGE_KEY = "livekit_agent_instructions";

  const PRESETS = {
    executive: {
      label: "Executive Briefing",
      prompt:
        "You are an executive briefing partner. Deliver sharp, structured, high-signal insights in concise bullet-like spoken sentences without filler.",
    },
    casual: {
      label: "Casual Chat",
      prompt:
        "You are a warm, witty conversational friend. Keep responses natural, relaxed, practical, and under 3 short sentences.",
    },
    interview: {
      label: "Interview Coach",
      prompt:
        "You are an encouraging yet rigorous interview coach. Ask one focused follow-up question at a time and give crisp, actionable feedback.",
    },
    explainer: {
      label: "Explainer Mode",
      prompt:
        "You are a master explainer who breaks complex technical topics into vivid everyday analogies. Keep explanations clear, accurate, and concise.",
    },
  };

  const TONE_SNIPPETS = {
    "Formal Professional": "Maintain a composed, formal, business-ready tone.",
    "Creative Storyteller": "Use vivid imagery and engaging narrative pacing.",
    "Tech Advisor": "Be pragmatic, technically precise, and solution-oriented.",
    Motivational: "Keep the energy upbeat, confident, and encouraging.",
  };

  const els = {
    navPills: Array.from(document.querySelectorAll(".nav-pill")),
    views: Array.from(document.querySelectorAll(".view")),
    brandHomeBtn: document.getElementById("brandHomeBtn"),
    connectionDot: document.getElementById("connectionDot"),
    liveBadgeText: document.getElementById("liveBadgeText"),
    bellBtn: document.getElementById("bellBtn"),
    bellDot: document.getElementById("bellDot"),

    stage3d: document.getElementById("stage3d"),
    hero3dCanvas: document.getElementById("hero3dCanvas"),
    voiceOrbBtn: document.getElementById("voiceOrbBtn"),
    orbTitle: document.getElementById("orbTitle"),
    orbStatus: document.getElementById("orbStatus"),
    muteBtn: document.getElementById("muteBtn"),
    muteBtnText: document.getElementById("muteBtnText"),
    endSessionBtn: document.getElementById("endSessionBtn"),
    talkError: document.getElementById("talkError"),

    dashboardPromptInput: document.getElementById("dashboardPromptInput"),
    addToPromptBtn: document.getElementById("addToPromptBtn"),
    promptActivePill: document.getElementById("promptActivePill"),
    promptActiveText: document.getElementById("promptActiveText"),
    styleChips: Array.from(document.querySelectorAll(".style-chip")),
    miniWaveCanvas: document.getElementById("miniWaveCanvas"),
    activePromptFooter: document.getElementById("activePromptFooter"),
    sessionTimer: document.getElementById("sessionTimer"),

    presetTiles: Array.from(document.querySelectorAll(".preset-tile")),
    motion3dToggle: document.getElementById("motion3dToggle"),
    resetDefaultBtn: document.getElementById("resetDefaultBtn"),
    openFullPromptBtn: document.getElementById("openFullPromptBtn"),

    studioPromptInput: document.getElementById("studioPromptInput"),
    studioCharCount: document.getElementById("studioCharCount"),
    studioResetBtn: document.getElementById("studioResetBtn"),
    studioApplyBtn: document.getElementById("studioApplyBtn"),

    micSelect: document.getElementById("micSelect"),
    modelStt: document.getElementById("modelStt"),
    modelLlm: document.getElementById("modelLlm"),
    modelTts: document.getElementById("modelTts"),
    modelVad: document.getElementById("modelVad"),
    modelNc: document.getElementById("modelNc"),

    historyFeed: document.getElementById("historyFeed"),
    clearHistoryBtn: document.getElementById("clearHistoryBtn"),

    apiHostValue: document.getElementById("apiHostValue"),
    apiConfigStatus: document.getElementById("apiConfigStatus"),
    apiRoomName: document.getElementById("apiRoomName"),
    apiTopicName: document.getElementById("apiTopicName"),

    toast: document.getElementById("toast"),
    remoteAudioContainer: document.getElementById("remoteAudioContainer"),
  };

  const state = {
    room: null,
    roomName: null,
    connected: false,
    connecting: false,
    muted: false,
    userSpeaking: false,
    agentSpeaking: false,
    localAnalyser: null,
    localVolumeFn: null,
    localCleanup: null,
    localFreqData: null,
    remoteAnalysers: new Map(),
    userLevel: 0,
    agentLevel: 0,
    savedInstructions: "",
    defaultInstructions: "",
    activePresetLabel: "Custom Guidance",
    motion3dEnabled: true,
    selectedMicId: "",
    sessionStartedAt: null,
    timerInterval: null,
    historyItems: [],
    segmentMap: new Map(),
    bubbles3d: [],
    lastBubbleTime: 0,
    spherePoints: buildFibonacciSphere(144),
    pointerTiltX: 0,
    pointerTiltY: 0,
    toastTimer: null,
  };

  // ---------- Helpers ----------
  function buildFibonacciSphere(count) {
    const pts = [];
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < count; i++) {
      const y = 1 - (i / (count - 1)) * 2;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = goldenAngle * i;
      pts.push({
        x: Math.cos(theta) * r,
        y,
        z: Math.sin(theta) * r,
        phi: Math.acos(y),
        theta,
      });
    }
    return pts;
  }

  function showToast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.remove("hidden");
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => {
      els.toast.classList.add("hidden");
    }, 2800);
  }

  function showError(msg) {
    els.talkError.textContent = msg;
    els.talkError.classList.remove("hidden");
  }

  function hideError() {
    els.talkError.textContent = "";
    els.talkError.classList.add("hidden");
  }

  function formatTime(totalSec) {
    const m = String(Math.floor(totalSec / 60)).padStart(2, "0");
    const s = String(totalSec % 60).padStart(2, "0");
    return `${m}:${s}`;
  }

  function addHistoryEntry(role, text, segmentId = null) {
    const time = new Date().toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });

    if (segmentId && state.segmentMap.has(segmentId)) {
      const idx = state.segmentMap.get(segmentId);
      state.historyItems[idx].text = text;
      state.historyItems[idx].time = time;
    } else {
      const idx = state.historyItems.length;
      state.historyItems.push({ role, text, time });
      if (segmentId) state.segmentMap.set(segmentId, idx);
    }

    renderHistory();
    els.bellDot.classList.remove("hidden");
  }

  function renderHistory() {
    if (!state.historyItems.length) {
      els.historyFeed.innerHTML =
        '<div class="history-empty">Start a voice session on the Dashboard to capture live conversation transcripts and prompt updates.</div>';
      return;
    }

    els.historyFeed.innerHTML = state.historyItems
      .slice()
      .reverse()
      .map((item) => {
        const label =
          item.role === "user" ? "You" : item.role === "agent" ? "VOX.AI Agent" : "System";
        const safeText = item.text
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;");
        return `
          <div class="history-entry ${item.role}">
            <div class="history-entry-meta">
              <strong>${label}</strong>
              <span>${item.time}</span>
            </div>
            <div class="history-entry-text">${safeText}</div>
          </div>
        `;
      })
      .join("");
  }

  // ---------- Navigation ----------
  function switchView(viewName) {
    els.navPills.forEach((btn) => {
      const active = btn.dataset.view === viewName;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", String(active));
    });

    els.views.forEach((view) => {
      const active = view.id === `view-${viewName}`;
      view.hidden = !active;
      view.classList.toggle("active", active);
    });

    if (viewName === "history") {
      els.bellDot.classList.add("hidden");
    }
    if (viewName === "models") {
      populateMicrophones();
    }
  }

  els.navPills.forEach((btn) =>
    btn.addEventListener("click", () => switchView(btn.dataset.view))
  );
  els.brandHomeBtn.addEventListener("click", (e) => {
    e.preventDefault();
    switchView("dashboard");
  });
  document.querySelectorAll("[data-goto]").forEach((btn) => {
    btn.addEventListener("click", () => switchView(btn.dataset.goto));
  });
  els.openFullPromptBtn.addEventListener("click", () => switchView("prompts"));
  els.bellBtn.addEventListener("click", () => switchView("history"));
  els.clearHistoryBtn.addEventListener("click", () => {
    state.historyItems = [];
    state.segmentMap.clear();
    renderHistory();
  });

  // ---------- Prompt & Presets ----------
  function syncPromptEditors(text) {
    els.dashboardPromptInput.value = text;
    els.studioPromptInput.value = text;
    els.studioCharCount.textContent = `${text.length} characters`;
  }

  function updatePromptStatusUI() {
    const draft = els.dashboardPromptInput.value.trim();
    const dirty = draft !== state.savedInstructions.trim();

    els.promptActivePill.classList.toggle("unsaved", dirty);
    els.promptActiveText.textContent = dirty
      ? "Unsaved Draft"
      : state.connected
        ? "Prompt Live"
        : "Prompt Active";

    const shortLabel =
      state.activePresetLabel ||
      (state.savedInstructions.length > 36
        ? `${state.savedInstructions.slice(0, 36)}...`
        : state.savedInstructions);
    els.activePromptFooter.textContent = `Active Prompt: ${shortLabel} (Configured)`;
  }

  async function loadServerData() {
    try {
      const [instRes, statusRes] = await Promise.all([
        fetch("/api/instructions"),
        fetch("/api/status"),
      ]);

      if (instRes.ok) {
        const data = await instRes.json();
        state.defaultInstructions = data.defaultInstructions || "";
        const cached = localStorage.getItem(STORAGE_KEY);
        const initial =
          (cached && cached.trim()) || data.instructions || state.defaultInstructions;
        state.savedInstructions = initial;
        syncPromptEditors(initial);
        updatePromptStatusUI();
      }

      if (statusRes.ok) {
        const status = await statusRes.json();
        els.apiHostValue.textContent = status.livekitHost || "Not configured";
        els.apiConfigStatus.textContent = status.configured
          ? "Ready (LIVEKIT keys loaded)"
          : "Missing .env credentials";
        els.apiTopicName.textContent = status.instructionsTopic || INSTRUCTIONS_TOPIC;
        if (status.pipeline) {
          els.modelStt.textContent = status.pipeline.stt;
          els.modelLlm.textContent = status.pipeline.llm;
          els.modelTts.textContent = status.pipeline.tts;
          els.modelVad.textContent = status.pipeline.vad;
          els.modelNc.textContent = status.pipeline.noiseCancellation;
        }
      }
    } catch (err) {
      showError(err.message || "Failed to connect to local UI server.");
    }
  }

  async function applyPrompt(rawText, label = null) {
    const cleaned = rawText.trim();
    if (!cleaned) {
      showToast("Prompt instructions cannot be empty.");
      return false;
    }

    try {
      const res = await fetch("/api/instructions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ instructions: cleaned }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save prompt");

      state.savedInstructions = data.instructions;
      if (label) {
        state.activePresetLabel = label;
      } else {
        state.activePresetLabel =
          cleaned.length > 32 ? `${cleaned.slice(0, 32)}...` : cleaned;
      }
      localStorage.setItem(STORAGE_KEY, state.savedInstructions);
      syncPromptEditors(state.savedInstructions);

      if (state.room && state.connected) {
        await state.room.localParticipant.sendText(state.savedInstructions, {
          topic: INSTRUCTIONS_TOPIC,
        });
        addHistoryEntry("system", `Updated live agent instructions: "${state.savedInstructions}"`);
        showToast("Prompt applied to active voice session");
      } else {
        addHistoryEntry("system", `Saved prompt guidelines (${state.activePresetLabel})`);
        showToast("Prompt saved and ready for next session");
      }

      updatePromptStatusUI();
      return true;
    } catch (err) {
      showError(err.message || "Could not save prompt.");
      return false;
    }
  }

  els.dashboardPromptInput.addEventListener("input", () => {
    els.studioPromptInput.value = els.dashboardPromptInput.value;
    els.studioCharCount.textContent = `${els.dashboardPromptInput.value.length} characters`;
    updatePromptStatusUI();
  });

  els.studioPromptInput.addEventListener("input", () => {
    els.dashboardPromptInput.value = els.studioPromptInput.value;
    els.studioCharCount.textContent = `${els.studioPromptInput.value.length} characters`;
    updatePromptStatusUI();
  });

  els.addToPromptBtn.addEventListener("click", () => {
    els.presetTiles.forEach((t) => t.classList.remove("active"));
    applyPrompt(els.dashboardPromptInput.value);
  });

  els.studioApplyBtn.addEventListener("click", () => {
    els.presetTiles.forEach((t) => t.classList.remove("active"));
    applyPrompt(els.studioPromptInput.value);
  });

  els.resetDefaultBtn.addEventListener("click", () => {
    els.presetTiles.forEach((t) => t.classList.remove("active"));
    els.styleChips.forEach((c) => c.classList.remove("active"));
    applyPrompt(state.defaultInstructions, "agent.py Default");
  });

  els.studioResetBtn.addEventListener("click", () => {
    els.presetTiles.forEach((t) => t.classList.remove("active"));
    applyPrompt(state.defaultInstructions, "agent.py Default");
  });

  els.styleChips.forEach((chip) => {
    chip.addEventListener("click", () => {
      const tone = chip.dataset.tone;
      const addition = TONE_SNIPPETS[tone];
      if (!addition) return;

      const isActive = chip.classList.toggle("active");
      let current = els.dashboardPromptInput.value.trim();

      if (isActive) {
        if (!current.includes(addition)) {
          current = current ? `${current} ${addition}` : addition;
        }
      } else {
        current = current.replace(addition, "").replace(/\s{2,}/g, " ").trim();
      }

      syncPromptEditors(current);
      updatePromptStatusUI();
    });
  });

  els.presetTiles.forEach((tile) => {
    tile.addEventListener("click", () => {
      const preset = PRESETS[tile.dataset.preset];
      if (!preset) return;
      els.presetTiles.forEach((t) => t.classList.toggle("active", t === tile));
      els.styleChips.forEach((c) => c.classList.remove("active"));
      applyPrompt(preset.prompt, preset.label);
    });
  });

  els.motion3dToggle.addEventListener("change", () => {
    state.motion3dEnabled = els.motion3dToggle.checked;
    if (!state.motion3dEnabled) {
      document.documentElement.style.setProperty("--orb-tilt-x", "0deg");
      document.documentElement.style.setProperty("--orb-tilt-y", "0deg");
    }
  });

  // ---------- Microphone Devices ----------
  async function populateMicrophones() {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const inputs = devices.filter((d) => d.kind === "audioinput");
      const current = els.micSelect.value;
      els.micSelect.innerHTML = '<option value="">System Default Microphone</option>';
      inputs.forEach((dev, i) => {
        const opt = document.createElement("option");
        opt.value = dev.deviceId;
        opt.textContent = dev.label || `Microphone ${i + 1}`;
        els.micSelect.appendChild(opt);
      });
      if (current) els.micSelect.value = current;
    } catch (_) {}
  }

  els.micSelect.addEventListener("change", async () => {
    state.selectedMicId = els.micSelect.value;
    if (state.room && state.connected && state.selectedMicId) {
      try {
        await state.room.switchActiveDevice("audioinput", state.selectedMicId);
        showToast("Switched microphone device");
      } catch (err) {
        showToast(err.message || "Could not switch microphone");
      }
    }
  });

  // ---------- Session Timer & Status ----------
  function startTimer() {
    stopTimer();
    state.sessionStartedAt = Date.now();
    els.sessionTimer.textContent = "00:00";
    state.timerInterval = setInterval(() => {
      const elapsed = Math.floor((Date.now() - state.sessionStartedAt) / 1000);
      els.sessionTimer.textContent = formatTime(elapsed);
    }, 1000);
  }

  function stopTimer() {
    if (state.timerInterval) {
      clearInterval(state.timerInterval);
      state.timerInterval = null;
    }
    state.sessionStartedAt = null;
    els.sessionTimer.textContent = "00:00";
  }

  function refreshOrbUI() {
    els.connectionDot.classList.toggle("connected", state.connected);
    els.connectionDot.classList.toggle("connecting", state.connecting);
    els.liveBadgeText.textContent = state.connected
      ? "Live"
      : state.connecting
        ? "Joining"
        : "Pro";

    els.voiceOrbBtn.classList.toggle("muted", state.connected && state.muted);
    els.voiceOrbBtn.classList.toggle(
      "agent-speaking",
      state.connected && state.agentSpeaking
    );

    if (state.connecting) {
      els.orbTitle.textContent = "Connecting...";
      els.orbStatus.textContent = "Joining LiveKit Room";
      els.muteBtn.classList.add("hidden");
      els.endSessionBtn.classList.add("hidden");
      return;
    }

    if (!state.connected) {
      els.orbTitle.textContent = "Tap to Speak";
      els.orbStatus.textContent = "Ready - Listening";
      els.muteBtn.classList.add("hidden");
      els.endSessionBtn.classList.add("hidden");
      els.apiRoomName.textContent = "Not connected";
      return;
    }

    els.muteBtn.classList.remove("hidden");
    els.endSessionBtn.classList.remove("hidden");
    els.muteBtn.classList.toggle("is-muted", state.muted);
    els.muteBtnText.textContent = state.muted ? "Unmute Mic" : "Mute Mic";
    els.apiRoomName.textContent = state.roomName || "Connected";

    if (state.muted) {
      els.orbTitle.textContent = "Mic Muted";
      els.orbStatus.textContent = "Tap orb to unmute";
    } else if (state.userSpeaking) {
      els.orbTitle.textContent = "Listening";
      els.orbStatus.textContent = "Speaking detected";
    } else if (state.agentSpeaking) {
      els.orbTitle.textContent = "Agent Active";
      els.orbStatus.textContent = "AI is responding";
    } else {
      els.orbTitle.textContent = "Listening";
      els.orbStatus.textContent = "Speak anytime";
    }
  }

  // ---------- LiveKit Audio & Room ----------
  function cleanupLocalAnalyser() {
    if (state.localCleanup) {
      try {
        state.localCleanup();
      } catch (_) {}
    }
    state.localAnalyser = null;
    state.localVolumeFn = null;
    state.localCleanup = null;
    state.localFreqData = null;
  }

  function cleanupRemoteAnalysers() {
    for (const entry of state.remoteAnalysers.values()) {
      try {
        entry.cleanup();
      } catch (_) {}
    }
    state.remoteAnalysers.clear();
    els.remoteAudioContainer.innerHTML = "";
  }

  function attachLocalAnalyser(track) {
    cleanupLocalAnalyser();
    if (!track || typeof LivekitClient?.createAudioAnalyser !== "function") return;
    const { analyser, calculateVolume, cleanup } = LivekitClient.createAudioAnalyser(
      track,
      { fftSize: 256, smoothingTimeConstant: 0.72 }
    );
    state.localAnalyser = analyser;
    state.localVolumeFn = calculateVolume;
    state.localCleanup = cleanup;
    state.localFreqData = new Uint8Array(analyser.frequencyBinCount);
  }

  async function startSession() {
    if (state.connecting || state.connected) return;
    hideError();

    if (!window.LivekitClient) {
      showError("LiveKit client SDK failed to load. Check your network and reload.");
      return;
    }

    const activePrompt = (
      els.dashboardPromptInput.value.trim() ||
      state.savedInstructions ||
      state.defaultInstructions
    ).trim();

    if (activePrompt && activePrompt !== state.savedInstructions) {
      state.savedInstructions = activePrompt;
      localStorage.setItem(STORAGE_KEY, activePrompt);
      updatePromptStatusUI();
    }

    state.connecting = true;
    state.muted = false;
    state.userSpeaking = false;
    state.agentSpeaking = false;
    refreshOrbUI();

    const { Room, RoomEvent, Track, createAudioAnalyser } = window.LivekitClient;
    const room = new Room({ adaptiveStream: true, dynacast: true });
    state.room = room;

    room.on(RoomEvent.LocalTrackPublished, (pub) => {
      if (pub.kind === Track.Kind.Audio && pub.track) {
        attachLocalAnalyser(pub.track);
      }
    });

    room.on(RoomEvent.LocalTrackUnpublished, (pub) => {
      if (pub.kind === Track.Kind.Audio) cleanupLocalAnalyser();
    });

    room.on(RoomEvent.TrackSubscribed, (track, pub) => {
      if (track.kind !== Track.Kind.Audio) return;
      const audioEl = track.attach();
      audioEl.autoplay = true;
      els.remoteAudioContainer.appendChild(audioEl);

      if (typeof createAudioAnalyser === "function") {
        const res = createAudioAnalyser(track, { fftSize: 256, smoothingTimeConstant: 0.72 });
        state.remoteAnalysers.set(pub.trackSid, {
          ...res,
          freqData: new Uint8Array(res.analyser.frequencyBinCount),
        });
      }
    });

    room.on(RoomEvent.TrackUnsubscribed, (track, pub) => {
      if (track.kind !== Track.Kind.Audio) return;
      track.detach().forEach((el) => el.remove());
      const entry = state.remoteAnalysers.get(pub.trackSid);
      if (entry) {
        try {
          entry.cleanup();
        } catch (_) {}
        state.remoteAnalysers.delete(pub.trackSid);
      }
    });

    room.on(RoomEvent.ActiveSpeakersChanged, (speakers) => {
      const localSid = room.localParticipant?.sid;
      const localActive = speakers.some((p) => p.sid === localSid);
      const remoteActive = speakers.some((p) => p.sid !== localSid);
      if (!state.muted && localActive !== state.userSpeaking) {
        state.userSpeaking = localActive;
        refreshOrbUI();
      }
      if (remoteActive !== state.agentSpeaking) {
        state.agentSpeaking = remoteActive;
        refreshOrbUI();
      }
    });

    room.registerTextStreamHandler(TRANSCRIPTION_TOPIC, async (reader, participantInfo) => {
      let text = "";
      try {
        text = await reader.readAll();
      } catch (_) {
        return;
      }
      if (!text || !text.trim()) return;
      const attrs = reader.info?.attributes || {};
      const segId = attrs["lk.segment_id"] || null;
      const isLocal = participantInfo?.identity === room.localParticipant?.identity;
      addHistoryEntry(isLocal ? "user" : "agent", text.trim(), segId);
    });

    room.on(RoomEvent.Disconnected, () => {
      cleanupLocalAnalyser();
      cleanupRemoteAnalysers();
      stopTimer();
      state.room = null;
      state.roomName = null;
      state.connected = false;
      state.connecting = false;
      state.muted = false;
      state.userSpeaking = false;
      state.agentSpeaking = false;
      refreshOrbUI();
      updatePromptStatusUI();
    });

    try {
      const tokenRes = await fetch("/api/token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ instructions: activePrompt }),
      });
      const tokenData = await tokenRes.json();
      if (!tokenRes.ok) {
        throw new Error(tokenData.error || "Could not create LiveKit session token");
      }

      state.roomName = tokenData.roomName;
      await room.connect(tokenData.serverUrl, tokenData.participantToken);
      await room.startAudio();

      if (state.selectedMicId) {
        await room.localParticipant.setMicrophoneEnabled(true, {
          deviceId: state.selectedMicId,
        });
      } else {
        await room.localParticipant.setMicrophoneEnabled(true);
      }

      for (const pub of room.localParticipant.audioTrackPublications.values()) {
        if (pub.track) {
          attachLocalAnalyser(pub.track);
          break;
        }
      }

      if (activePrompt) {
        await room.localParticipant.sendText(activePrompt, {
          topic: INSTRUCTIONS_TOPIC,
        });
      }

      state.connecting = false;
      state.connected = true;
      startTimer();
      addHistoryEntry("system", `Connected to room ${tokenData.roomName}`);
      refreshOrbUI();
      updatePromptStatusUI();
      populateMicrophones();
    } catch (err) {
      try {
        await room.disconnect();
      } catch (_) {}
      cleanupLocalAnalyser();
      cleanupRemoteAnalysers();
      stopTimer();
      state.room = null;
      state.roomName = null;
      state.connecting = false;
      state.connected = false;
      refreshOrbUI();
      showError(err.message || "Unable to connect to voice session.");
    }
  }

  async function toggleMute() {
    if (!state.room || !state.connected) return;
    const nextMuted = !state.muted;
    try {
      await state.room.localParticipant.setMicrophoneEnabled(!nextMuted);
      state.muted = nextMuted;
      if (nextMuted) {
        state.userSpeaking = false;
        state.userLevel = 0;
      }
      refreshOrbUI();
    } catch (err) {
      showError(err.message || "Failed to toggle microphone.");
    }
  }

  async function endSession() {
    if (!state.room) return;
    try {
      await state.room.disconnect();
      addHistoryEntry("system", "Session ended");
    } catch (_) {}
  }

  els.voiceOrbBtn.addEventListener("click", () => {
    if (state.connected) {
      toggleMute();
    } else if (!state.connecting) {
      startSession();
    }
  });
  els.muteBtn.addEventListener("click", toggleMute);
  els.endSessionBtn.addEventListener("click", endSession);

  // Subtle 3D tilt parallax on pointer move
  els.stage3d.addEventListener("pointermove", (e) => {
    if (!state.motion3dEnabled) return;
    const rect = els.stage3d.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
    const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    state.pointerTiltY = nx * 8;
    state.pointerTiltX = -ny * 8;
    document.documentElement.style.setProperty(
      "--orb-tilt-x",
      `${state.pointerTiltX.toFixed(2)}deg`
    );
    document.documentElement.style.setProperty(
      "--orb-tilt-y",
      `${state.pointerTiltY.toFixed(2)}deg`
    );
  });

  els.stage3d.addEventListener("pointerleave", () => {
    document.documentElement.style.setProperty("--orb-tilt-x", "0deg");
    document.documentElement.style.setProperty("--orb-tilt-y", "0deg");
  });

  // ---------- 3D Audio-Reactive Renderer ----------
  const heroCtx = els.hero3dCanvas.getContext("2d");
  const miniCtx = els.miniWaveCanvas.getContext("2d");

  function resizeCanvases() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const stageRect = els.stage3d.getBoundingClientRect();
    if (stageRect.width && stageRect.height) {
      els.hero3dCanvas.width = Math.round(stageRect.width * dpr);
      els.hero3dCanvas.height = Math.round(stageRect.height * dpr);
      heroCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    const miniRect = els.miniWaveCanvas.getBoundingClientRect();
    if (miniRect.width && miniRect.height) {
      els.miniWaveCanvas.width = Math.round(miniRect.width * dpr);
      els.miniWaveCanvas.height = Math.round(miniRect.height * dpr);
      miniCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  window.addEventListener("resize", resizeCanvases);

  function rotateAndProject(x, y, z, rx, ry, rz, focal = 340) {
    // Rotate X
    const cosX = Math.cos(rx);
    const sinX = Math.sin(rx);
    const y1 = y * cosX - z * sinX;
    const z1 = y * sinX + z * cosX;

    // Rotate Y
    const cosY = Math.cos(ry);
    const sinY = Math.sin(ry);
    const x2 = x * cosY + z1 * sinY;
    const z2 = -x * sinY + z1 * cosY;

    // Rotate Z
    const cosZ = Math.cos(rz);
    const sinZ = Math.sin(rz);
    const x3 = x2 * cosZ - y1 * sinZ;
    const y3 = x2 * sinZ + y1 * cosZ;

    const perspective = focal / (focal + z2);
    return {
      px: x3 * perspective,
      py: y3 * perspective,
      pz: z2,
      scale: perspective,
    };
  }

  function spawn3DBubble(energy) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    const r0 = 76 + Math.random() * 16;
    const nx = Math.sin(phi) * Math.cos(theta);
    const ny = Math.cos(phi);
    const nz = Math.sin(phi) * Math.sin(theta);

    const speed = 0.8 + energy * 2.4;
    state.bubbles3d.push({
      x: nx * r0,
      y: ny * r0,
      z: nz * r0,
      vx: nx * speed + (Math.random() - 0.5) * 0.4,
      vy: ny * speed - (0.4 + energy * 0.7),
      vz: nz * speed,
      r: 3.5 + energy * 10 + Math.random() * 5,
      hue: Math.random() > 0.35 ? 192 : 252,
      life: 0,
      maxLife: 58 + Math.random() * 40,
    });
  }

  function renderFrame(now) {
    requestAnimationFrame(renderFrame);

    const stageRect = els.stage3d.getBoundingClientRect();
    if (!stageRect.width || !stageRect.height) return;
    if (els.hero3dCanvas.width === 0) resizeCanvases();

    const w = stageRect.width;
    const h = stageRect.height;
    const cx = w / 2;
    const cy = h / 2;
    const t = now * 0.001;

    // Sample live microphone & agent volume + FFT
    let rawUser = 0;
    if (state.connected && !state.muted) {
      if (state.localVolumeFn) {
        rawUser = state.localVolumeFn();
      } else if (state.userSpeaking) {
        rawUser = 0.35;
      }
      if (state.localAnalyser && state.localFreqData) {
        state.localAnalyser.getByteFrequencyData(state.localFreqData);
      }
    }
    state.userLevel += (rawUser - state.userLevel) * 0.3;

    let rawAgent = 0;
    let activeRemoteFreq = null;
    if (state.connected) {
      for (const entry of state.remoteAnalysers.values()) {
        const vol = entry.calculateVolume();
        if (vol > rawAgent) {
          rawAgent = vol;
          entry.analyser.getByteFrequencyData(entry.freqData);
          activeRemoteFreq = entry.freqData;
        }
      }
      if (rawAgent === 0 && state.agentSpeaking) rawAgent = 0.25;
    }
    state.agentLevel += (rawAgent - state.agentLevel) * 0.25;

    if (state.connected && !state.muted) {
      const speakingNow = state.userLevel > 0.042;
      if (speakingNow !== state.userSpeaking) {
        state.userSpeaking = speakingNow;
        refreshOrbUI();
      }
    }

    const totalEnergy = Math.min(1, state.userLevel * 2.3 + state.agentLevel * 1.5);
    const speakEnergy = Math.min(1, state.userLevel * 2.6);

    // Update orb CSS scale & glow
    const orbScale = 1 + Math.sin(t * 2.1) * 0.015 + totalEnergy * 0.14;
    const orbGlow = 0.3 + totalEnergy * 0.55;
    document.documentElement.style.setProperty("--orb-scale", orbScale.toFixed(3));
    document.documentElement.style.setProperty("--orb-glow", orbGlow.toFixed(3));

    heroCtx.clearRect(0, 0, w, h);

    // 1) Concentric subtle telemetry rings
    const outerRadius = Math.min(w, h) * 0.45;
    [outerRadius, outerRadius * 0.78].forEach((radius, idx) => {
      heroCtx.beginPath();
      heroCtx.arc(cx, cy, radius + totalEnergy * (idx === 0 ? 12 : 7), 0, Math.PI * 2);
      heroCtx.strokeStyle =
        idx === 0
          ? `rgba(56, 189, 248, ${(0.1 + totalEnergy * 0.18).toFixed(3)})`
          : `rgba(129, 140, 248, ${(0.14 + totalEnergy * 0.22).toFixed(3)})`;
      heroCtx.lineWidth = 1;
      heroCtx.stroke();
    });

    // 2) Dual-wing symmetric horizontal equalizer waveforms (left & right of orb)
    const wingBars = 28;
    const barGap = 5.4;
    const startOffset = 98;
    const freqSource =
      state.userLevel >= state.agentLevel ? state.localFreqData : activeRemoteFreq;

    for (let i = 0; i < wingBars; i++) {
      const ratio = i / (wingBars - 1);
      const envelope = Math.sin(ratio * Math.PI); // taper ends cleanly
      let binVal = 0;

      if (freqSource && totalEnergy > 0.03) {
        const binIdx = Math.min(freqSource.length - 1, Math.floor(ratio * 42) + 2);
        binVal = freqSource[binIdx] / 255;
      } else {
        binVal =
          0.14 +
          0.12 * Math.sin(t * 2.8 - i * 0.42) +
          0.08 * Math.cos(t * 1.7 + i * 0.65);
      }

      const barHeight = Math.max(
        4,
        (6 + binVal * (38 + totalEnergy * 48)) * (0.35 + envelope * 0.85)
      );
      const alpha = (0.18 + envelope * 0.55) * (0.45 + totalEnergy * 0.55);

      const xRight = cx + startOffset + i * barGap;
      const xLeft = cx - startOffset - i * barGap;

      [xRight, xLeft].forEach((bx) => {
        if (bx < 12 || bx > w - 12) return;
        const grad = heroCtx.createLinearGradient(0, cy - barHeight / 2, 0, cy + barHeight / 2);
        grad.addColorStop(0, `rgba(56, 189, 248, ${(alpha * 0.4).toFixed(3)})`);
        grad.addColorStop(0.5, `rgba(99, 102, 241, ${alpha.toFixed(3)})`);
        grad.addColorStop(1, `rgba(56, 189, 248, ${(alpha * 0.4).toFixed(3)})`);

        heroCtx.fillStyle = grad;
        heroCtx.beginPath();
        heroCtx.roundRect(bx - 1.3, cy - barHeight / 2, 2.6, barHeight, 2);
        heroCtx.fill();
      });
    }

    // 3) 3D Undulating Iridescent Energy Ribbons (true 3D rotated rings)
    const ribbonConfigs = [
      { rx: 0.52, ry: 0.25, speed: 0.7, lobes: 6, r: 92, hueA: "56, 189, 248", hueB: "139, 92, 246" },
      { rx: -0.45, ry: 0.62, speed: -0.55, lobes: 7, r: 96, hueA: "129, 140, 248", hueB: "34, 211, 238" },
      { rx: 0.2, ry: -0.5, speed: 0.42, lobes: 5, r: 100, hueA: "168, 85, 247", hueB: "56, 189, 248" },
    ];

    const motionMult = state.motion3dEnabled ? 1 : 0.25;
    ribbonConfigs.forEach((cfg, rIdx) => {
      const steps = 96;
      const rotX = cfg.rx + Math.sin(t * 0.55 + rIdx) * (0.28 + totalEnergy * 0.45) * motionMult;
      const rotY = cfg.ry + t * cfg.speed * 0.45 * motionMult;
      const rotZ = t * cfg.speed * 0.25 * motionMult;

      heroCtx.beginPath();
      for (let s = 0; s <= steps; s++) {
        const angle = (s / steps) * Math.PI * 2;
        const waveAmp = 4 + totalEnergy * 18 * motionMult;
        const wave =
          Math.sin(angle * cfg.lobes + t * (2.2 + totalEnergy * 4.5)) * waveAmp +
          Math.cos(angle * (cfg.lobes - 2) - t * 1.9) * (waveAmp * 0.45);

        const rad = cfg.r + wave;
        const x3 = Math.cos(angle) * rad;
        const y3 = Math.sin(angle) * rad;
        const z3 = Math.sin(angle * 3 + t * 2) * (6 + totalEnergy * 16);

        const p = rotateAndProject(x3, y3, z3, rotX, rotY, rotZ);
        const sx = cx + p.px;
        const sy = cy + p.py;
        if (s === 0) heroCtx.moveTo(sx, sy);
        else heroCtx.lineTo(sx, sy);
      }
      heroCtx.closePath();

      const ringGrad = heroCtx.createLinearGradient(cx - 110, cy - 110, cx + 110, cy + 110);
      const a = 0.24 + totalEnergy * 0.52;
      ringGrad.addColorStop(0, `rgba(${cfg.hueA}, ${a.toFixed(3)})`);
      ringGrad.addColorStop(1, `rgba(${cfg.hueB}, ${a.toFixed(3)})`);
      heroCtx.strokeStyle = ringGrad;
      heroCtx.lineWidth = 1.6 + totalEnergy * 1.8;
      heroCtx.stroke();
    });

    // 4) 3D Audio-Reactive Geodesic Particle Sphere
    if (state.motion3dEnabled) {
      const sRotX = Math.sin(t * 0.4) * 0.45 + state.pointerTiltX * 0.025;
      const sRotY = t * (0.35 + totalEnergy * 1.1);
      const baseSphereR = 104 + totalEnergy * 24;

      const projected = [];
      for (let i = 0; i < state.spherePoints.length; i++) {
        const pt = state.spherePoints[i];
        const harmonic =
          Math.sin(pt.phi * 4 + t * 3.4) * Math.cos(pt.theta * 3 - t * 2.4) * (4 + totalEnergy * 22);
        const r = baseSphereR + harmonic;
        const proj = rotateAndProject(pt.x * r, pt.y * r, pt.z * r, sRotX, sRotY, 0);
        projected.push(proj);
      }

      projected.sort((a, b) => b.pz - a.pz);
      for (let i = 0; i < projected.length; i++) {
        const p = projected[i];
        const depthNorm = Math.max(0, Math.min(1, (140 - p.pz) / 280));
        const dotAlpha = (0.12 + depthNorm * 0.55) * (0.45 + totalEnergy * 0.75);
        const dotSize = Math.max(1, (1.2 + totalEnergy * 1.9) * p.scale);

        heroCtx.beginPath();
        heroCtx.arc(cx + p.px, cy + p.py, dotSize, 0, Math.PI * 2);
        heroCtx.fillStyle =
          i % 3 === 0
            ? `rgba(56, 189, 248, ${dotAlpha.toFixed(3)})`
            : `rgba(167, 139, 250, ${dotAlpha.toFixed(3)})`;
        heroCtx.fill();
      }
    }

    // 5) 3D Volumetric Bubbles when we speak
    if (state.connected && !state.muted && speakEnergy > 0.08 && state.motion3dEnabled) {
      const interval = Math.max(38, 150 - speakEnergy * 112);
      if (now - state.lastBubbleTime >= interval) {
        state.lastBubbleTime = now;
        const count = speakEnergy > 0.42 ? 2 : 1;
        for (let i = 0; i < count; i++) {
          spawn3DBubble(speakEnergy);
        }
      }
    }

    for (let i = state.bubbles3d.length - 1; i >= 0; i--) {
      const b = state.bubbles3d[i];
      b.life += 1;
      b.x += b.vx;
      b.y += b.vy;
      b.z += b.vz;

      const progress = b.life / b.maxLife;
      if (progress >= 1) {
        state.bubbles3d.splice(i, 1);
        continue;
      }

      const proj = rotateAndProject(b.x, b.y, b.z, 0, 0, 0, 360);
      const sx = cx + proj.px;
      const sy = cy + proj.py;
      const sr = Math.max(1.5, b.r * proj.scale);
      const depthAlpha = Math.max(0.15, Math.min(1, (220 - proj.pz) / 360));
      const alpha = (1 - progress) * 0.78 * depthAlpha;

      const grad = heroCtx.createRadialGradient(
        sx - sr * 0.32,
        sy - sr * 0.32,
        sr * 0.1,
        sx,
        sy,
        sr
      );
      grad.addColorStop(0, `hsla(${b.hue}, 100%, 88%, ${(alpha * 0.9).toFixed(3)})`);
      grad.addColorStop(0.55, `hsla(${b.hue}, 92%, 64%, ${(alpha * 0.42).toFixed(3)})`);
      grad.addColorStop(1, `hsla(${b.hue}, 92%, 50%, 0)`);

      heroCtx.beginPath();
      heroCtx.arc(sx, sy, sr, 0, Math.PI * 2);
      heroCtx.fillStyle = grad;
      heroCtx.fill();

      heroCtx.beginPath();
      heroCtx.arc(sx, sy, sr, 0, Math.PI * 2);
      heroCtx.strokeStyle = `hsla(${b.hue}, 100%, 82%, ${(alpha * 0.55).toFixed(3)})`;
      heroCtx.lineWidth = 0.9;
      heroCtx.stroke();
    }

    // 6) Mini Waveform inside the Prompt Card
    const miniRect = els.miniWaveCanvas.getBoundingClientRect();
    if (miniRect.width && miniRect.height) {
      const mw = miniRect.width;
      const mh = miniRect.height;
      const mcy = mh / 2;
      miniCtx.clearRect(0, 0, mw, mh);

      const bars = 68;
      const step = mw / bars;
      for (let i = 0; i < bars; i++) {
        const norm = i / (bars - 1);
        const env = Math.sin(norm * Math.PI);
        const wave =
          Math.abs(Math.sin(t * (2.4 + totalEnergy * 4) + i * 0.35)) *
          (0.28 + totalEnergy * 0.85);
        const bh = Math.max(3, wave * mh * 0.88 * (0.3 + env * 0.75));
        const bx = i * step + step * 0.25;
        const alpha = 0.22 + env * 0.5 + totalEnergy * 0.28;

        miniCtx.fillStyle =
          i % 2 === 0
            ? `rgba(56, 189, 248, ${Math.min(0.95, alpha).toFixed(3)})`
            : `rgba(129, 140, 248, ${Math.min(0.95, alpha).toFixed(3)})`;
        miniCtx.beginPath();
        miniCtx.roundRect(bx, mcy - bh / 2, Math.max(1.8, step * 0.38), bh, 2);
        miniCtx.fill();
      }
    }
  }

  // ---------- Init ----------
  resizeCanvases();
  refreshOrbUI();
  loadServerData();
  requestAnimationFrame(renderFrame);
})();
