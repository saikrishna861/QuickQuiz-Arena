/* ==========================================================================
   QUICKQUIZ ARENA — script.js
   Core concepts demonstrated: array shuffling (Fisher-Yates), setInterval/
   clearInterval timers, DOM manipulation, event listeners, localStorage.
   ========================================================================== */

/* --------------------------------------------------------------------------
   1. QUESTION POOL
   A static array of question objects. Ten questions live here; each quiz
   attempt randomly draws 5 of them (see getQuizQuestions()).
   -------------------------------------------------------------------------- */
const QUESTION_POOL = [
  {
    question: "Which HTML tag is used to link an external CSS file?",
    options: ["<style>", "<script>", "<link>", "<css>"],
    correctAnswer: "<link>",
  },
  {
    question: "What does CSS stand for?",
    options: [
      "Cascading Style Sheets",
      "Computer Style Sheets",
      "Creative Style System",
      "Colorful Style Sheets",
    ],
    correctAnswer: "Cascading Style Sheets",
  },
  {
    question: "Which JavaScript method adds a new element to the end of an array?",
    options: ["push()", "pop()", "shift()", "concat()"],
    correctAnswer: "push()",
  },
  {
    question: "In JavaScript, what keyword declares a block-scoped variable?",
    options: ["var", "let", "global", "static"],
    correctAnswer: "let",
  },
  {
    question: "Which HTTP status code means 'Not Found'?",
    options: ["200", "301", "404", "500"],
    correctAnswer: "404",
  },
  {
    question: "What does the 'DOM' stand for?",
    options: [
      "Document Object Model",
      "Data Object Management",
      "Display Output Mode",
      "Document Ordering Method",
    ],
    correctAnswer: "Document Object Model",
  },
  {
    question: "Which CSS property controls the space between an element's border and its content?",
    options: ["margin", "padding", "spacing", "gap"],
    correctAnswer: "padding",
  },
  {
    question: "Which array method creates a new array with the results of calling a function on every element?",
    options: ["forEach()", "map()", "filter()", "reduce()"],
    correctAnswer: "map()",
  },
  {
    question: "What symbol is used for comments in JavaScript (single line)?",
    options: ["#", "//", "<!-- -->", "**"],
    correctAnswer: "//",
  },
  {
    question: "Which storage API keeps data in the browser with no expiration date?",
    options: ["sessionStorage", "cookies", "localStorage", "cacheStorage"],
    correctAnswer: "localStorage",
  },
];

/* --------------------------------------------------------------------------
   2. CONFIGURATION
   -------------------------------------------------------------------------- */
const QUESTIONS_PER_ROUND = 5;
const SECONDS_PER_QUESTION = 20;
const LEADERBOARD_KEY = "quickquiz_leaderboard";
const LEADERBOARD_MAX_ENTRIES = 10;
const TIMER_RING_CIRCUMFERENCE = 213.6; // 2 * PI * r (r = 34, matches styles.css)

/* --------------------------------------------------------------------------
   3. STATE
   Kept in one object so every function has a single source of truth.
   -------------------------------------------------------------------------- */
const state = {
  roundQuestions: [], // the 5 shuffled questions for this attempt
  currentIndex: 0, // which question we're on
  score: 0,
  timeLeft: SECONDS_PER_QUESTION,
  timerId: null, // setInterval handle, needed for clearInterval
  answerLocked: false, // prevents double-answering / late clicks
};

/* --------------------------------------------------------------------------
   4. DOM REFERENCES
   -------------------------------------------------------------------------- */
const screens = {
  start: document.getElementById("start-screen"),
  quiz: document.getElementById("quiz-screen"),
  end: document.getElementById("end-screen"),
  leaderboard: document.getElementById("leaderboard-screen"),
};

const progressLabel = document.getElementById("progress-label");
const progressFill = document.getElementById("progress-fill");
const timerRingFg = document.getElementById("timer-ring-fg");
const timerNumber = document.getElementById("timer-number");
const liveScoreEl = document.getElementById("live-score");
const questionTextEl = document.getElementById("question-text");
const optionsContainer = document.getElementById("options-container");
const feedbackMsg = document.getElementById("feedback-msg");

const finalScoreEl = document.getElementById("final-score");
const finalRemarkEl = document.getElementById("final-remark");
const playerNameInput = document.getElementById("player-name");

const leaderboardList = document.getElementById("leaderboard-list");
const leaderboardEmpty = document.getElementById("leaderboard-empty");

/* --------------------------------------------------------------------------
   5. SCREEN NAVIGATION
   Simple show/hide by toggling the "active" class — no page reloads needed.
   -------------------------------------------------------------------------- */
function showScreen(name) {
  Object.values(screens).forEach((el) => el.classList.remove("active"));
  screens[name].classList.add("active");
}

/* --------------------------------------------------------------------------
   6. FISHER-YATES SHUFFLE
   Shuffles a copy of the array in place and returns it. Used both for
   picking which 5 questions appear, and for shuffling each question's
   answer choices.
   -------------------------------------------------------------------------- */
function shuffleArray(array) {
  const result = [...array]; // don't mutate the original
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]]; // swap
  }
  return result;
}

/* --------------------------------------------------------------------------
   7. BUILD A FRESH ROUND
   Picks QUESTIONS_PER_ROUND random questions from the pool (via shuffle +
   slice) and shuffles each one's options so the correct answer isn't
   always in the same position.
   -------------------------------------------------------------------------- */
function getQuizQuestions() {
  return shuffleArray(QUESTION_POOL)
    .slice(0, QUESTIONS_PER_ROUND)
    .map((q) => ({
      question: q.question,
      correctAnswer: q.correctAnswer,
      options: shuffleArray(q.options),
    }));
}

/* --------------------------------------------------------------------------
   8. START QUIZ
   Resets state, builds a new round, and shows the first question.
   -------------------------------------------------------------------------- */
function startQuiz() {
  state.roundQuestions = getQuizQuestions();
  state.currentIndex = 0;
  state.score = 0;
  liveScoreEl.textContent = "0";

  showScreen("quiz");
  showQuestion();
}

/* --------------------------------------------------------------------------
   9. SHOW QUESTION
   Renders the current question's text and option buttons, then (re)starts
   the countdown timer for it.
   -------------------------------------------------------------------------- */
function showQuestion() {
  state.answerLocked = false;
  feedbackMsg.textContent = "";

  const q = state.roundQuestions[state.currentIndex];
  const questionNumber = state.currentIndex + 1;

  // --- progress bar + label ---
  progressLabel.textContent = `Question ${questionNumber} of ${QUESTIONS_PER_ROUND}`;
  progressFill.style.width = `${(questionNumber / QUESTIONS_PER_ROUND) * 100}%`;

  // --- question text ---
  questionTextEl.textContent = q.question;

  // --- option buttons, built dynamically with forEach ---
  optionsContainer.innerHTML = "";
  q.options.forEach((optionText) => {
    const btn = document.createElement("button");
    btn.className = "option-btn";
    btn.textContent = optionText;
    btn.type = "button";
    btn.addEventListener("click", () => selectOption(optionText, btn));
    optionsContainer.appendChild(btn);
  });

  startTimer();
}

/* --------------------------------------------------------------------------
   10. TIMER
   Uses setInterval to tick every second, updating the numeric readout and
   the SVG ring's stroke-dashoffset to visually drain it. clearInterval is
   called whenever the question ends (answered or time-out) to avoid leaks.
   -------------------------------------------------------------------------- */
function startTimer() {
  state.timeLeft = SECONDS_PER_QUESTION;
  updateTimerDisplay();

  clearInterval(state.timerId); // safety: clear any previous timer first
  state.timerId = setInterval(() => {
    state.timeLeft--;
    updateTimerDisplay();

    if (state.timeLeft <= 0) {
      clearInterval(state.timerId);
      handleTimeUp();
    }
  }, 1000);
}

function updateTimerDisplay() {
  timerNumber.textContent = state.timeLeft;

  // Drain the ring proportionally to time remaining.
  const fraction = state.timeLeft / SECONDS_PER_QUESTION;
  const offset = TIMER_RING_CIRCUMFERENCE * (1 - fraction);
  timerRingFg.style.strokeDashoffset = offset;

  // Color feedback as time runs low.
  timerRingFg.classList.remove("warn", "danger");
  if (state.timeLeft <= 5) {
    timerRingFg.classList.add("danger");
  } else if (state.timeLeft <= 10) {
    timerRingFg.classList.add("warn");
  }
}

function handleTimeUp() {
  if (state.answerLocked) return; // already answered right as time hit 0
  feedbackMsg.textContent = "Time's up!";
  feedbackMsg.style.color = "var(--accent-red)";
  lockOptions(null); // null = no option was chosen by the player
  scheduleNextQuestion();
}

/* --------------------------------------------------------------------------
   11. SELECT OPTION
   Handles a player clicking an answer: stops the timer, shows green/red
   feedback immediately, updates the score, then advances.
   -------------------------------------------------------------------------- */
function selectOption(chosenText, chosenBtn) {
  if (state.answerLocked) return; // ignore double-clicks
  clearInterval(state.timerId);

  const isCorrect = chosenText === state.roundQuestions[state.currentIndex].correctAnswer;

  if (isCorrect) {
    state.score++;
    liveScoreEl.textContent = state.score;
    chosenBtn.classList.add("correct");
    feedbackMsg.textContent = "Correct!";
    feedbackMsg.style.color = "var(--accent-teal)";
  } else {
    chosenBtn.classList.add("incorrect");
    feedbackMsg.textContent = "Incorrect.";
    feedbackMsg.style.color = "var(--accent-red)";
  }

  lockOptions(chosenBtn);
  scheduleNextQuestion();
}

/* Disable all option buttons and reveal the correct one, regardless of
   whether the player answered or the timer ran out. */
function lockOptions(chosenBtn) {
  state.answerLocked = true;
  const correctAnswer = state.roundQuestions[state.currentIndex].correctAnswer;

  Array.from(optionsContainer.children).forEach((btn) => {
    btn.disabled = true;
    if (btn.textContent === correctAnswer && btn !== chosenBtn) {
      btn.classList.add("correct");
    }
  });
}

/* Pause briefly so the player can see the feedback color, then move on. */
function scheduleNextQuestion() {
  setTimeout(() => {
    state.currentIndex++;
    if (state.currentIndex < state.roundQuestions.length) {
      showQuestion();
    } else {
      endQuiz();
    }
  }, 1200);
}

/* --------------------------------------------------------------------------
   12. END QUIZ
   Shows the final score screen with a short performance remark.
   -------------------------------------------------------------------------- */
function endQuiz() {
  clearInterval(state.timerId);
  finalScoreEl.textContent = `${state.score} / ${QUESTIONS_PER_ROUND}`;

  const ratio = state.score / QUESTIONS_PER_ROUND;
  let remark;
  if (ratio === 1) remark = "Flawless round. Perfect score.";
  else if (ratio >= 0.8) remark = "Sharp reflexes — almost flawless.";
  else if (ratio >= 0.5) remark = "Solid effort. Room to climb the board.";
  else remark = "Rough round — the clock got the better of you.";
  finalRemarkEl.textContent = remark;

  playerNameInput.value = "";
  showScreen("end");
}

/* --------------------------------------------------------------------------
   13. LEADERBOARD (localStorage)
   Scores are stored as an array of {name, score} objects, sorted
   descending by score, capped at LEADERBOARD_MAX_ENTRIES.
   -------------------------------------------------------------------------- */
function getLeaderboard() {
  const raw = localStorage.getItem(LEADERBOARD_KEY);
  try {
    return raw ? JSON.parse(raw) : [];
  } catch {
    return []; // corrupted data safety net
  }
}

function saveScore() {
  const name = playerNameInput.value.trim().toUpperCase() || "ANON";
  const leaderboard = getLeaderboard();

  leaderboard.push({ name, score: state.score });

  // Sort highest-first, keep only the top N entries.
  const trimmed = leaderboard
    .sort((a, b) => b.score - a.score)
    .slice(0, LEADERBOARD_MAX_ENTRIES);

  localStorage.setItem(LEADERBOARD_KEY, JSON.stringify(trimmed));
  renderLeaderboard();
  showScreen("leaderboard");
}

function clearLeaderboard() {
  localStorage.removeItem(LEADERBOARD_KEY);
  renderLeaderboard();
}

function renderLeaderboard() {
  const leaderboard = getLeaderboard();
  leaderboardList.innerHTML = "";

  if (leaderboard.length === 0) {
    leaderboardEmpty.style.display = "block";
    return;
  }
  leaderboardEmpty.style.display = "none";

  leaderboard.forEach((entry, index) => {
    const li = document.createElement("li");
    if (index === 0) li.classList.add("top-rank");

    const rank = document.createElement("span");
    rank.className = "rank";
    rank.textContent = `#${index + 1}`;

    const name = document.createElement("span");
    name.className = "lb-name";
    name.textContent = entry.name;

    const score = document.createElement("span");
    score.className = "lb-score mono";
    score.textContent = `${entry.score}/${QUESTIONS_PER_ROUND}`;

    li.append(rank, name, score);
    leaderboardList.appendChild(li);
  });
}

/* --------------------------------------------------------------------------
   14. EVENT LISTENERS
   Wires up every button across the four screens.
   -------------------------------------------------------------------------- */
document.getElementById("start-btn").addEventListener("click", startQuiz);
document.getElementById("play-again-btn").addEventListener("click", startQuiz);
document.getElementById("restart-from-leaderboard-btn").addEventListener("click", startQuiz);

document.getElementById("view-leaderboard-btn").addEventListener("click", () => {
  renderLeaderboard();
  showScreen("leaderboard");
});
document.getElementById("goto-leaderboard-btn").addEventListener("click", () => {
  renderLeaderboard();
  showScreen("leaderboard");
});

document.getElementById("save-score-btn").addEventListener("click", saveScore);
document.getElementById("clear-leaderboard-btn").addEventListener("click", clearLeaderboard);
document.getElementById("back-to-start-btn").addEventListener("click", () => showScreen("start"));

// Allow pressing Enter in the name field to save the score.
playerNameInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") saveScore();
});

/* --------------------------------------------------------------------------
   15. INITIAL RENDER
   -------------------------------------------------------------------------- */
renderLeaderboard();
