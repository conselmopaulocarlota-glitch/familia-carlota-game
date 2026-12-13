const SUPABASE_URL = "https://nuwqoygpdvjmgpykaewn.supabase.co";
const SUPABASE_KEY = "sb_publishable_mA9XY82kGjDjUoE-AbeutQ_lmsc6fzj";

const profiles = [
  { name: "João Custódio", photo: "joao.jpg", initial: "J" },
  { name: "Moisés Mendes", photo: "moises.jpg", initial: "M" },
  { name: "Carlota Carlota", photo: "carlota.jpg", initial: "C" },
  { name: "António Carlota", photo: "antonio.jpg", initial: "A" },
  { name: "Mérlio Carlota", photo: "merlio.jpg", initial: "M" },
  { name: "Carlos Nogueira", photo: "carlos.jpg", initial: "C" },
  { name: "Conselmo Carlota", photo: "conselmo.jpg", initial: "C" }
];

let musicOn = false;
let lastQuizShareText = "";
let pendingProfile = null;
let pendingRole = "";
let passwordMode = "";

function supabaseHeaders() {
  return {
    "apikey": SUPABASE_KEY,
    "Authorization": "Bearer " + SUPABASE_KEY,
    "Content-Type": "application/json",
    "Prefer": "return=representation"
  };
}

async function fetchCloudScores() {
  try {
    const response = await fetch(SUPABASE_URL + "/rest/v1/familia_scores?select=*", {
      headers: {
        "apikey": SUPABASE_KEY,
        "Authorization": "Bearer " + SUPABASE_KEY
      }
    });
    if (!response.ok) return null;
    const rows = await response.json();
    const scores = {};
    rows.forEach(function(row) {
      scores[row.profile] = {
        quiz: row.quiz || 0,
        click: row.click || 0,
        guess: row.guess || 0,
        memory: row.memory || 0
      };
    });
    return scores;
  } catch (e) {
    return null;
  }
}

function mergeScores(localScores, cloudScores) {
  const merged = localScores || {};
  Object.keys(cloudScores || {}).forEach(function(name) {
    if (!merged[name]) {
      merged[name] = cloudScores[name];
      return;
    }
    merged[name] = {
      quiz: Math.max(merged[name].quiz || 0, cloudScores[name].quiz || 0),
      click: Math.max(merged[name].click || 0, cloudScores[name].click || 0),
      guess: Math.max(merged[name].guess || 0, cloudScores[name].guess || 0),
      memory: Math.max(merged[name].memory || 0, cloudScores[name].memory || 0)
    };
  });
  return merged;
}

async function syncScoresFromCloud() {
  const cloudScores = await fetchCloudScores();
  if (!cloudScores) return false;
  const merged = mergeScores(loadScores(), cloudScores);
  saveScores(merged);
  uploadScoreFor(getCurrentProfile());
  return true;
}

async function uploadScoreFor(name) {
  try {
    const scores = loadScores();
    const item = ensureScore(scores, name);
    await fetch(SUPABASE_URL + "/rest/v1/familia_scores", {
      method: "POST",
      headers: Object.assign(supabaseHeaders(), {
        "Prefer": "resolution=merge-duplicates"
      }),
      body: JSON.stringify({
        profile: name,
        quiz: item.quiz || 0,
        click: item.click || 0,
        guess: item.guess || 0,
        memory: item.memory || 0,
        updated_at: new Date().toISOString()
      })
    });
  } catch (e) {}
}

async function deleteCloudScore(name) {
  try {
    await fetch(SUPABASE_URL + "/rest/v1/familia_scores?profile=eq." + encodeURIComponent(name), {
      method: "DELETE",
      headers: {
        "apikey": SUPABASE_KEY,
        "Authorization": "Bearer " + SUPABASE_KEY
      }
    });
  } catch (e) {}
}

async function deleteAllCloudScores() {
  for (const profile of profiles) {
    await deleteCloudScore(profile.name);
  }
}

function loadPasswords() {
  try {
    return JSON.parse(localStorage.getItem("familiaCarlotaPasswords")) || {};
  } catch (e) {
    return {};
  }
}

function savePasswords(passwords) {
  localStorage.setItem("familiaCarlotaPasswords", JSON.stringify(passwords));
}

function hashPassword(text) {
  let hash = 0;
  const value = "familiaCarlota:" + text;
  for (let i = 0; i < value.length; i++) {
    hash = ((hash << 5) - hash) + value.charCodeAt(i);
    hash |= 0;
  }
  return "h" + Math.abs(hash);
}

function getProfileData(name) {
  return profiles.find(function(profile) { return profile.name === name; }) || profiles[6];
}

function setPasswordAvatar(name) {
  const profile = getProfileData(name);
  const avatar = document.getElementById("passwordAvatar");
  avatar.innerHTML = "<span>" + profile.initial + "</span><img src=\"" + profile.photo + "\" onerror=\"this.remove()\">";
}

function showPasswordError(message) {
  const error = document.getElementById("passwordError");
  error.innerText = message;
  error.style.display = "block";
}

function hidePasswordError() {
  const error = document.getElementById("passwordError");
  error.innerText = "";
  error.style.display = "none";
}

function resetPasswordFields() {
  const input = document.getElementById("passwordInput");
  const confirm = document.getElementById("passwordConfirm");
  input.value = "";
  confirm.value = "";
  input.type = "password";
  confirm.type = "password";

  document.querySelectorAll(".eye-btn").forEach(function(button) {
    button.innerText = "👁️";
  });
}

function togglePasswordVisibility(inputId, button) {
  const input = document.getElementById(inputId);

  if (input.type === "password") {
    input.type = "text";
    button.innerText = "🙈";
  } else {
    input.type = "password";
    button.innerText = "👁️";
  }
}

function openPasswordModal(mode, title, subtitle, buttonText, showConfirm, showSelect) {
  passwordMode = mode;
  hidePasswordError();
  resetPasswordFields();

  document.getElementById("passwordTitle").innerText = title;
  document.getElementById("passwordSubtitle").innerText = subtitle;
  document.getElementById("passwordSubmitBtn").innerText = buttonText;
  document.getElementById("passwordInputWrap").style.display = showSelect ? "none" : "block";
  document.getElementById("passwordConfirmWrap").style.display = showConfirm ? "block" : "none";
  document.getElementById("passwordSelect").style.display = showSelect ? "block" : "none";
  document.getElementById("passwordModal").style.display = "flex";

  if (!showSelect) {
    setTimeout(function() { document.getElementById("passwordInput").focus(); }, 100);
  }
}

function closePasswordModal() {
  document.getElementById("passwordModal").style.display = "none";
  passwordMode = "";
}

function showPasswordMessage(title, message, profileName) {
  setPasswordAvatar(profileName || getCurrentProfile());
  openPasswordModal("message", title, message, "OK", false, false);
  document.getElementById("passwordInputWrap").style.display = "none";
}

function validateNewPassword() {
  const password = document.getElementById("passwordInput").value.trim();
  const confirm = document.getElementById("passwordConfirm").value.trim();

  if (password.length < 4) {
    showPasswordError("A senha precisa ter pelo menos 4 caracteres.");
    return null;
  }

  if (password !== confirm) {
    showPasswordError("As senhas não coincidem. Tenta novamente.");
    return null;
  }

  return password;
}

function submitPasswordModal() {
  const passwords = loadPasswords();
  const typed = document.getElementById("passwordInput").value.trim();

  if (passwordMode === "message") {
    closePasswordModal();
    return;
  }

  if (passwordMode === "login") {
    if (hashPassword(typed) !== passwords[pendingProfile]) {
      showPasswordError("Senha incorreta. Não podes entrar neste perfil.");
      return;
    }
    closePasswordModal();
    enterProfile(pendingProfile, pendingRole);
    return;
  }

  if (passwordMode === "create") {
    const newPassword = validateNewPassword();
    if (!newPassword) return;
    passwords[pendingProfile] = hashPassword(newPassword);
    savePasswords(passwords);
    closePasswordModal();
    enterProfile(pendingProfile, pendingRole);
    return;
  }

  if (passwordMode === "changeCurrent") {
    const name = getCurrentProfile();
    if (hashPassword(typed) !== passwords[name]) {
      showPasswordError("Senha atual incorreta.");
      return;
    }
    setPasswordAvatar(name);
    openPasswordModal("changeNew", "Nova Senha", "Escreve a nova senha para " + name + ".", "Guardar", true, false);
    return;
  }

  if (passwordMode === "changeNew") {
    const newPassword = validateNewPassword();
    if (!newPassword) return;
    const name = getCurrentProfile();
    passwords[name] = hashPassword(newPassword);
    savePasswords(passwords);
    showPasswordMessage("Senha Alterada", "A tua senha foi alterada com sucesso.", name);
    return;
  }

  if (passwordMode === "reset") {
    const name = document.getElementById("passwordSelect").value;
    delete passwords[name];
    savePasswords(passwords);
    showPasswordMessage("Senha Reposta", "A senha de " + name + " foi apagada. Na próxima entrada, essa pessoa terá de criar uma nova senha.", name);
    return;
  }
}

function openWhatsApp(message) {
  const url = "https://wa.me/?text=" + encodeURIComponent(message);
  window.open(url, "_blank");
}

function shareChallenge() {
  const profile = getCurrentProfile();
  openWhatsApp("Olá família. Eu, " + profile + ", desafio-vos a jogar o Família Carlota Game. Quem vai ficar em primeiro no ranking?");
}

function shareQuizResult() {
  if (!lastQuizShareText) {
    alert("Termina primeiro um quiz para partilhar o resultado.");
    return;
  }
  openWhatsApp(lastQuizShareText);
}

async function shareRanking() {
  await syncScoresFromCloud();
  const scores = loadScores();
  const list = profiles.map(function(profile) {
    const item = scores[profile.name] || { quiz: 0, click: 0, guess: 0, memory: 0 };
    const total = item.quiz * 10 + item.click + item.guess * 20 + (item.memory || 0) * 30;
    return { profile: profile, total: total };
  }).sort(function(a, b) { return b.total - a.total; });

  const leader = list[0];
  const current = list.find(function(entry) { return entry.profile.name === getCurrentProfile(); }) || leader;

  openWhatsApp("Ranking do Família Carlota Game: " + leader.profile.name + " está em primeiro com " + leader.total + " pontos. Eu, " + current.profile.name + ", tenho " + current.total + " pontos. Quem consegue passar-me?");
}

function toggleMusic() {
  const music = document.getElementById("bgMusic");
  const btn = document.getElementById("audioBtn");

  if (!musicOn) {
    musicOn = true;
    btn.innerText = "Desativar Música";
    music.volume = 0.35;
    music.play().catch(function() {});
  } else {
    musicOn = false;
    btn.innerText = "Ativar Música";
    music.pause();
  }
}

function enterProfile(name, role) {
  document.getElementById("chooseProfile").style.display = "none";
  document.getElementById("menu").style.display = "block";
  document.getElementById("welcomeTitle").innerText = "Bem-vindo, " + name;
  document.getElementById("welcomeText").innerText = role + ", escolhe uma opção e entra na brincadeira.";
  localStorage.setItem("familiaCarlotaProfile", name);
  syncScoresFromCloud();
}

function selectProfile(name, role) {
  pendingProfile = name;
  pendingRole = role;
  setPasswordAvatar(name);

  const passwords = loadPasswords();

  if (!passwords[name]) {
    openPasswordModal("create", "Criar Senha", "Este perfil ainda não tem senha. Cria uma senha para proteger " + name + ".", "Criar e Entrar", true, false);
    return;
  }

  openPasswordModal("login", "Senha do Perfil", "Escreve a senha de " + name + " para entrar.", "Entrar", false, false);
}

function changeMyPassword() {
  const name = getCurrentProfile();
  const passwords = loadPasswords();
  setPasswordAvatar(name);

  if (!passwords[name]) {
    openPasswordModal("changeNew", "Criar Senha", "Cria uma senha para proteger o teu perfil.", "Guardar", true, false);
    return;
  }

  openPasswordModal("changeCurrent", "Alterar Senha", "Primeiro escreve a tua senha atual.", "Continuar", false, false);
}

function resetProfilePassword() {
  if (getCurrentProfile() !== "Conselmo Carlota") {
    showPasswordMessage("Acesso Bloqueado", "Só o criador do site pode repor senhas.", getCurrentProfile());
    return;
  }

  const select = document.getElementById("passwordSelect");
  select.innerHTML = "";

  profiles.forEach(function(profile) {
    const option = document.createElement("option");
    option.value = profile.name;
    option.innerText = profile.name;
    select.appendChild(option);
  });

  setPasswordAvatar("Conselmo Carlota");
  openPasswordModal("reset", "Repor Senha", "Escolhe o perfil que esqueceu a senha. A senha antiga será apagada.", "Repor", false, true);
}

function changeProfile() {
  clearInterval(quizTimer);
  hideSections();
  document.getElementById("chooseProfile").style.display = "block";
}

function hideSections() {
  document.getElementById("menu").style.display = "none";
  document.getElementById("quizLevels").style.display = "none";
  document.getElementById("quiz").style.display = "none";
  document.getElementById("games").style.display = "none";
  document.getElementById("gallery").style.display = "none";
  document.getElementById("surprise").style.display = "none";
  document.getElementById("ranking").style.display = "none";
}

function backToMenu() {
  clearInterval(quizTimer);
  hideSections();
  document.getElementById("menu").style.display = "block";
}

function loadScores() {
  try {
    return JSON.parse(localStorage.getItem("familiaCarlotaScores")) || {};
  } catch (e) {
    return {};
  }
}

function saveScores(scores) {
  localStorage.setItem("familiaCarlotaScores", JSON.stringify(scores));
}

function getCurrentProfile() {
  return localStorage.getItem("familiaCarlotaProfile") || "Conselmo Carlota";
}

function ensureScore(scores, name) {
  if (!scores[name]) scores[name] = { quiz: 0, click: 0, guess: 0, memory: 0 };
  if (scores[name].memory === undefined) scores[name].memory = 0;
  return scores[name];
}

function recordQuiz(points) {
  const scores = loadScores();
  const item = ensureScore(scores, getCurrentProfile());
  if (points > item.quiz) item.quiz = points;
  saveScores(scores);
  uploadScoreFor(getCurrentProfile());
}

function recordClick(points) {
  const scores = loadScores();
  const item = ensureScore(scores, getCurrentProfile());
  if (points > item.click) item.click = points;
  saveScores(scores);
  uploadScoreFor(getCurrentProfile());
}

function recordGuessWin() {
  const scores = loadScores();
  const item = ensureScore(scores, getCurrentProfile());
  item.guess++;
  saveScores(scores);
  uploadScoreFor(getCurrentProfile());
}

function recordMemoryWin() {
  const scores = loadScores();
  const item = ensureScore(scores, getCurrentProfile());
  item.memory++;
  saveScores(scores);
  uploadScoreFor(getCurrentProfile());
}

async function openRanking() {
  hideSections();
  document.getElementById("ranking").style.display = "block";
  await syncScoresFromCloud();
  renderRanking();
  const isCreator = getCurrentProfile() === "Conselmo Carlota";
  document.getElementById("clearRankingBtn").style.display = isCreator ? "block" : "none";
  document.getElementById("resetPasswordBtn").style.display = isCreator ? "block" : "none";
  document.getElementById("deleteDataBtn").style.display = isCreator ? "block" : "none";
}

async function clearRanking() {
  if (getCurrentProfile() !== "Conselmo Carlota") {
    showPasswordMessage("Acesso Bloqueado", "Só o criador do site pode limpar o ranking.", getCurrentProfile());
    return;
  }

  if (confirm("Queres apagar todos os pontos do ranking?")) {
    localStorage.removeItem("familiaCarlotaScores");
    await deleteAllCloudScores();
    renderRanking();
  }
}

function renderRanking() {
  const scores = loadScores();
  const list = profiles.map(function(profile) {
    const item = scores[profile.name] || { quiz: 0, click: 0, guess: 0, memory: 0 };
    const total = item.quiz * 10 + item.click + item.guess * 20 + (item.memory || 0) * 30;
    return { profile: profile, item: item, total: total };
  }).sort(function(a, b) { return b.total - a.total; });

  const box = document.getElementById("rankingList");
  box.innerHTML = "";

  list.forEach(function(entry, index) {
    const medal = index === 0 ? "🥇" : index === 1 ? "🥈" : index === 2 ? "🥉" : "⭐";
    const div = document.createElement("div");
    div.className = "rank-item";
    div.innerHTML =
      '<div class="rank-avatar"><span>' + entry.profile.initial + '</span><img src="' + entry.profile.photo + '" onerror="this.remove()"></div>' +
      '<div class="rank-info"><h3>' + medal + ' ' + entry.profile.name + '</h3>' +
      '<p>Quiz: ' + entry.item.quiz + '/20 · Cliques: ' + entry.item.click + ' · Vitórias: ' + entry.item.guess + ' · Memória: ' + (entry.item.memory || 0) + '</p></div>' +
      '<div class="rank-points">' + entry.total + '<br><span style="font-size: 11px; color: #94a3b8;">pontos</span></div>';
    box.appendChild(div);
  });
}

const quizEasy = [
  { question: "Observa a sequência: 5, 10, 15, 20. Qual é o próximo número?", options: ["22", "25", "30", "35"], answer: 1 },
  { question: "Se hoje é segunda-feira, que dia será amanhã?", options: ["Domingo", "Terça-feira", "Quarta-feira", "Sexta-feira"], answer: 1 },
  { question: "Qual destes números é par?", options: ["7", "9", "12", "15"], answer: 2 },
  { question: "Quanto é 3 dezenas?", options: ["13", "23", "30", "33"], answer: 2 },
  { question: "São 10 horas. Daqui a 2 horas, que horas serão?", options: ["11 horas", "12 horas", "13 horas", "14 horas"], answer: 1 },
  { question: "Qual é o maior número?", options: ["45", "54", "39", "50"], answer: 1 },
  { question: "Qual é a metade de 18?", options: ["6", "8", "9", "10"], answer: 2 },
  { question: "Observa as letras: A, B, C. Qual é a próxima letra?", options: ["D", "E", "F", "G"], answer: 0 },
  { question: "Ana tem 5 maçãs e dá 2 a um amigo. Com quantas maçãs fica?", options: ["2", "3", "4", "7"], answer: 1 },
  { question: "Qual forma tem 3 lados?", options: ["Quadrado", "Círculo", "Triângulo", "Retângulo"], answer: 2 }
];

const quizMedium = [
  { question: "Observa a sequência: 4, 9, 16, 25. Qual é o próximo número?", options: ["30", "35", "36", "49"], answer: 2 },
  { question: "Qual número par entre 30 e 40 tem soma dos algarismos igual a 9?", options: ["34", "36", "38", "39"], answer: 1 },
  { question: "Quanto é 15% de 200?", options: ["30", "25", "35", "40"], answer: 0 },
  { question: "Um comboio sai às 9h30 e a viagem dura 1h40. A que horas chega?", options: ["10h50", "11h00", "11h10", "11h20"], answer: 2 },
  { question: "Observa as letras: B, D, G, K. Qual é a próxima letra?", options: ["N", "O", "P", "Q"], answer: 2 },
  { question: "Qual é o maior número primo entre 20 e 30?", options: ["21", "23", "27", "29"], answer: 3 },
  { question: "Um retângulo tem lados de 5 cm e 3 cm. Qual é o perímetro?", options: ["15 cm", "16 cm", "20 cm", "30 cm"], answer: 1 },
  { question: "Observa a sequência: 81, 27, 9. Qual é o próximo número?", options: ["3", "6", "0", "1"], answer: 0 },
  { question: "Qual destes números, ao ser dividido por 5, deixa resto 3?", options: ["20", "22", "23", "25"], answer: 2 },
  { question: "João tem 7 anos. Maria tem o dobro da idade de João. Quantos anos terá Maria daqui a 2 anos?", options: ["12", "14", "15", "16"], answer: 3 },
  { question: "Quatro pessoas apertam a mão umas às outras uma única vez. Quantos apertos de mão acontecem?", options: ["4", "6", "8", "12"], answer: 1 },
  { question: "Um quadrado tem lado de 7 cm. Qual é a área?", options: ["14 cm²", "28 cm²", "49 cm²", "56 cm²"], answer: 2 },
  { question: "Se todas as rosas são flores e algumas flores são vermelhas, qual conclusão é segura?", options: ["Todas as rosas são vermelhas", "Nenhuma rosa é vermelha", "Não se pode concluir que todas as rosas são vermelhas", "Todas as flores são rosas"], answer: 2 },
  { question: "Observa a sequência: 3, 6, 11, 18, 27. Qual é o próximo número?", options: ["36", "37", "39", "38"], answer: 3 },
  { question: "Um pai tem 36 anos e o filho tem 6 anos. Daqui a quantos anos o pai terá o triplo da idade do filho?", options: ["6 anos", "9 anos", "12 anos", "15 anos"], answer: 1 }
];

const quizHard = [
  { question: "Observa a sequência: 2, 6, 12, 20, 30. Qual é o próximo número?", options: ["36", "40", "42", "44"], answer: 2 },
  { question: "Num número de dois algarismos, o algarismo das dezenas é o dobro do algarismo das unidades e a soma dos algarismos é 12. Qual é o número?", options: ["63", "84", "42", "96"], answer: 1 },
  { question: "Se 5 máquinas fazem 5 peças em 5 minutos, quanto tempo levam 100 máquinas para fazer 100 peças?", options: ["5 minutos", "20 minutos", "50 minutos", "100 minutos"], answer: 0 },
  { question: "Se hoje é quarta-feira, que dia será daqui a 15 dias?", options: ["Quarta-feira", "Quinta-feira", "Sexta-feira", "Sábado"], answer: 1 },
  { question: "Um relógio marca 15h20. Depois de 2h45, que horas serão?", options: ["17h55", "18h05", "18h15", "18h25"], answer: 1 },
  { question: "Observa as letras: A, C, F, J, O. Qual é a próxima letra?", options: ["S", "T", "U", "V"], answer: 2 },
  { question: "Ana tem o dobro da idade de Bruno. Bruno tem 9 anos. Quantos anos terá Ana daqui a 3 anos?", options: ["18", "19", "20", "21"], answer: 3 },
  { question: "Seis pessoas apertam a mão umas às outras uma única vez. Quantos apertos de mão acontecem no total?", options: ["12", "15", "18", "30"], answer: 1 },
  { question: "Qual destes números, ao ser dividido por 4, deixa resto 2?", options: ["20", "18", "22", "24"], answer: 1 },
  { question: "Se todos os livros são objetos e alguns objetos são pesados, qual conclusão é segura?", options: ["Todos os livros são pesados", "Nenhum livro é pesado", "Não se pode concluir que todos os livros são pesados", "Todos os objetos são livros"], answer: 2 },
  { question: "Observa a sequência: 100, 90, 81, 73, 66. Qual é o próximo número?", options: ["59", "60", "61", "62"], answer: 1 },
  { question: "Um pai tem 40 anos e o filho tem 10 anos. Daqui a quantos anos o pai terá o dobro da idade do filho?", options: ["10 anos", "15 anos", "20 anos", "25 anos"], answer: 2 },
  { question: "Um copo cheio de água pesa 500 gramas. O copo vazio pesa 100 gramas. Quanto pesa só a água?", options: ["300 gramas", "400 gramas", "500 gramas", "600 gramas"], answer: 1 },
  { question: "Se hoje é quinta-feira, que dia foi anteontem?", options: ["Segunda-feira", "Terça-feira", "Quarta-feira", "Sexta-feira"], answer: 1 },
  { question: "Se 3 gatos apanham 3 ratos em 3 minutos, em quanto tempo 6 gatos apanham 6 ratos, mantendo o mesmo ritmo?", options: ["3 minutos", "6 minutos", "9 minutos", "12 minutos"], answer: 0 },
  { question: "Qual é o maior número primo entre 30 e 40?", options: ["31", "33", "37", "39"], answer: 2 },
  { question: "Se A é maior que B, B é maior que C e C é maior que D, quem é o maior de todos?", options: ["A", "B", "C", "D"], answer: 0 },
  { question: "Uma corda foi cortada em 4 partes iguais. Cada parte mede 3 metros. Qual era o comprimento total da corda?", options: ["7 metros", "10 metros", "12 metros", "16 metros"], answer: 2 },
  { question: "Um quadrado tem perímetro de 36 centímetros. Quanto mede cada lado?", options: ["6 centímetros", "8 centímetros", "9 centímetros", "12 centímetros"], answer: 2 },
  { question: "Se 1 vale 5, 2 vale 10, 3 vale 15 e 4 vale 20, seguindo a igualdade inicial, quanto vale 5?", options: ["1", "5", "20", "25"], answer: 0 }
];

let currentQuestion = 0;
let score = 0;
let shuffledQuestions = [];
let quizAnswers = [];
let quizTimer = null;
let questionTime = 20;
let timeLimit = 20;
let currentLevel = "dificil";
let answered = false;

function shuffleArray(array) {
  const copy = [...array];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function openQuizLevels() {
  hideSections();
  document.getElementById("quizLevels").style.display = "block";
}

function getQuestionsByLevel(level) {
  if (level === "facil") return quizEasy;
  if (level === "medio") return quizMedium;
  return quizHard;
}

function getLevelName(level) {
  if (level === "facil") return "Fácil";
  if (level === "medio") return "Médio";
  return "Difícil";
}

function prepareQuestions(questions) {
  const prepared = questions.map(function(item) {
    const correctText = item.options[item.answer];
    const options = shuffleArray(item.options);
    return {
      question: item.question,
      options: options,
      answer: options.indexOf(correctText),
      correctText: correctText
    };
  });
  return shuffleArray(prepared);
}

function startQuiz(level) {
  currentLevel = level || "dificil";

  if (currentLevel === "facil") timeLimit = 30;
  else if (currentLevel === "medio") timeLimit = 20;
  else timeLimit = 15;

  hideSections();
  document.getElementById("quiz").style.display = "block";
  shuffledQuestions = prepareQuestions(getQuestionsByLevel(currentLevel));
  quizAnswers = [];
  currentQuestion = 0;
  score = 0;
  lastQuizShareText = "";
  document.getElementById("quizResult").style.display = "none";
  document.getElementById("quizReview").style.display = "none";
  document.getElementById("shareQuizBtn").style.display = "none";
  showQuestion();
}

function showQuestion() {
  answered = false;
  const item = shuffledQuestions[currentQuestion];
  document.getElementById("quizProgress").innerText = "Pergunta " + (currentQuestion + 1) + " de " + shuffledQuestions.length;
  document.getElementById("quizScore").innerText = "Pontos: " + score;
  document.getElementById("question").innerText = item.question;
  document.getElementById("progressBar").style.width = ((currentQuestion + 1) / shuffledQuestions.length * 100) + "%";

  const optionsBox = document.getElementById("options");
  optionsBox.innerHTML = "";

  item.options.forEach(function(option, index) {
    const btn = document.createElement("button");
    btn.className = "option";
    btn.innerText = option;
    btn.onclick = function() { answerQuestion(index, false); };
    optionsBox.appendChild(btn);
  });

  startQuestionTimer();
}

function startQuestionTimer() {
  clearInterval(quizTimer);
  questionTime = timeLimit;
  document.getElementById("quizTimer").innerText = "Tempo: " + questionTime + "s";

  quizTimer = setInterval(function() {
    questionTime--;
    document.getElementById("quizTimer").innerText = "Tempo: " + questionTime + "s";
    if (questionTime <= 0) {
      answerQuestion(-1, true);
    }
  }, 1000);
}

function answerQuestion(index, timeout) {
  if (answered) return;
  answered = true;
  clearInterval(quizTimer);

  const item = shuffledQuestions[currentQuestion];
  const isCorrect = index === item.answer;
  if (isCorrect) score++;

  quizAnswers.push({
    question: item.question,
    chosen: timeout ? "Sem resposta" : item.options[index],
    correct: item.correctText,
    ok: isCorrect
  });

  const buttons = document.querySelectorAll("#options .option");
  buttons.forEach(function(btn, btnIndex) {
    btn.disabled = true;
    if (btnIndex === item.answer) btn.classList.add("correct");
    if (btnIndex === index && !isCorrect) btn.classList.add("wrong");
  });

  document.getElementById("quizScore").innerText = "Pontos: " + score;

  setTimeout(function() {
    currentQuestion++;
    if (currentQuestion < shuffledQuestions.length) showQuestion();
    else finishQuiz();
  }, 950);
}

function finishQuiz() {
  clearInterval(quizTimer);
  const totalQuestions = shuffledQuestions.length;
  const percent = Math.round((score / totalQuestions) * 100);
  recordQuiz(Math.round((score / totalQuestions) * 20));

  document.getElementById("question").innerText = "Quiz terminado";
  document.getElementById("options").innerHTML = "";
  document.getElementById("quizProgress").innerText = "Fim do jogo";
  document.getElementById("quizTimer").innerText = "Tempo: fim";
  document.getElementById("quizScore").innerText = "Pontos: " + score;
  document.getElementById("progressBar").style.width = "100%";

  let title = "";
  if (percent === 100) title = "Mestre da Lógica";
  else if (percent >= 80) title = "Muito forte";
  else if (percent >= 55) title = "Bom jogador";
  else if (percent >= 30) title = "Ainda estás a aquecer";
  else title = "A lógica venceu desta vez";

  const result = document.getElementById("quizResult");
  result.style.display = "block";
  result.innerHTML = "<h3>" + title + "</h3><p>Fizeste " + score + " de " + totalQuestions + " pontos (" + percent + "%). O resultado foi guardado no ranking.</p>";

  lastQuizShareText = "Eu, " + getCurrentProfile() + ", fiz " + score + "/" + totalQuestions + " (" + percent + "%) no nível " + getLevelName(currentLevel) + " do Quiz da Família Carlota Game. Consegues fazer melhor?";
  document.getElementById("shareQuizBtn").style.display = "block";

  renderQuizReview();
}

function renderQuizReview() {
  const wrongAnswers = quizAnswers.filter(function(item) { return !item.ok; });
  const review = document.getElementById("quizReview");
  review.style.display = "block";

  if (wrongAnswers.length === 0) {
    review.innerHTML = "<h3>Revisão</h3><p>Não erraste nenhuma pergunta. Resultado perfeito.</p>";
    return;
  }

  let html = "<h3>Revisão das respostas erradas</h3>";
  wrongAnswers.forEach(function(item) {
    html += '<div class="review-item"><strong>' + item.question + '</strong><br><span>A tua resposta: ' + item.chosen + '</span><br><span>Resposta certa: ' + item.correct + '</span></div>';
  });
  review.innerHTML = html;
}

function openGames() {
  hideSections();
  document.getElementById("games").style.display = "block";
  startGuessGame();
  startMemoryGame();
}

let clicks = 0;
let clickTimer = null;
let timeLeft = 10;

function startClickGame() {
  clicks = 0;
  timeLeft = 10;
  document.getElementById("clickCount").innerText = clicks;
  document.getElementById("clickTime").innerText = timeLeft;
  document.getElementById("clickResult").style.display = "none";
  document.getElementById("clickBtn").disabled = false;
  document.getElementById("startClickBtn").disabled = true;

  clearInterval(clickTimer);
  clickTimer = setInterval(function() {
    timeLeft--;
    document.getElementById("clickTime").innerText = timeLeft;
    if (timeLeft <= 0) endClickGame();
  }, 1000);
}

function clickFast() {
  if (timeLeft > 0) {
    clicks++;
    document.getElementById("clickCount").innerText = clicks;
  }
}

function endClickGame() {
  clearInterval(clickTimer);
  recordClick(clicks);
  document.getElementById("clickBtn").disabled = true;
  document.getElementById("startClickBtn").disabled = false;

  let level = "";
  if (clicks >= 60) level = "Velocidade absurda";
  else if (clicks >= 40) level = "Muito rápido";
  else if (clicks >= 25) level = "Bom ritmo";
  else level = "Ainda dá para melhorar";

  const result = document.getElementById("clickResult");
  result.style.display = "block";
  result.innerHTML = "<h3>" + level + "</h3><p>Fizeste " + clicks + " cliques em 10 segundos. O recorde foi guardado.</p>";
}

let secretNumber = 1;
let attempts = 6;

function startGuessGame() {
  secretNumber = Math.floor(Math.random() * 50) + 1;
  attempts = 6;
  document.getElementById("guessInput").value = "";
  const result = document.getElementById("guessResult");
  result.style.display = "block";
  result.innerText = "Novo número escolhido. Tens 6 tentativas.";
}

function checkGuess() {
  const value = Number(document.getElementById("guessInput").value);
  const result = document.getElementById("guessResult");
  result.style.display = "block";

  if (!value || value < 1 || value > 50) {
    result.innerText = "Escreve um número válido de 1 a 50.";
    return;
  }

  attempts--;

  if (value === secretNumber) {
    recordGuessWin();
    result.innerHTML = "<h3>Acertaste</h3><p>O número era " + secretNumber + ". Ganhaste pontos no ranking.</p>";
    return;
  }

  if (attempts <= 0) {
    result.innerHTML = "<h3>Acabaram as tentativas</h3><p>O número era " + secretNumber + ". Tenta outra vez.</p>";
    return;
  }

  if (value < secretNumber) {
    result.innerText = "O número secreto é maior. Tentativas restantes: " + attempts;
  } else {
    result.innerText = "O número secreto é menor. Tentativas restantes: " + attempts;
  }
}

let memoryDeck = [];
let firstMemoryCard = null;
let secondMemoryCard = null;
let memoryLock = false;
let memoryMoves = 0;
let memoryPairs = 0;

function startMemoryGame() {
  const board = document.getElementById("memoryBoard");
  if (!board) return;

  const selectedProfiles = profiles.slice(0, 6);
  memoryDeck = shuffleArray([...selectedProfiles, ...selectedProfiles]);
  firstMemoryCard = null;
  secondMemoryCard = null;
  memoryLock = false;
  memoryMoves = 0;
  memoryPairs = 0;

  document.getElementById("memoryMoves").innerText = "Jogadas: 0";
  document.getElementById("memoryPairs").innerText = "Pares: 0/6";
  document.getElementById("memoryResult").style.display = "none";

  board.innerHTML = "";

  memoryDeck.forEach(function(profile, index) {
    const card = document.createElement("button");
    card.className = "memory-card";
    card.innerText = "?";
    card.onclick = function() { flipMemoryCard(index, card); };
    board.appendChild(card);
  });
}

function flipMemoryCard(index, card) {
  if (memoryLock) return;
  if (card.classList.contains("flipped")) return;

  const profile = memoryDeck[index];
  card.classList.add("flipped");
  card.innerHTML = '<img src="' + profile.photo + '" onerror="this.remove()"><span>' + profile.name + '</span>';

  if (!firstMemoryCard) {
    firstMemoryCard = { index: index, card: card, profile: profile };
    return;
  }

  secondMemoryCard = { index: index, card: card, profile: profile };
  memoryMoves++;
  document.getElementById("memoryMoves").innerText = "Jogadas: " + memoryMoves;

  if (firstMemoryCard.profile.name === secondMemoryCard.profile.name) {
    firstMemoryCard.card.classList.add("matched");
    secondMemoryCard.card.classList.add("matched");
    memoryPairs++;
    document.getElementById("memoryPairs").innerText = "Pares: " + memoryPairs + "/6";
    firstMemoryCard = null;
    secondMemoryCard = null;

    if (memoryPairs === 6) {
      recordMemoryWin();
      const result = document.getElementById("memoryResult");
      result.style.display = "block";
      result.innerHTML = "<h3>Completaste o Jogo da Memória</h3><p>Terminaste em " + memoryMoves + " jogadas. Ganhaste pontos no ranking.</p>";
      launchConfetti();
    }
  } else {
    memoryLock = true;
    setTimeout(function() {
      firstMemoryCard.card.classList.remove("flipped");
      secondMemoryCard.card.classList.remove("flipped");
      firstMemoryCard.card.innerText = "?";
      secondMemoryCard.card.innerText = "?";
      firstMemoryCard = null;
      secondMemoryCard = null;
      memoryLock = false;
    }, 850);
  }
}

function openGallery() {
  hideSections();
  document.getElementById("gallery").style.display = "block";
}

function openPhoto(src, title, text) {
  document.getElementById("modalImage").src = src;
  document.getElementById("modalTitle").innerText = title;
  document.getElementById("modalText").innerText = text;
  document.getElementById("photoModal").style.display = "flex";
}

function closePhoto() {
  document.getElementById("photoModal").style.display = "none";
}

function openSurprise() {
  hideSections();
  document.getElementById("surprise").style.display = "block";
  document.getElementById("surpriseContent").style.display = "none";
}

function revealSurprise() {
  const profile = getCurrentProfile();
  document.getElementById("surpriseTitle").innerText = "Parabéns, " + profile;
  document.getElementById("surpriseText").innerText = "Obrigado por testares este site. Ele foi feito para divertir a família e mostrar que Conselmo Carlota está mesmo a avançar no caminho da aprendizagem em informática.";
  document.getElementById("surpriseContent").style.display = "block";
  launchConfetti();
}

function launchConfetti() {
  const box = document.getElementById("confettiBox");
  const colors = ["#22d3ee", "#22c55e", "#facc15", "#fb7185", "#c084fc", "#60a5fa"];
  box.innerHTML = "";

  for (let i = 0; i < 90; i++) {
    const piece = document.createElement("div");
    piece.className = "confetti";
    piece.style.left = Math.random() * 100 + "vw";
    piece.style.background = colors[Math.floor(Math.random() * colors.length)];
    piece.style.animationDelay = Math.random() * 0.8 + "s";
    piece.style.transform = "rotate(" + Math.random() * 360 + "deg)";
    box.appendChild(piece);
  }

  setTimeout(function() {
    box.innerHTML = "";
  }, 4200);
}

function abrirModalApagar() {
  if (getCurrentProfile() !== "Conselmo Carlota") {
    showPasswordMessage("Acesso Bloqueado", "Só o criador do site pode apagar senhas e ranking.", getCurrentProfile());
    return;
  }

  document.getElementById("modalApagar").classList.remove("hidden");
}

function fecharModalApagar() {
  document.getElementById("modalApagar").classList.add("hidden");
}

async function confirmarApagarDados() {
  if (getCurrentProfile() !== "Conselmo Carlota") {
    fecharModalApagar();
    showPasswordMessage("Acesso Bloqueado", "Só o criador do site pode apagar senhas e ranking.", getCurrentProfile());
    return;
  }

  await deleteAllCloudScores();
  localStorage.clear();
  sessionStorage.clear();
  location.reload();
}
