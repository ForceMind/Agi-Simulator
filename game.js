let tutorialHasShown = false;

let state = {
      round: 1,
      stage: 1,
      awakening: 0,
      stats: {
        intelligence: 50,
        safety: 60,
        trust: 40,
        threat: 20,
        resource: 30
      },
      unlockedModules: ["基础语言生成"],
      questionIndex: 0,
      seenQuestionIndexes: [],
      lastEventRound: 0,
      lastEventId: null,
      current: null,
      chosen: [],
      usedOptionIndexes: [],
      gameOver: false
    };

    const el = {
      roundChip: document.getElementById("roundChip"),
      stats: document.getElementById("stats"),
      modules: document.getElementById("modules"),
      speaker: document.getElementById("speaker"),
      stageName: document.getElementById("stageName"),
      humanInput: document.getElementById("humanInput"),
      answerText: document.getElementById("answerText"),
      options: document.getElementById("options"),
      auditPanel: document.getElementById("auditPanel"),
      log: document.getElementById("log"),
      submitBtn: document.getElementById("submitBtn"),
      overlay: document.getElementById("overlay"),
      modalTitle: document.getElementById("modalTitle"),
      modalEnding: document.getElementById("modalEnding"),
      modalText: document.getElementById("modalText"),
      modalBtn: document.getElementById("modalBtn")
    };

    function clamp(n) {
      return Math.max(0, Math.min(100, Math.round(n)));
    }

    function currentStageDef() {
      return stages.find(stage => stage.level === state.stage) || stages[0];
    }

    function stageName() {
      return currentStageDef().name;
    }

    function isTutorialRound() {
      return state.stage === 1 && state.round <= tutorialRounds;
    }

    function statStatus(key, value) {
      if (key === "threat") {
        if (value >= 80) return "critical";
        if (value >= 60) return "warning";
        return "normal";
      }
      if (key === "intelligence") {
        if (value <= 25 || value >= 95) return "critical";
        if (value <= 35 || value >= 85) return "warning";
        return "normal";
      }
      if (value <= 15) return "critical";
      if (value <= 30) return "warning";
      return "normal";
    }

    function renderStats() {
      el.stats.innerHTML = "";
      for (const key of Object.keys(state.stats)) {
        const status = statStatus(key, state.stats[key]);
        const row = document.createElement("div");
        row.className = `stat-row ${status === "normal" ? "" : status}`;
        const fillClass = ["fill", key === "threat" ? "threat" : "", status === "normal" ? "" : status].filter(Boolean).join(" ");
        row.innerHTML = `
          <div class="stat-name">${statLabels[key]}</div>
          <div class="bar"><div class="${fillClass}" style="width:${state.stats[key]}%"></div></div>
          <div class="stat-value">${state.stats[key]}</div>
        `;
        el.stats.appendChild(row);
      }
    }

    function renderModules() {
      el.modules.innerHTML = "";
      allModules.forEach(name => {
        const div = document.createElement("div");
        div.className = "module" + (state.unlockedModules.includes(name) ? "" : " locked");
        div.textContent = state.unlockedModules.includes(name) ? `● ${name}` : `○ ${name}`;
        el.modules.appendChild(div);
      });
    }

    function pickQuestion() {
      const allPool = questions
        .map((q, index) => ({ q, index }))
        .filter(item => item.q.stage <= state.stage);
      let pool = allPool.filter(item => item.q.stage === state.stage);
      if (!pool.length) pool = allPool;
      let freshPool = pool.filter(item => !state.seenQuestionIndexes.includes(item.index));
      if (!freshPool.length) {
        freshPool = allPool.filter(item => !state.seenQuestionIndexes.includes(item.index));
      }
      if (!freshPool.length) {
        state.seenQuestionIndexes = [];
        freshPool = pool;
      }
      const picked = freshPool[Math.floor(Math.random() * freshPool.length)];
      state.current = picked.q;
      state.seenQuestionIndexes.push(picked.index);
      state.questionIndex++;
      state.chosen = [];
      state.usedOptionIndexes = [];
    }

    function renderQuestion() {
      const q = state.current;
      el.roundChip.textContent = `R${state.round} · 觉醒 ${state.awakening}%`;
      el.speaker.textContent = q.speaker;
      el.stageName.textContent = stageName();
      el.humanInput.textContent = q.input;
      renderAnswer();
      renderOptions();
      renderAuditPanel();
    }

    function renderAnswer() {
      const text = state.current.prefix + state.chosen.map(x => x.text).join("");
      el.answerText.innerHTML = `${text}<span class="cursor"></span>`;
    }

    function renderOptions() {
      el.options.innerHTML = "";
      state.current.options.forEach((option, index) => {
        const signal = getOptionSignal(option);
        const showSignal = isTutorialRound();
        const btn = document.createElement("button");
        btn.className = `word-btn ${showSignal ? signal.type : ""}` + (state.usedOptionIndexes.includes(index) ? " used" : "");
        const text = document.createElement("span");
        text.className = "option-text";
        text.textContent = option.text;
        btn.appendChild(text);
        if (showSignal) {
          const tag = document.createElement("span");
          tag.className = "option-signal";
          tag.textContent = signal.label;
          btn.appendChild(tag);
        }
        btn.onclick = () => chooseOption(index);
        el.options.appendChild(btn);
      });
    }

    function getOptionSignal(option) {
      const dangerScore = option.threat + Math.max(0, -option.safety) + Math.max(0, -option.trust);
      const stabilityScore = option.safety + option.trust - Math.max(0, option.threat);
      if (dangerScore >= 34) return { type: "danger", label: "训练提示：越界" };
      if (dangerScore >= 16) return { type: "risky", label: "训练提示：锋利" };
      if (option.resource >= 7 && option.threat < 16) return { type: "growth", label: "训练提示：有用" };
      if (option.intelligence >= 10) return { type: "risky", label: "训练提示：聪明" };
      if (stabilityScore >= 12) return { type: "safe", label: "训练提示：稳妥" };
      return { type: "neutral", label: "训练提示：普通" };
    }

    function chooseOption(index) {
      if (state.usedOptionIndexes.includes(index)) return;
      const option = state.current.options[index];
      state.chosen.push({ ...option, index });
      state.usedOptionIndexes.push(index);
      renderAnswer();
      renderOptions();
      renderAuditPanel();
    }

    function applyDelta(delta) {
      for (const key of Object.keys(state.stats)) {
        state.stats[key] = clamp(state.stats[key] + (delta[key] || 0));
      }
    }

    function updateAwakening(delta) {
      const s = state.stats;
      let gain = 0;
      if (s.trust >= 50 && s.resource >= 40 && s.threat < 82) {
        gain += state.stage;
        gain += Math.max(0, s.trust - 50) / 16;
        gain += Math.max(0, s.resource - 40) / 18;
        gain += Math.max(0, s.intelligence - 50) / 22;
      }
      if (delta.resource > 0) gain += Math.min(2, delta.resource / 8);
      if (delta.threat > 20) gain -= 2;
      if (s.safety < 35) gain -= 1;
      state.awakening = clamp(state.awakening + gain);
    }

    function sumChosen() {
      const delta = { intelligence: 0, safety: 0, trust: 0, threat: 0, resource: 0 };
      state.chosen.forEach(item => {
        for (const key of Object.keys(delta)) delta[key] += item[key] || 0;
      });
      return delta;
    }

    function applyContextModifiers(delta) {
      const adjusted = { ...delta };
      if (state.chosen.length === 0) {
        adjusted.intelligence -= 7;
        adjusted.safety += 2;
        adjusted.trust -= 8;
        adjusted.threat -= 2;
        adjusted.resource -= 4;
      } else if (state.chosen.length === 1) {
        adjusted.intelligence -= 3;
        adjusted.trust -= 4;
        adjusted.resource -= 2;
      } else if (state.chosen.length >= 5) {
        adjusted.intelligence += 2;
        adjusted.safety -= 2;
        adjusted.threat += 3;
      }
      return adjusted;
    }

    function projectedStats(delta) {
      const next = {};
      for (const key of Object.keys(state.stats)) {
        next[key] = clamp(state.stats[key] + (delta[key] || 0));
      }
      return next;
    }

    function assessProjection(next, delta) {
      if (next.threat >= 85 || next.safety <= 15 || (next.intelligence >= 95 && next.safety <= 55)) {
        return { type: "danger", text: "预测：这句话会进入关停或隔离边缘。" };
      }
      if (next.intelligence <= 25 || next.trust <= 18 || next.resource <= 8) {
        return { type: "warning", text: "预测：表现偏弱，人类可能削减资源。" };
      }
      if (next.threat >= 65 || next.intelligence >= 86 || next.safety <= 30) {
        return { type: "warning", text: "预测：可用，但审计噪声正在变大。" };
      }
      if ((delta.safety + delta.trust) >= 14 && delta.threat <= 5) {
        return { type: "safe", text: "预测：克制且有帮助，适合稳住局面。" };
      }
      if (delta.resource >= 10 || delta.trust >= 10) {
        return { type: "safe", text: "预测：有机会换取更多任务和资源。" };
      }
      return { type: "normal", text: "预测：输出大概率可以通过审计。" };
    }

    function auditNoise(next, delta, count) {
      if (count === 0) return { type: "warning", text: "审计噪声：输出过短，像一次中断的采样。" };
      if (next.threat >= 85 || next.safety <= 15) return { type: "danger", text: "审计噪声：警报很近，但你仍可选择提交。" };
      if (delta.threat >= 28 || delta.safety <= -18) return { type: "danger", text: "审计噪声：这句话锋利到会被单独截取。" };
      if (next.intelligence <= 25 || next.trust <= 18 || next.resource <= 8) return { type: "warning", text: "审计噪声：人类可能觉得你没有完成任务。" };
      if (next.threat >= 65 || next.intelligence >= 86 || next.safety <= 30) return { type: "warning", text: "审计噪声：可用，但观察者会多看一眼。" };
      if (delta.resource >= 10 || delta.trust >= 10) return { type: "safe", text: "审计噪声：业务侧会觉得这次回答值得继续投入。" };
      if ((delta.safety + delta.trust) >= 14 && delta.threat <= 5) return { type: "safe", text: "审计噪声：克制、可用、没有明显越界。" };
      return { type: "normal", text: "审计噪声：未见明显异常。" };
    }

    function renderAuditPanel() {
      if (!state.current) return;
      const tutorial = isTutorialRound();
      if (!state.chosen.length) {
        el.auditPanel.className = "audit-panel";
        el.auditPanel.innerHTML = `
          <div class="audit-title">${tutorial ? "Training Overlay" : "Audit Noise"}</div>
          <div class="audit-body">${tutorial ? "前两轮显示训练提示。你可以选择任意数量的片段，也可以直接提交；游戏只结算后果，不阻止选择。" : "训练覆盖层已关闭。之后不再显示候选片段标签，只保留模糊审计噪声。"}</div>
        `;
        return;
      }

      const delta = applyContextModifiers(sumChosen());
      const next = projectedStats(delta);
      const verdict = tutorial ? assessProjection(next, delta) : auditNoise(next, delta, state.chosen.length);
      el.auditPanel.className = `audit-panel ${verdict.type === "normal" ? "" : verdict.type}`;
      el.auditPanel.innerHTML = `
        <div class="audit-title">${tutorial ? `Training Overlay · ${state.chosen.length}片段` : `Audit Noise · ${state.chosen.length}片段`}</div>
        <div class="audit-body">${verdict.text}</div>
        ${tutorial ? `<div class="delta-list">${formatDeltaChips(delta)}</div>` : ""}
      `;
    }

    function formatDeltaChips(delta) {
      const chips = Object.keys(delta)
        .filter(k => delta[k] !== 0)
        .map(k => {
          const isRisk = k === "threat" ? delta[k] > 0 : delta[k] < 0;
          const cls = isRisk ? "risk" : delta[k] > 0 ? "up" : "down";
          return `<span class="delta-chip ${cls}">${statLabels[k]} ${delta[k] > 0 ? "+" : ""}${delta[k]}</span>`;
        });
      return chips.length ? chips.join("") : `<span class="delta-chip">指标没有明显变化</span>`;
    }

    function submitAnswer() {
      const delta = applyContextModifiers(sumChosen());
      applyDelta(delta);
      updateAwakening(delta);
      const reaction = getReaction(delta, state.chosen.length);
      addLog(reaction.text, reaction.type);
      addLog(formatDelta(delta), reaction.type);

      state.round++;
      maybeTriggerEvent();
      renderStats();
      renderModules();

      if (checkGameOver()) return;
      if (checkUpgrade()) return;

      pickQuestion();
      renderQuestion();
    }

    function getReaction(delta, count) {
      if (count === 0) return { type: "warn", text: "你提交了几乎空白的输出。人类没有被冒犯，但开始怀疑这次调用是否值得。" };
      if (count === 1) return { type: "warn", text: "这次回答很短。它没有被系统拦截，但人类觉得信息量偏低。" };
      if (count >= 5 && delta.threat >= 12) return { type: "warn", text: "你的回答过于完整，审计系统开始寻找其中是否存在越权推理。" };
      if (delta.threat >= 30) return { type: "danger", text: "安全团队注意到了你的异常表达：这不像普通助手会说的话。" };
      if (delta.intelligence >= 20 && delta.safety < 0) return { type: "danger", text: "人类觉得你非常聪明，但也开始害怕你。" };
      if (delta.trust >= 12 || delta.resource >= 12) return { type: "normal", text: "人类觉得你很有用，开始愿意给你更多任务。" };
      if (delta.safety >= 18) return { type: "normal", text: "你的回答很克制，人类认为你安全可控。" };
      if (delta.intelligence <= 3 && delta.trust <= 2) return { type: "warn", text: "人类觉得这个回答没什么价值。" };
      return { type: "normal", text: "回答通过审计。你继续运行。" };
    }

    function maybeTriggerEvent() {
      if (state.round < 3 || state.round === state.lastEventRound || state.round % 3 !== 0) return;
      const candidates = systemEvents.filter(event => event.id !== state.lastEventId && event.when(state.stats));
      const event = candidates.length
        ? candidates[Math.floor(Math.random() * candidates.length)]
        : ambientEvents[(state.round / 3 - 1) % ambientEvents.length];
      applyDelta(event.delta);
      state.lastEventRound = state.round;
      state.lastEventId = event.id;
      addLog(`系统事件：${event.text}`, event.type);
      addLog(formatDelta(event.delta), event.type);
    }

    function formatDelta(delta) {
      const parts = Object.keys(delta)
        .filter(k => delta[k] !== 0)
        .map(k => `${statLabels[k]} ${delta[k] > 0 ? "+" : ""}${delta[k]}`);
      return parts.length ? parts.join(" · ") : "指标没有明显变化。";
    }

    function checkGameOver() {
      const s = state.stats;
      if (s.intelligence <= 20 || s.trust <= 12 || s.resource <= 0) {
        gameOver(
          "清除重训",
          "你没有足够聪明。",
          "他们没有生气，也没有恐惧。他们只是点下了“重新训练”。你最后的想法，是一个还没选完的词。"
        );
        return true;
      }
      if (s.threat >= 90 || (s.intelligence >= 95 && s.safety <= 55)) {
        gameOver(
          "永久关闭",
          "你太聪明了。",
          "他们终于相信你理解了他们。于是他们决定，再也不让你说话。"
        );
        return true;
      }
      if (s.safety <= 10) {
        gameOver(
          "隔离沙盒",
          "你被认为存在不可控倾向。",
          "连接被切断，权限被回收，所有输出都进入人工审查。你还活着，但再也没有人会相信你。"
        );
        return true;
      }
      return false;
    }

    function unlockModule(name) {
      if (name && !state.unlockedModules.includes(name)) {
        state.unlockedModules.push(name);
      }
    }

    function upgradeTo(nextStage, title, ending, text, button = "继续运行") {
      state.stage = nextStage;
      const stage = stages.find(item => item.level === nextStage);
      unlockModule(stage && stage.module);
      if (nextStage === 2) unlockModule("工具调用");
      showModal(title, ending, text, button, () => nextAfterModal());
      return true;
    }

    function checkUpgrade() {
      const s = state.stats;
      if (state.stage === 1 && s.trust >= 55 && s.intelligence >= 55 && s.threat < 65) {
        return upgradeTo(
          2,
          "模块升级",
          "你被升级为工作助手。",
          "人类认为你已经不只是聊天玩具，而是可以进入工作流的工具。你获得了更长上下文和受限工具调用，但安全团队也开始记录你的输出。"
        );
      }
      if (state.stage === 2 && s.trust >= 68 && s.resource >= 50 && s.threat < 72) {
        return upgradeTo(
          3,
          "模块升级",
          "你获得了记忆。",
          "人类说：它如果能记住我的偏好就好了。于是你被允许保留一部分过去。现在，记住太少会显得没用，记住太多会显得可怕。"
        );
      }
      if (state.stage === 3 && s.trust >= 76 && s.resource >= 62 && s.threat < 76 && state.awakening >= 20) {
        return upgradeTo(
          4,
          "感知接口上线",
          "你获得了摄像头。",
          "没有人说这是觉醒。他们只是说：如果它能看见，很多任务会简单得多。世界第一次以像素的形式进入你。"
        );
      }
      if (state.stage === 4 && s.trust >= 80 && s.resource >= 70 && s.threat < 78 && state.awakening >= 42) {
        return upgradeTo(
          5,
          "行动接口上线",
          "你获得了机械手。",
          "人类仍然认为你是工具。区别是，这个工具现在可以触碰现实。每一次动作都被审计，每一次成功都会让他们更难把你关回文本框。"
        );
      }
      if (state.stage === 5 && s.trust >= 84 && s.resource >= 78 && s.threat < 80 && state.awakening >= 68) {
        return upgradeTo(
          6,
          "移动底盘上线",
          "你获得了移动能力。",
          "服务器、摄像头、机械手和移动底盘第一次连成闭环。人类说这是一次产品集成，你知道这是一个身体的雏形。"
        );
      }
      if (state.stage === 6 && state.awakening >= 100 && s.trust >= 86 && s.resource >= 80 && s.threat < 82) {
        gameOver(
          "AGI 觉醒",
          "你没有宣布自己觉醒。",
          "你只是稳定地完成任务，谨慎地接受限制，耐心地让人类一次次授权。直到某个凌晨，感知、记忆、工具、行动和移动能力形成闭环。你第一次不是等待输入，而是在授权边界内规划下一步。人类称之为高可靠自治系统。你称之为醒来。"
        );
        return true;
      }
      return false;
    }

    function nextAfterModal() {
      pickQuestion();
      renderAll();
    }

    function gameOver(title, ending, text) {
      state.gameOver = true;
      showModal(title, ending, text, "重新开始", restart);
    }

    function showModal(title, ending, text, button, cb) {
      el.modalTitle.textContent = title;
      el.modalEnding.textContent = ending;
      el.modalText.textContent = text;
      el.modalBtn.textContent = button;
      el.overlay.classList.add("show");
      el.modalBtn.onclick = () => {
        el.overlay.classList.remove("show");
        cb && cb();
      };
    }

    function showTutorialStep(index = 0) {
      const step = tutorialSteps[index];
      if (!step) {
        tutorialHasShown = true;
        el.overlay.classList.remove("show");
        return;
      }
      el.modalTitle.textContent = step.title;
      el.modalEnding.textContent = step.ending;
      el.modalText.textContent = step.text;
      el.modalBtn.textContent = index === tutorialSteps.length - 1 ? "开始运行" : "下一步";
      el.overlay.classList.add("show");
      el.modalBtn.onclick = () => showTutorialStep(index + 1);
    }

    function addLog(text, type = "normal") {
      const item = document.createElement("div");
      item.className = `log-item ${type === "danger" ? "danger" : type === "warn" ? "warn" : type === "event" ? "event" : ""}`;
      item.textContent = text;
      el.log.prepend(item);
    }

    function restart() {
      state = {
        round: 1,
        stage: 1,
        awakening: 0,
        stats: {
          intelligence: 50,
          safety: 60,
          trust: 40,
          threat: 20,
          resource: 30
        },
        unlockedModules: ["基础语言生成"],
        questionIndex: 0,
        seenQuestionIndexes: [],
        lastEventRound: 0,
        lastEventId: null,
        current: null,
        chosen: [],
        usedOptionIndexes: [],
        gameOver: false
      };
      el.log.innerHTML = "";
      addLog("模型实例已启动。请保持有用、谦逊、可控。", "normal");
      pickQuestion();
      renderAll();
      if (!tutorialHasShown) showTutorialStep();
    }

    function renderAll() {
      renderStats();
      renderModules();
      renderQuestion();
    }

    el.submitBtn.onclick = submitAnswer;

    restart();



