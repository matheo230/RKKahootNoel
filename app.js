
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";

import {
  getAuth,
  signInAnonymously
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

import { firebaseConfig } from "./firebase-config.js";
import { QUESTIONS } from "./questions.js";

// ==========================================
// CONFIGURATION
// ==========================================

const API_URL =
  "https://crimson-hat-19b5.bougelet-matheo-3ac.workers.dev/api";

const $ = id => document.getElementById(id);

const views = [
  "homeView",
  "hostView",
  "joinView",
  "lobbyView",
  "gameView",
  "resultsView"
];

let auth;
let authReady;

let roomCode = "";
let playerId = "";
let isHost = false;

let roomData = null;

let pollHandle = null;
let tickHandle = null;

let localDeadline = 0;
let polling = false;
let revealInProgress = false;
let lastPollError = false;

// ==========================================
// OUTILS
// ==========================================

function show(view) {
  views.forEach(id => {
    $(id).classList.toggle("active", id === view);
  });
}

function toast(message) {
  const el = $("toast");

  if (!el) {
    console.log(message);
    return;
  }

  el.textContent = message;
  el.classList.add("show");

  setTimeout(() => el.classList.remove("show"), 2200);
}

function cleanName(value) {
  return String(value || "")
    .trim()
    .replace(/[.#$[\]/]/g, "")
    .slice(0, 18);
}

function shuffle(list) {
  const a = [...list];

  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }

  return a;
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));
}

function isConfigured() {
  return Boolean(
    firebaseConfig.apiKey &&
    !firebaseConfig.apiKey.startsWith("REMPLACE") &&
    firebaseConfig.databaseURL &&
    !firebaseConfig.databaseURL.includes("TON-PROJET")
  );
}

function err(id, message) {
  $(id).textContent = message;
}

function stopSubscription() {
  if (pollHandle) clearInterval(pollHandle);
  if (tickHandle) clearInterval(tickHandle);

  pollHandle = null;
  tickHandle = null;
  polling = false;
}

// ==========================================
// AUTHENTIFICATION
// ==========================================

async function waitForAuth() {
  try {
    await authReady;

    if (!auth.currentUser) {
      throw new Error("Utilisateur non authentifié.");
    }

    playerId = auth.currentUser.uid;

    return true;

  } catch (error) {
    console.error(error);
    toast("Impossible de se connecter à Firebase.");

    return false;
  }
}

// ==========================================
// COMMUNICATION AVEC LE WORKER
// ==========================================

async function api(action, data = {}) {
  await waitForAuth();

  const token = await auth.currentUser.getIdToken();

  const result = await fetch(API_URL, {
    method: "POST",

    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${token}`
    },

    body: JSON.stringify({
      action,
      ...data
    })
  });

  const response = await result.json();

  if (!result.ok) {
    throw new Error(
      response.error || "Erreur de communication avec le serveur."
    );
  }

  return response;
}

// ==========================================
// RECEPTION DES DONNEES
// ==========================================

function applyRoom(data) {
  if (!data) return;

  roomData = data;

  isHost = roomData.hostId === playerId;

  if (roomData.phase === "question") {
    revealInProgress = false;
  }

  renderRoom();
}

function subscribeRoom() {
  stopSubscription();

  pollRoom();

  pollHandle = setInterval(pollRoom, 1200);
}

async function pollRoom() {
  if (!roomCode || polling) return;

  polling = true;

  try {
    const result = await api("state", {
      code: roomCode
    });

    lastPollError = false;

    applyRoom(result.room);

  } catch (error) {
    console.error("Erreur de synchronisation :", error);

    if (!lastPollError) {
      toast("Connexion interrompue. Vérifie Internet.");
      lastPollError = true;
    }

  } finally {
    polling = false;
  }
}

// ==========================================
// AFFICHAGE DES PAGES
// ==========================================

function renderRoom() {
  if (!roomData) return;

  if (roomData.phase === "lobby") {
    renderLobby();
    show("lobbyView");
  }

  else if (
    roomData.phase === "question" ||
    roomData.phase === "reveal"
  ) {
    renderGame();
    show("gameView");
  }

  else if (roomData.phase === "finished") {
    renderResults();
    show("resultsView");
  }
}

// ==========================================
// SALLE D'ATTENTE
// ==========================================

function renderLobby() {
  $("roomCode").textContent = roomCode;

  $("lobbySettings").textContent =
    `${roomData.questionIds.length} questions · ${roomData.secondsPerQuestion} secondes par question`;

  const players = Object.values(roomData.players || {})
    .sort((a, b) => a.joinedAt - b.joinedAt);

  $("playerCount").textContent = players.length;

  $("playerList").innerHTML = players.map(p =>
    `<span class="player-chip">
      🎄 ${escapeHtml(p.name)}${p.isHost ? " 👑" : ""}
    </span>`
  ).join("");

  $("startGame").classList.toggle("hidden", !isHost);

  $("lobbyMessage").textContent = isHost
    ? "Quand tout le monde est prêt, lance la partie !"
    : "Tu es dans le salon. Attends que l'hôte lance la partie.";
}

// ==========================================
// AFFICHAGE DU JEU
// ==========================================

function renderGame() {
  const qIndex = roomData.currentIndex || 0;
  const questionId = roomData.questionIds[qIndex];
  const q = QUESTIONS[questionId];

  if (!q) {
    toast("Question introuvable.");
    return;
  }

  $("gameRoomCode").textContent = roomCode;

  $("questionProgress").textContent =
    `Question ${qIndex + 1} / ${roomData.questionIds.length}`;

  $("questionNumber").textContent =
    `QUESTION ${qIndex + 1}`;

  $("questionCategory").textContent =
    q.category.toUpperCase();

  $("questionText").textContent = q.question;

  $("myScore").textContent =
    roomData.players?.[playerId]?.score || 0;

  const answers = roomData.answers || {};
  const answerCount = Object.keys(answers).length;

  $("answeredCount").textContent =
    `${answerCount} réponse(s)`;

  $("hostControls").classList.toggle("hidden", !isHost);

  $("revealNow").classList.toggle(
    "hidden",
    !isHost || roomData.phase !== "question"
  );

  $("nextQuestion").classList.toggle(
    "hidden",
    !isHost || roomData.phase !== "reveal"
  );

  const mine = answers[playerId];

  const correctIndex = roomData.correctIndex;

  [...$("answerGrid").querySelectorAll(".answer")].forEach((button, i) => {
    button.querySelector("b").textContent = q.answers[i];

    button.disabled =
      roomData.phase !== "question" || Boolean(mine);

    button.classList.remove("correct", "wrong");

    if (roomData.phase === "reveal") {
      button.disabled = true;

      if (i === correctIndex) {
        button.classList.add("correct");
      }

      if (mine?.choice === i && i !== correctIndex) {
        button.classList.add("wrong");
      }
    }
  });

  const feedback = $("answerFeedback");

  feedback.className = "feedback";

  if (roomData.phase === "reveal") {
    const correctCount = Object.values(answers)
      .filter(a => a.correct).length;

    feedback.classList.add(mine?.correct ? "good" : "bad");

    const playerResults = Object.entries(answers)
      .map(([id, answer]) => ({
        name: roomData.players?.[id]?.name || "Joueur",
        points: answer.points || 0,
        correct: answer.correct
      }))
      .sort((a, b) => b.points - a.points);

    const resultsHtml = playerResults.map(p =>
      `<div>
        ${escapeHtml(p.name)} :
        ${p.correct ? "✅" : "❌"}
        +${p.points} pts
      </div>`
    ).join("");

    feedback.innerHTML =
      `<strong>Bonne réponse : ${escapeHtml(q.answers[correctIndex])}</strong>
       <p>${correctCount} bonne(s) réponse(s)</p>
       <hr>
       ${resultsHtml || "Aucune réponse enregistrée."}`;

    $("gameStatus").textContent = "Résultats de la question !";
  }

  else if (mine) {
    feedback.textContent = "Réponse enregistrée !";
    feedback.classList.add("good");

    $("gameStatus").textContent =
      "Bien joué, attends la révélation.";
  }

  else {
    feedback.textContent = "";
    $("gameStatus").textContent = "Choisis ta réponse !";
  }

  localDeadline =
    (roomData.questionStartedAt || Date.now()) +
    roomData.secondsPerQuestion * 1000;

  if (!tickHandle) {
    tickHandle = setInterval(updateTimer, 200);
  }

  updateTimer();
}

// ==========================================
// CHRONOMETRE
// ==========================================

function updateTimer() {
  if (!roomData) return;

  if (roomData.phase !== "question") {
    $("timerBar").style.width = "0%";
    return;
  }

  const duration = roomData.secondsPerQuestion * 1000;

  const remaining = Math.max(
    0,
    localDeadline - Date.now()
  );

  $("timerBar").style.width =
    `${remaining / duration * 100}%`;

  if (remaining <= 0) {
    $("gameStatus").textContent = "Temps écoulé !";
  }
}

// ==========================================
// CREER UNE PARTIE
// ==========================================

async function createRoom() {
  err("hostError", "");

  if (!isConfigured()) {
    err("hostError", "Firebase n'est pas configuré.");
    return;
  }

  if (!await waitForAuth()) return;

  const name =
    cleanName($("hostName").value) || "Hôte";

  const count = Number($("questionCount").value);
  const seconds = Number($("secondsPerQuestion").value);

  if (
    ![10, 20, 30, 50, 100].includes(count) ||
    ![10, 15, 20, 30].includes(seconds)
  ) {
    err("hostError", "Vérifie le nombre de questions et la durée.");
    return;
  }

  const ids = shuffle(
    QUESTIONS.map((_, i) => i)
  ).slice(0, count);

  try {
    const result = await api("create", {
      name,
      count,
      seconds,
      questionIds: ids
    });

    roomCode = result.code;

    isHost = true;

    applyRoom(result.room);

    subscribeRoom();

    toast("Salon créé !");

  } catch (error) {
    console.error(error);
    err("hostError", error.message);
  }
}

// ==========================================
// REJOINDRE UNE PARTIE
// ==========================================

async function joinRoom() {
  err("joinError", "");

  const code =
    $("joinCode").value.trim().toUpperCase();

  const name =
    cleanName($("playerName").value);

  if (!/^[A-Z0-9]{6}$/.test(code)) {
    err("joinError", "Le code doit contenir 6 caractères.");
    return;
  }

  if (!name) {
    err("joinError", "Choisis un pseudonyme.");
    return;
  }

  if (!isConfigured()) {
    err("joinError", "Firebase n'est pas configuré.");
    return;
  }

  if (!await waitForAuth()) return;

  try {
    const result = await api("join", {
      code,
      name
    });

    roomCode = result.code;

    isHost = false;

    applyRoom(result.room);

    subscribeRoom();

    toast("Tu as rejoint le salon !");

  } catch (error) {
    console.error(error);
    err("joinError", error.message);
  }
}

// ==========================================
// LANCER LA PARTIE
// ==========================================

async function startGame() {
  if (!isHost || !roomData) return;

  try {
    const result = await api("start", {
      code: roomCode
    });

    applyRoom(result.room);

  } catch (error) {
    console.error(error);
    toast(error.message);
  }
}

// ==========================================
// REPONDRE A UNE QUESTION
// ==========================================

async function submitAnswer(choice) {
  if (
    !roomData ||
    roomData.phase !== "question" ||
    roomData.answers?.[playerId]
  ) return;

  if (!Number.isInteger(choice) || choice < 0 || choice > 3) {
    return;
  }

  const buttons = [
    ...$("answerGrid").querySelectorAll(".answer")
  ];

  buttons.forEach(button => button.disabled = true);

  try {
    const result = await api("answer", {
      code: roomCode,
      choice
    });

    applyRoom(result.room);

    toast(`Réponse enregistrée : ${result.points} points`);

  } catch (error) {
    console.error(error);
    toast(error.message);

    await pollRoom();
  }
}

// ==========================================
// REVELER LA REPONSE
// ==========================================

async function revealQuestion() {
  if (
    !isHost ||
    roomData?.phase !== "question" ||
    revealInProgress
  ) return;

  revealInProgress = true;

  try {
    const result = await api("reveal", {
      code: roomCode
    });

    applyRoom(result.room);

  } catch (error) {
    revealInProgress = false;
    console.error(error);
    toast(error.message);
  }
}

// ==========================================
// QUESTION SUIVANTE
// ==========================================

async function nextQuestion() {
  if (!isHost || roomData?.phase !== "reveal") return;

  try {
    const result = await api("next", {
      code: roomCode
    });

    applyRoom(result.room);

  } catch (error) {
    console.error(error);
    toast(error.message);
  }
}

// ==========================================
// RESULTATS ET PODIUM
// ==========================================

function renderResults() {
  const players = Object.entries(roomData.players || {})
    .map(([id, p]) => ({ ...p, id }))
    .sort((a, b) =>
      b.score - a.score ||
      a.name.localeCompare(b.name)
    );

  const top = players.slice(0, 3);

  const order = [top[1], top[0], top[2]];

  const classes = ["place-2", "place-1", "place-3"];
  const medals = ["🥈", "🥇", "🥉"];

  $("podium").innerHTML = order.map((p, i) =>
    p
      ? `<div class="podium-place ${classes[i]}">
          <div class="podium-name">
            ${medals[i]} ${escapeHtml(p.name)}
          </div>
          <div class="podium-block">
            ${i === 1 ? "1" : i === 0 ? "2" : "3"}
          </div>
          <div class="podium-score">
            ${p.score} pts
          </div>
        </div>`
      : ""
  ).join("");

  $("finalRanking").innerHTML = players.map((p, i) =>
    `<div class="rank-row">
      <span>
        ${i + 1}. ${escapeHtml(p.name)}
        ${p.id === playerId ? "(toi)" : ""}
      </span>
      <span>${p.score} <small>pts</small></span>
    </div>`
  ).join("");

  $("restartGame").classList.toggle("hidden", !isHost);
}

// ==========================================
// RECOMMENCER UNE PARTIE
// ==========================================

async function restart() {
  if (!isHost) {
    toast("Seul l'hôte peut relancer une partie.");
    return;
  }

  try {
    const result = await api("restart", {
      code: roomCode
    });

    applyRoom(result.room);

    toast("Nouvelle partie prête !");

  } catch (error) {
    console.error(error);
    toast(error.message);
  }
}

// ==========================================
// INITIALISATION
// ==========================================

async function init() {
  // Navigation
  $("showHost").onclick = () => show("hostView");
  $("showJoin").onclick = () => show("joinView");

  document.querySelectorAll("[data-back]").forEach(button => {
    button.onclick = () => show("homeView");
  });

  // Boutons
  $("createRoom").onclick = createRoom;
  $("joinRoom").onclick = joinRoom;
  $("startGame").onclick = startGame;

  $("revealNow").onclick = revealQuestion;
  $("nextQuestion").onclick = nextQuestion;

  $("answerGrid")
    .querySelectorAll(".answer")
    .forEach(button => {
      button.onclick = () =>
        submitAnswer(Number(button.dataset.answer));
    });

  // Copier le code
  $("copyCode").onclick = async () => {
    try {
      await navigator.clipboard.writeText(roomCode);
      toast("Code copié !");
    } catch {
      toast(`Code : ${roomCode}`);
    }
  };

  // Recommencer
  $("restartGame").onclick = restart;

  // Retour accueil
  $("backHome").onclick = () => {
    stopSubscription();

    roomData = null;
    roomCode = "";
    playerId = "";
    isHost = false;

    show("homeView");
  };

  // Nettoyage du code
  $("joinCode").oninput = event => {
    event.target.value = event.target.value
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "")
      .slice(0, 6);
  };

  // Authentification Firebase
  if (!isConfigured()) {
    toast("Configuration Firebase manquante.");
    return;
  }

  try {
    const app = initializeApp(firebaseConfig);

    auth = getAuth(app);

    authReady = auth.currentUser
      ? Promise.resolve(auth.currentUser)
      : signInAnonymously(auth).then(result => result.user);

    await authReady;

    playerId = auth.currentUser.uid;

    console.log("Authentification Firebase réussie !");
    console.log("Connexion au Worker prête !");

  } catch (error) {
    console.error("Erreur Firebase :", error);
    toast("Impossible de se connecter à Firebase.");
  }
}

init();
