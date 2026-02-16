const LEVELS = [
  { level: 1, count: 5, timeLimit: 5 },
  { level: 2, count: 10, timeLimit: 10 },
  { level: 3, count: 15, timeLimit: 15 },
  { level: 4, count: 20, timeLimit: 20 },
  { level: 5, count: 25, timeLimit: 25 },
  { level: 6, count: 30, timeLimit: 30 },
];

const RECORD_KEY = "number_game_records_v1";

const boardEl = document.querySelector("#board");
const levelTextEl = document.querySelector("#levelText");
const timeTextEl = document.querySelector("#timeText");
const scoreTextEl = document.querySelector("#scoreText");
const recordListEl = document.querySelector("#recordList");
const modalEl = document.querySelector("#modal");
const modalTitleEl = document.querySelector("#modalTitle");
const modalMessageEl = document.querySelector("#modalMessage");
const modalScoreEl = document.querySelector("#modalScore");

const sounds = {
  bgm: new Audio("assets/audio/bgm.mp3"),
  gameOver: new Audio("assets/audio/game-over.mp3"),
  gameClear: new Audio("assets/audio/game-clear.mp3"),
  nextLevel: new Audio("assets/audio/next-level.mp3"),
  correct: new Audio("assets/audio/correct.mp3"),
  wrong: new Audio("assets/audio/wrong.mp3"),
};

const startBtn = document.querySelector("#startBtn");
const restartBtn = document.querySelector("#restartBtn");
const modalRestartBtn = document.querySelector("#modalRestartBtn");
const quitBtn = document.querySelector("#quitBtn");
const clearRecordBtn = document.querySelector("#clearRecordBtn");
const shareBtn = document.querySelector("#shareBtn");

sounds.bgm.loop = true;
sounds.bgm.volume = 0.22;
sounds.correct.volume = 0.65;
sounds.wrong.volume = 0.65;
sounds.nextLevel.volume = 0.75;
sounds.gameOver.volume = 0.75;
sounds.gameClear.volume = 0.8;

const state = {
  isPlaying: false,
  levelIndex: -1,
  timeLeft: 0,
  timerId: null,
  nextLevelTimeoutId: null,
  score: 0,
  targetOrder: [],
  targetCursor: 0,
  clearedLevels: 0,
  records: [],
};

function getBestScore() {
  const recordBest = state.records.reduce((max, record) => Math.max(max, record.score), 0);
  return Math.max(recordBest, state.score);
}

function getShareUrl() {
  const isLocal = window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";
  if (isLocal) {
    return "https://jeongwooooooo.github.io/numbergame/";
  }
  return window.location.href;
}

async function shareGame() {
  const bestScore = getBestScore();
  const shareUrl = getShareUrl();
  const shareText = `내 최고점수 ${bestScore}점!\n큰 숫자부터 누르는 숫자게임 도전해봐!\n${shareUrl}`;

  if (navigator.share) {
    try {
      await navigator.share({
        title: "숫자게임 도전장",
        text: shareText,
        url: shareUrl,
      });
      return;
    } catch (error) {
      if (error.name === "AbortError") {
        return;
      }
    }
  }

  if (navigator.clipboard && navigator.clipboard.writeText) {
    try {
      await navigator.clipboard.writeText(shareText);
      alert("공유 문구가 복사되었습니다. 카카오톡/메시지에 붙여넣어 공유하세요.");
      return;
    } catch (error) {
      // fallback to prompt below
    }
  }

  window.prompt("아래 문구를 복사해 공유하세요.", shareText);
}

function setBoardPlaceholder(text) {
  boardEl.innerHTML = `<p class="board-placeholder">${text}</p>`;
}

function shuffle(arr) {
  const cloned = [...arr];
  for (let i = cloned.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [cloned[i], cloned[j]] = [cloned[j], cloned[i]];
  }
  return cloned;
}

function generateNumbers(count) {
  const picked = new Set();
  while (picked.size < count) {
    picked.add(Math.floor(Math.random() * 100) + 1);
  }
  return Array.from(picked);
}

function updateStatus() {
  if (state.levelIndex >= 0) {
    levelTextEl.textContent = `${state.levelIndex + 1} / ${LEVELS.length}`;
  } else {
    levelTextEl.textContent = "-";
  }

  timeTextEl.textContent = state.isPlaying ? `${state.timeLeft}초` : "-";
  scoreTextEl.textContent = String(state.score);
}

function disableBoardButtons() {
  const buttons = boardEl.querySelectorAll("button");
  buttons.forEach((button) => {
    button.disabled = true;
  });
}

function renderBoard() {
  const shuffled = shuffle(state.targetOrder);
  boardEl.innerHTML = "";

  shuffled.forEach((num) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "number-btn";
    button.dataset.value = String(num);
    button.textContent = String(num);
    button.addEventListener("click", onNumberClick);
    boardEl.appendChild(button);
  });
}

function stopTimer() {
  if (state.timerId) {
    clearInterval(state.timerId);
    state.timerId = null;
  }
}

function stopNextLevelTimeout() {
  if (state.nextLevelTimeoutId) {
    clearTimeout(state.nextLevelTimeoutId);
    state.nextLevelTimeoutId = null;
  }
}

function playSfx(sound) {
  sound.currentTime = 0;
  sound.play().catch(() => {});
}

function startBgm() {
  sounds.bgm.currentTime = 0;
  sounds.bgm.play().catch(() => {});
}

function stopBgm() {
  sounds.bgm.pause();
  sounds.bgm.currentTime = 0;
}

function startTimer(seconds) {
  state.timeLeft = seconds;
  updateStatus();

  state.timerId = setInterval(() => {
    state.timeLeft -= 1;

    if (state.timeLeft <= 0) {
      state.timeLeft = 0;
      updateStatus();
      endGame("시간이 종료되었습니다.");
      return;
    }

    updateStatus();
  }, 1000);
}

function saveRecord() {
  const record = {
    score: state.score,
    clearedLevels: state.clearedLevels,
    playedAt: new Date().toISOString(),
  };

  state.records.push(record);
  state.records.sort((a, b) => b.score - a.score || (a.playedAt < b.playedAt ? 1 : -1));
  state.records = state.records.slice(0, 20);
  localStorage.setItem(RECORD_KEY, JSON.stringify(state.records));
}

function renderRecords() {
  recordListEl.innerHTML = "";

  if (!state.records.length) {
    const empty = document.createElement("li");
    empty.textContent = "아직 기록이 없습니다.";
    recordListEl.appendChild(empty);
    return;
  }

  state.records.forEach((record, index) => {
    const item = document.createElement("li");
    item.className = "record-line";
    const when = new Date(record.playedAt).toLocaleString("ko-KR", {
      dateStyle: "short",
      timeStyle: "short",
    });
    item.innerHTML = `<span>#${index + 1} | ${when} | ${record.clearedLevels}단계</span><span>${record.score}점</span>`;
    recordListEl.appendChild(item);
  });
}

function showModal(title, message) {
  modalTitleEl.textContent = title;
  modalMessageEl.textContent = message;
  modalScoreEl.textContent = `${state.score}점`;
  modalEl.classList.remove("hidden");
}

function hideModal() {
  modalEl.classList.add("hidden");
}

function endGame(reason, isClear = false) {
  stopTimer();
  stopNextLevelTimeout();
  stopBgm();
  state.isPlaying = false;
  disableBoardButtons();
  updateStatus();
  saveRecord();
  renderRecords();

  if (isClear) {
    playSfx(sounds.gameClear);
  } else {
    playSfx(sounds.gameOver);
  }

  const title = isClear ? "게임 클리어" : "게임 종료";
  const message = `${reason}\n도달 단계: ${state.clearedLevels}단계`;
  showModal(title, message);
}

function startLevel(levelIndex) {
  const level = LEVELS[levelIndex];

  state.levelIndex = levelIndex;
  state.targetOrder = generateNumbers(level.count).sort((a, b) => b - a);
  state.targetCursor = 0;
  state.isPlaying = true;

  if (levelIndex > 0) {
    playSfx(sounds.nextLevel);
  }

  renderBoard();
  startTimer(level.timeLimit);
  updateStatus();
}

function finishLevel() {
  stopTimer();
  state.isPlaying = false;
  disableBoardButtons();

  const currentLevel = LEVELS[state.levelIndex];
  const levelBonus = currentLevel.level * 100;
  const timeBonus = state.timeLeft * 100;

  state.score += levelBonus + timeBonus;
  state.clearedLevels = currentLevel.level;
  updateStatus();

  if (state.levelIndex === LEVELS.length - 1) {
    endGame("모든 레벨을 통과했습니다.", true);
    return;
  }

  state.nextLevelTimeoutId = setTimeout(() => {
    state.nextLevelTimeoutId = null;
    startLevel(state.levelIndex + 1);
  }, 700);
}

function onNumberClick(event) {
  if (!state.isPlaying) {
    return;
  }

  const button = event.currentTarget;
  const clicked = Number(button.dataset.value);
  const expected = state.targetOrder[state.targetCursor];

  if (clicked === expected) {
    playSfx(sounds.correct);
    button.classList.add("correct");
    button.disabled = true;
    state.score += 10;
    state.targetCursor += 1;
    updateStatus();

    if (state.targetCursor === state.targetOrder.length) {
      finishLevel();
    }
    return;
  }

  playSfx(sounds.wrong);
  button.classList.add("wrong");
  setTimeout(() => button.classList.remove("wrong"), 220);
}

function resetGameState() {
  stopTimer();
  stopNextLevelTimeout();
  state.isPlaying = false;
  state.levelIndex = -1;
  state.timeLeft = 0;
  state.score = 0;
  state.targetOrder = [];
  state.targetCursor = 0;
  state.clearedLevels = 0;
  updateStatus();
}

function startGame() {
  hideModal();
  resetGameState();
  startBgm();
  startLevel(0);
}

function resetToLobby() {
  hideModal();
  resetGameState();
  stopBgm();
  setBoardPlaceholder("게임 시작 버튼을 누르면 숫자가 나타납니다.");
}

function loadRecords() {
  try {
    const loaded = JSON.parse(localStorage.getItem(RECORD_KEY));
    state.records = Array.isArray(loaded) ? loaded : [];
  } catch (error) {
    state.records = [];
  }
}

startBtn.addEventListener("click", startGame);
restartBtn.addEventListener("click", startGame);
modalRestartBtn.addEventListener("click", startGame);
quitBtn.addEventListener("click", resetToLobby);

clearRecordBtn.addEventListener("click", () => {
  state.records = [];
  localStorage.removeItem(RECORD_KEY);
  renderRecords();
});
shareBtn.addEventListener("click", shareGame);

loadRecords();
renderRecords();
resetToLobby();
