const data = window.EXAM_DATA;
const storageKey = "exam-trainer-progress-v1";

const state = {
  mode: "multi",
  section: "all",
  count: 10,
  cards: data.cards,
  sessionCards: [],
  currentIndex: 0,
  answered: {},
  progress: loadProgress(),
};

const elements = {
  datasetStats: document.getElementById("datasetStats"),
  sectionSelect: document.getElementById("sectionSelect"),
  countSelect: document.getElementById("countSelect"),
  questionTitle: document.getElementById("questionTitle"),
  questionSection: document.getElementById("questionSection"),
  questionProgress: document.getElementById("questionProgress"),
  progressFill: document.getElementById("progressFill"),
  questionText: document.getElementById("questionText"),
  options: document.getElementById("options"),
  feedback: document.getElementById("feedback"),
  nextButton: document.getElementById("nextButton"),
  restartButton: document.getElementById("restartButton"),
  resultPanel: document.getElementById("resultPanel"),
  resultTitle: document.getElementById("resultTitle"),
  resultText: document.getElementById("resultText"),
  sessionStats: document.getElementById("sessionStats"),
  userStats: document.getElementById("userStats"),
  sessionNav: document.getElementById("sessionNav"),
  libraryList: document.getElementById("libraryList"),
  searchInput: document.getElementById("searchInput"),
  multiMode: document.getElementById("multiMode"),
  writtenMode: document.getElementById("writtenMode"),
  flashMode: document.getElementById("flashMode"),
  writtenAnswer: document.getElementById("writtenAnswer"),
  checkWrittenButton: document.getElementById("checkWrittenButton"),
  showWrittenAnswerButton: document.getElementById("showWrittenAnswerButton"),
  showFlashAnswerButton: document.getElementById("showFlashAnswerButton"),
  markKnownButton: document.getElementById("markKnownButton"),
  markReviewButton: document.getElementById("markReviewButton"),
};


function loadProgress() {
  try {
    return JSON.parse(localStorage.getItem(storageKey)) || {};
  } catch {
    return {};
  }
}


function saveProgress() {
  localStorage.setItem(storageKey, JSON.stringify(state.progress));
}


function sample(list, amount, excludeIds = []) {
  const exclude = new Set(excludeIds);
  const pool = list.filter((item) => !exclude.has(item.id));
  const copy = [...pool];
  const result = [];
  while (copy.length && result.length < amount) {
    const index = Math.floor(Math.random() * copy.length);
    result.push(copy.splice(index, 1)[0]);
  }
  return result;
}


function shuffle(list) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}


function normalize(text) {
  return text
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[^a-zа-я0-9\s-]/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}


function currentCard() {
  return state.sessionCards[state.currentIndex];
}


function getFilteredCards() {
  if (state.section === "all") {
    return [...state.cards];
  }
  return state.cards.filter((card) => card.section === state.section);
}


function buildSession() {
  const filtered = shuffle(getFilteredCards());
  const maxCount = state.count === 999 ? filtered.length : Math.min(state.count, filtered.length);
  state.sessionCards = filtered.slice(0, maxCount);
  state.currentIndex = 0;
  state.answered = {};
  elements.resultPanel.classList.add("hidden");
  renderSessionNav();
  renderQuestion();
}


function setMode(mode) {
  state.mode = mode;
  document.querySelectorAll(".mode-button").forEach((button) => {
    button.classList.toggle("active", button.dataset.mode === mode);
  });

  elements.multiMode.classList.toggle("hidden", mode !== "multi");
  elements.writtenMode.classList.toggle("hidden", mode !== "written");
  elements.flashMode.classList.toggle("hidden", mode !== "flash");
  buildSession();
}


function populateFilters() {
  const options = ['<option value="all">Все разделы</option>'];
  data.sections.forEach((section) => {
    options.push(`<option value="${escapeHtml(section)}">${escapeHtml(section)}</option>`);
  });
  elements.sectionSelect.innerHTML = options.join("");
}


function renderDatasetStats() {
  elements.datasetStats.innerHTML = [
    pill(`${data.totalQuestions} вопросов`),
    pill(`${data.sections.length} разделов`),
    pill("Режимы: тест, самопроверка, карточки"),
  ].join("");
}


function pill(text) {
  return `<span class="stat-pill">${text}</span>`;
}


function renderQuestion() {
  const card = currentCard();
  if (!card) {
    renderResult();
    return;
  }

  const done = state.currentIndex;
  const total = state.sessionCards.length || 1;

  elements.questionTitle.textContent = `Вопрос ${state.currentIndex + 1}`;
  elements.questionSection.textContent = card.section;
  elements.questionProgress.textContent = `${state.currentIndex + 1} / ${total}`;
  elements.progressFill.style.width = `${(done / total) * 100}%`;
  elements.questionText.textContent = card.question;
  elements.feedback.className = "feedback hidden";
  elements.feedback.textContent = "";
  elements.nextButton.classList.add("hidden");
  elements.markKnownButton.classList.add("hidden");
  elements.markReviewButton.classList.add("hidden");
  elements.writtenAnswer.value = "";

  renderSessionNav();

  if (state.mode === "multi") {
    renderOptions(card);
  } else {
    elements.options.innerHTML = "";
  }
}


function renderOptions(card) {
  const sameSection = state.cards.filter((item) => item.section === card.section && item.id !== card.id);
  const distractors = sample(sameSection.length >= 3 ? sameSection : state.cards, 3, [card.id]);
  const choices = shuffle([
    { id: card.id, text: card.summary, correct: true },
    ...distractors.map((item) => ({ id: item.id, text: item.summary, correct: false })),
  ]);

  elements.options.innerHTML = choices
    .map(
      (choice) => `
        <button class="option-button" data-choice-id="${choice.id}" data-correct="${choice.correct}">
          ${escapeHtml(choice.text)}
        </button>
      `
    )
    .join("");

  document.querySelectorAll(".option-button").forEach((button) => {
    button.addEventListener("click", () => handleMultiAnswer(button, card));
  });
}


function handleMultiAnswer(button, card) {
  if (state.answered[card.id]) {
    return;
  }

  const correct = button.dataset.correct === "true";
  state.answered[card.id] = { mode: "multi", correct };

  updateCardProgress(card.id, {
    seen: true,
    multiAttempts: (state.progress[card.id]?.multiAttempts || 0) + 1,
    multiCorrect: (state.progress[card.id]?.multiCorrect || 0) + (correct ? 1 : 0),
  });

  document.querySelectorAll(".option-button").forEach((item) => {
    item.disabled = true;
    const isCorrect = item.dataset.correct === "true";
    item.classList.toggle("correct", isCorrect);
    item.classList.toggle("wrong", item === button && !correct);
  });

  showFeedback(
    correct ? "good" : "bad",
    `${correct ? "Верно." : "Пока нет."}\n\nПравильный ответ:\n${card.answer}`
  );
  elements.nextButton.classList.remove("hidden");
  renderUserStats();
  renderSessionNav();
}


function evaluateWrittenAnswer() {
  const card = currentCard();
  if (!card || state.answered[card.id]) {
    return;
  }

  const value = normalize(elements.writtenAnswer.value);
  if (!value) {
    showFeedback("warn", "Сначала напиши свой вариант ответа.");
    return;
  }

  const matched = card.keywords.filter((word) => value.includes(normalize(word)));
  const ratio = matched.length / Math.max(card.keywords.length, 1);
  let tone = "bad";
  let label = "Нужно повторить тему.";
  if (ratio >= 0.6) {
    tone = "good";
    label = "Хорошо. Основные опорные слова на месте.";
  } else if (ratio >= 0.3) {
    tone = "warn";
    label = "Неплохо, но ответ стоит дотянуть.";
  }

  state.answered[card.id] = { mode: "written", ratio };
  updateCardProgress(card.id, {
    seen: true,
    writtenAttempts: (state.progress[card.id]?.writtenAttempts || 0) + 1,
    writtenBest: Math.max(state.progress[card.id]?.writtenBest || 0, ratio),
  });

  showFeedback(
    tone,
    `${label}\n\nСовпало по ключевым словам: ${matched.join(", ") || "пока ничего"}.\n\nЭталонный ответ:\n${card.answer}`
  );
  showSelfMarkButtons();
  renderUserStats();
  renderSessionNav();
}


function showReferenceAnswer() {
  const card = currentCard();
  if (!card) {
    return;
  }

  if (!state.answered[card.id]) {
    state.answered[card.id] = { mode: state.mode, revealed: true };
    updateCardProgress(card.id, { seen: true, revealed: (state.progress[card.id]?.revealed || 0) + 1 });
  }

  showFeedback("warn", `Эталонный ответ:\n${card.answer}`);
  showSelfMarkButtons();
  renderUserStats();
  renderSessionNav();
}


function showSelfMarkButtons() {
  elements.markKnownButton.classList.remove("hidden");
  elements.markReviewButton.classList.remove("hidden");
  elements.nextButton.classList.remove("hidden");
}


function markCard(status) {
  const card = currentCard();
  if (!card) {
    return;
  }

  updateCardProgress(card.id, {
    seen: true,
    selfMarked: status,
    knownMarks: (state.progress[card.id]?.knownMarks || 0) + (status === "known" ? 1 : 0),
    reviewMarks: (state.progress[card.id]?.reviewMarks || 0) + (status === "review" ? 1 : 0),
  });

  state.answered[card.id] = {
    ...(state.answered[card.id] || {}),
    selfMarked: status,
  };

  renderUserStats();
  renderSessionNav();
  goNext();
}


function updateCardProgress(cardId, patch) {
  state.progress[cardId] = {
    ...(state.progress[cardId] || {}),
    ...patch,
    updatedAt: new Date().toISOString(),
  };
  saveProgress();
}


function showFeedback(kind, text) {
  elements.feedback.className = `feedback ${kind}`;
  elements.feedback.textContent = text;
}


function goNext() {
  state.currentIndex += 1;
  if (state.currentIndex >= state.sessionCards.length) {
    renderResult();
    return;
  }
  renderQuestion();
}


function renderResult() {
  elements.resultPanel.classList.remove("hidden");
  const answered = Object.values(state.answered);
  const multiCorrect = answered.filter((item) => item.correct).length;
  const multiDone = answered.filter((item) => item.mode === "multi").length;
  const known = answered.filter((item) => item.selfMarked === "known").length;
  const review = answered.filter((item) => item.selfMarked === "review").length;

  elements.resultTitle.textContent = "Сессия завершена";
  elements.resultText.textContent =
    state.mode === "multi"
      ? `Правильных ответов: ${multiCorrect} из ${Math.max(multiDone, 0)}.`
      : `Ты прошёл ${state.sessionCards.length} вопросов. Отмечено "знаю": ${known}, "повторить": ${review}.`;

  elements.sessionStats.innerHTML = [
    pill(`Режим: ${modeName(state.mode)}`),
    pill(`Пройдено: ${state.sessionCards.length}`),
    pill(`Верных: ${multiCorrect}`),
    pill(`Повторить: ${review}`),
  ].join("");

  elements.questionTitle.textContent = "Готово";
  elements.questionSection.textContent = "Сессия";
  elements.questionProgress.textContent = `${state.sessionCards.length} / ${state.sessionCards.length}`;
  elements.progressFill.style.width = "100%";
  elements.questionText.textContent = "Собери новую сессию или открой нужный вопрос из банка ниже.";
  elements.options.innerHTML = "";
  elements.feedback.className = "feedback hidden";
  elements.nextButton.classList.add("hidden");
  elements.markKnownButton.classList.add("hidden");
  elements.markReviewButton.classList.add("hidden");
  renderSessionNav();
}


function renderUserStats() {
  const values = Object.values(state.progress);
  const seen = values.filter((item) => item.seen).length;
  const multiAttempts = values.reduce((sum, item) => sum + (item.multiAttempts || 0), 0);
  const multiCorrect = values.reduce((sum, item) => sum + (item.multiCorrect || 0), 0);
  const ready = values.filter((item) => (item.knownMarks || 0) > (item.reviewMarks || 0)).length;

  elements.userStats.innerHTML = [
    statCard(seen, "вопросов уже открыто"),
    statCard(multiAttempts ? `${Math.round((multiCorrect / multiAttempts) * 100)}%` : "0%", "точность в тесте"),
    statCard(ready, "тем отмечено как знаю"),
    statCard(data.totalQuestions - ready, "тем еще на повтор"),
  ].join("");
}


function statCard(value, label) {
  return `<div class="stat-card"><strong>${value}</strong><span>${label}</span></div>`;
}


function renderSessionNav() {
  if (!state.sessionCards.length) {
    elements.sessionNav.innerHTML = "<p>Сессия пока не собрана.</p>";
    return;
  }

  elements.sessionNav.innerHTML = state.sessionCards
    .map((card, index) => {
      const answer = state.answered[card.id];
      const classes = [
        "nav-button",
        index === state.currentIndex ? "active" : "",
        answer ? "done" : "",
      ]
        .filter(Boolean)
        .join(" ");

      return `
        <button class="${classes}" data-nav-index="${index}">
          ${index + 1}. ${escapeHtml(card.question)}
        </button>
      `;
    })
    .join("");

  document.querySelectorAll("[data-nav-index]").forEach((button) => {
    button.addEventListener("click", () => {
      state.currentIndex = Number(button.dataset.navIndex);
      renderQuestion();
    });
  });
}


function renderLibrary(filter = "") {
  const query = normalize(filter);
  const items = state.cards.filter((card) => {
    if (!query) {
      return true;
    }
    return normalize(`${card.question} ${card.answer} ${card.section}`).includes(query);
  });

  elements.libraryList.innerHTML = items
    .slice(0, 120)
    .map(
      (card) => `
        <button class="library-item" data-library-id="${card.id}">
          <span>
            <strong>${escapeHtml(card.question)}</strong>
            <span class="meta">${escapeHtml(card.section)}</span>
          </span>
          <span class="meta">Открыть</span>
        </button>
      `
    )
    .join("");

  document.querySelectorAll("[data-library-id]").forEach((button) => {
    button.addEventListener("click", () => {
      const card = state.cards.find((item) => item.id === button.dataset.libraryId);
      if (!card) {
        return;
      }
      state.section = card.section;
      elements.sectionSelect.value = card.section;
      const pool = shuffle(getFilteredCards());
      const index = pool.findIndex((item) => item.id === card.id);
      state.sessionCards = pool;
      state.currentIndex = Math.max(index, 0);
      state.answered = {};
      elements.resultPanel.classList.add("hidden");
      renderQuestion();
      renderSessionNav();
    });
  });
}


function modeName(mode) {
  if (mode === "multi") return "Тест";
  if (mode === "written") return "Самопроверка";
  return "Карточки";
}


function escapeHtml(text) {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}


document.querySelectorAll(".mode-button").forEach((button) => {
  button.addEventListener("click", () => setMode(button.dataset.mode));
});

elements.sectionSelect.addEventListener("change", (event) => {
  state.section = event.target.value;
  buildSession();
});

elements.countSelect.addEventListener("change", (event) => {
  state.count = Number(event.target.value);
  buildSession();
});

elements.restartButton.addEventListener("click", buildSession);
elements.nextButton.addEventListener("click", goNext);
elements.checkWrittenButton.addEventListener("click", evaluateWrittenAnswer);
elements.showWrittenAnswerButton.addEventListener("click", showReferenceAnswer);
elements.showFlashAnswerButton.addEventListener("click", showReferenceAnswer);
elements.markKnownButton.addEventListener("click", () => markCard("known"));
elements.markReviewButton.addEventListener("click", () => markCard("review"));
elements.searchInput.addEventListener("input", (event) => renderLibrary(event.target.value));

populateFilters();
renderDatasetStats();
renderUserStats();
renderLibrary();
buildSession();
