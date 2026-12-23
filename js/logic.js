/* =========================================================
   POMODORO TIMER — LOGICA COMPLETA (js/logic.js)
   Assicurati che in <head> di index.html ci sia:
   <script src="./js/logic.js" defer></script>
   ========================================================= */

// =========================================================
// 1. COSTANTI E IMPOSTAZIONI DI DEFAULT
// =========================================================
const STORAGE_KEY = "notion_pomodoro_settings";
const STATS_KEY = "notion_pomodoro_stats";

// Liste bianche per validare eventuali dati corrotti letti da localStorage
const VALID_THEMES = ["seoul", "dark", "midnight", "forest", "custom"];
const VALID_FONTS = ["space-grotesk", "inter", "poppins", "jetbrains-mono", "lora"];
const VALID_SOUNDS = ["bell", "chime", "digital", "lofi", "custom"];

const DEFAULT_SETTINGS = {
    theme: "seoul",           // "seoul" | "dark" | "midnight" | "forest" | "custom"
    font: "space-grotesk",    // "space-grotesk" | "inter" | "poppins" | "jetbrains-mono" | "lora"
    notifications: false,
    pomodoro: 25,             // minuti
    shortBreak: 5,            // minuti
    longBreak: 10,            // minuti
    useSequence: false,
    sound: "bell",            // "bell" | "chime" | "digital" | "lofi" | "custom"
    soundEnabled: true,
    volume: 1                 // da 0 a 1
};

// =========================================================
// 2. RIFERIMENTI AL DOM
// Raccolti una sola volta all'avvio per evitare query ripetute.
// =========================================================
const els = {
    body: document.body,
    root: document.documentElement,

    // Schermata principale
    modeBtns: document.querySelectorAll(".mode-btn"),
    pomodoroDots: document.getElementById("pomodoro-dots"),
    display: document.getElementById("display"),
    startBtn: document.getElementById("start-btn"),
    resetBtn: document.getElementById("reset-btn"),
    settingsBtn: document.getElementById("settings-btn"),

    // Modale e navigazione tab
    settingsDialog: document.getElementById("settings-dialog"),
    settingsForm: document.getElementById("settings-form"),
    tabBtns: document.querySelectorAll(".tab-btn"),
    tabPanels: document.querySelectorAll(".tab-panel"),

    // Tab General
    themeSelect: document.getElementById("theme-select"),
    customBgGroup: document.getElementById("custom-bg-group"),
    customBgInput: document.getElementById("custom-bg-input"),
    fontSelect: document.getElementById("font-select"),
    notifyToggle: document.getElementById("notify-toggle"),

    // Tab Timers
    pomodoroInput: document.getElementById("pomodoro-input"),
    shortBreakInput: document.getElementById("short-break-input"),
    longBreakInput: document.getElementById("long-break-input"),
    sequenceToggle: document.getElementById("sequence-toggle"),

    // Tab Sounds
    soundSelect: document.getElementById("sound-select"),
    testSoundBtn: document.getElementById("test-sound-btn"),
    customSoundGroup: document.getElementById("custom-sound-group"),
    customSoundInput: document.getElementById("custom-sound-input"),
    soundToggle: document.getElementById("sound-toggle"),
    volumeSlider: document.getElementById("volume-slider"),

    // Footer modale
    resetSettingsBtn: document.getElementById("reset-settings-btn"),
    closeSettingsBtn: document.getElementById("close-settings-btn")
};

// =========================================================
// 3. STATO DELL'APPLICAZIONE
// =========================================================
// Lo spread `{ ...DEFAULT_SETTINGS }` crea una copia superficiale (shallow copy),
// così modificare `settings` non sporca mai l'oggetto costante DEFAULT_SETTINGS.
let settings = { ...DEFAULT_SETTINGS };

let currentMode = "work";   // "work" | "short" | "long"
let totalMs = settings.pomodoro * 60 * 1000;
let remainingMs = totalMs;
let endTime = null;         // Timestamp target (ms da epoch) mentre il timer è attivo
let intervalId = null;      // Handle numerico restituito da setInterval()
let isRunning = false;

let completedPomodoros = 0; // Contatore pallini nel ciclo corrente (0–4)

// URL in memoria creati con URL.createObjectURL(file) per i file locali custom.
// Valgono finché la scheda resta aperta (si perdono ricaricando la pagina).
let customBgObjectUrl = null;
let customSoundObjectUrl = null;

// Contesto audio riutilizzabile (creato al primo gesto utente)
let audioCtx = null;

// =========================================================
// HELPER DI VALIDAZIONE E DATA
// =========================================================
function clampNumber(value, fallback, min, max) {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, Math.round(n)));
}

function clampVolume(value, fallback = DEFAULT_SETTINGS.volume) {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(1, Math.max(0, n));
}

// Formato "YYYY-MM-DD" nel fuso orario locale.
// (Usiamo "sv-SE" invece di toISOString() perché toISOString usa UTC e in Italia
// cambierebbe giorno all'1:00 o alle 2:00 di notte.)
function getTodayKey() {
    return new Date().toLocaleDateString("sv-SE");
}

// =========================================================
// 4. STORAGE E APPLICAZIONE PREFERENZE VISIVE
// =========================================================
function loadSettings() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return;

        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== "object") return;

        // Merge + sanitizzazione: se un campo manca o non è valido, si usa il default
        const nextTheme = VALID_THEMES.includes(parsed.theme) ? parsed.theme : DEFAULT_SETTINGS.theme;

        settings = {
            // Un file ObjectURL non sopravvive al reload: evitiamo di riavviare su sfondo vuoto
            theme: nextTheme === "custom" ? DEFAULT_SETTINGS.theme : nextTheme,
            font: VALID_FONTS.includes(parsed.font) ? parsed.font : DEFAULT_SETTINGS.font,
            notifications: Boolean(parsed.notifications),
            pomodoro: clampNumber(parsed.pomodoro, DEFAULT_SETTINGS.pomodoro, 1, 180),
            shortBreak: clampNumber(parsed.shortBreak, DEFAULT_SETTINGS.shortBreak, 1, 60),
            longBreak: clampNumber(parsed.longBreak, DEFAULT_SETTINGS.longBreak, 1, 90),
            useSequence: Boolean(parsed.useSequence),
            sound:
                VALID_SOUNDS.includes(parsed.sound) && parsed.sound !== "custom"
                    ? parsed.sound
                    : DEFAULT_SETTINGS.sound,
            soundEnabled:
                typeof parsed.soundEnabled === "boolean"
                    ? parsed.soundEnabled
                    : DEFAULT_SETTINGS.soundEnabled,
            volume: clampVolume(parsed.volume)
        };
    } catch {
        // Dentro alcuni iframe restrittivi (es. Notion/privacy mode) localStorage può lanciare eccezioni
        settings = { ...DEFAULT_SETTINGS };
    }
}

function saveSettings() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
        // Ignora silenziosamente se lo storage non è disponibile
    }
}

function loadStats() {
    try {
        const raw = localStorage.getItem(STATS_KEY);
        if (!raw) return;

        const parsed = JSON.parse(raw);
        if (parsed && parsed.date === getTodayKey()) {
            completedPomodoros = clampNumber(parsed.cycleCount, 0, 0, 4);
        } else {
            completedPomodoros = 0;
        }
    } catch {
        completedPomodoros = 0;
    }
}

function saveStats() {
    try {
        localStorage.setItem(
            STATS_KEY,
            JSON.stringify({
                date: getTodayKey(),
                cycleCount: completedPomodoros
            })
        );
    } catch {
        // Ignora silenziosamente
    }
}

function applyAppearance() {
    // dataset.theme modifica l'attributo HTML `data-theme="..."` sul <body>,
    // attivando le regole corrispondenti in css/themes.css
    els.body.dataset.theme = settings.theme;
    els.body.dataset.font = settings.font;

    if (settings.theme === "custom" && customBgObjectUrl) {
        els.root.style.setProperty("--custom-bg-image", `url("${customBgObjectUrl}")`);
    } else {
        els.root.style.setProperty("--custom-bg-image", "none");
    }
}

function updateVolumeTrack(value) {
    const safeVolume = clampVolume(value);
    els.root.style.setProperty("--volume-percent", `${safeVolume * 100}%`);
}

// =========================================================
// 5. AUDIO E NOTIFICHE
// =========================================================
function unlockAudio() {
    // I browser bloccano la riproduzione audio finché non avviene un'interazione utente
    // (clic o pressione tasto). Creare/riattivare AudioContext su "start" o "Test" evita blocchi.
    try {
        if (!audioCtx) {
            const AudioContextClass = window.AudioContext || window.webkitAudioContext;
            if (AudioContextClass) {
                audioCtx = new AudioContextClass();
            }
        }
        if (audioCtx && audioCtx.state === "suspended") {
            audioCtx.resume();
        }
    } catch {
        // Web Audio API non disponibile
    }
}

// Piccola funzione helper per suonare una singola nota sintetizzata con inviluppo (fade-in/out)
function playTone(ctx, { type = "sine", freq, startOffset = 0, duration = 0.5, peakGain = 0.2 }) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const start = ctx.currentTime + startOffset;

    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);

    // exponentialRampToValueAtTime non accetta 0 come valore: partiamo da 0.0001
    const safePeak = Math.max(0.0002, peakGain);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(safePeak, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(start);
    osc.stop(start + duration + 0.05);
}

function playSound(soundName = settings.sound, volume = settings.volume) {
    const safeVolume = clampVolume(volume);
    if (safeVolume <= 0) return;

    // Caso 1: file audio caricato dall'utente
    if (soundName === "custom") {
        if (!customSoundObjectUrl) return;
        const audio = new Audio(customSoundObjectUrl);
        audio.volume = safeVolume;
        // .play() restituisce una Promise che può essere rifiutata per policy di autoplay
        audio.play().catch(() => { });
        return;
    }

    /* Alternativa se in futuro aggiungi veri file .mp3 in ./assets/sounds/:
       const audio = new Audio(`./assets/sounds/${soundName}.mp3`);
       audio.volume = safeVolume;
       audio.play().catch(() => {});
       return;
    */

    // Caso 2: preset sintetizzati via Web Audio API (funzionano subito senza file esterni)
    unlockAudio();
    if (!audioCtx) return;

    switch (soundName) {
        case "bell":
            // Armonica principale + ottava superiore per effetto campana
            playTone(audioCtx, { type: "sine", freq: 880, duration: 1.2, peakGain: 0.25 * safeVolume });
            playTone(audioCtx, { type: "sine", freq: 1760, duration: 0.7, peakGain: 0.1 * safeVolume });
            break;

        case "chime":
            // Arpeggio Do-Mi-Sol morbido
            [523.25, 659.25, 783.99].forEach((freq, i) => {
                playTone(audioCtx, {
                    type: "sine",
                    freq,
                    startOffset: i * 0.14,
                    duration: 0.75,
                    peakGain: 0.2 * safeVolume
                });
            });
            break;

        case "digital":
            // Doppio beep breve stile orologio digitale
            playTone(audioCtx, { type: "square", freq: 1046.5, startOffset: 0, duration: 0.12, peakGain: 0.08 * safeVolume });
            playTone(audioCtx, { type: "square", freq: 1046.5, startOffset: 0.18, duration: 0.12, peakGain: 0.08 * safeVolume });
            break;

        case "lofi":
            // Accordo caldo e grave (Mi minore) con onda triangolare
            [329.63, 392.0, 493.88].forEach((freq, i) => {
                playTone(audioCtx, {
                    type: "triangle",
                    freq,
                    startOffset: i * 0.06,
                    duration: 1.1,
                    peakGain: 0.14 * safeVolume
                });
            });
            break;

        default:
            playTone(audioCtx, { type: "sine", freq: 880, duration: 0.8, peakGain: 0.2 * safeVolume });
    }
}

function sendNotification(title, body) {
    if (!settings.notifications) return;
    if (!("Notification" in window)) return;
    if (Notification.permission !== "granted") return;

    try {
        new Notification(title, { body });
    } catch {
        // Alcuni webview/iframe bloccano la creazione di notifiche
    }
}

function requestNotificationPermission() {
    if (!("Notification" in window)) return;
    if (Notification.permission !== "default") return;

    try {
        const permissionPromise = Notification.requestPermission();
        // Nei browser moderni è una Promise: agganciamo .catch() per evitare errori non gestiti
        if (permissionPromise && typeof permissionPromise.catch === "function") {
            permissionPromise.catch(() => { });
        }
    } catch {
        // Iframe desktop che blocca i popup di permesso
    }
}

// =========================================================
// 6. LOGICA DEL TIMER
// =========================================================
function getDurationMs(mode) {
    switch (mode) {
        case "short":
            return settings.shortBreak * 60 * 1000;
        case "long":
            return settings.longBreak * 60 * 1000;
        case "work":
        default:
            return settings.pomodoro * 60 * 1000;
    }
}

function formatTime(ms) {
    // Math.ceil evita di mostrare "00:00" quando mancano ancora 800 ms alla fine
    const totalSeconds = Math.ceil(Math.max(0, ms) / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;

    return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function renderDots() {
    // I pallini servono solo quando è attiva la sequenza automatica 4x
    els.pomodoroDots.hidden = !settings.useSequence;

    const dots = els.pomodoroDots.querySelectorAll(".dot");
    dots.forEach((dot, index) => {
        // classList.toggle(classe, condizione): aggiunge se true, rimuove se false
        dot.classList.toggle("filled", index < completedPomodoros);
    });
}

function render() {
    const formatted = formatTime(remainingMs);

    els.display.textContent = formatted;
    document.title = `${formatted} · Pomodoro`;
    els.startBtn.textContent = isRunning ? "pause" : "start";

    els.modeBtns.forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.mode === currentMode);
    });

    renderDots();
}

function stopTimer() {
    if (intervalId !== null) {
        clearInterval(intervalId);
        intervalId = null;
    }
    isRunning = false;
    endTime = null;
}

function setMode(nextMode) {
    stopTimer();
    currentMode = nextMode;
    totalMs = getDurationMs(currentMode);
    remainingMs = totalMs;
    render();
}

function handleSessionComplete() {
    const finishedMode = currentMode;
    stopTimer();

    if (settings.soundEnabled) {
        playSound();
    }

    // Testo notifica coerente con la modalità appena conclusa
    if (finishedMode === "work") {
        sendNotification("Pomodoro finished!", "Great focus — time for a break.");
    } else {
        sendNotification("Break is over!", "Ready for the next Pomodoro?");
    }

    if (settings.useSequence) {
        if (finishedMode === "work") {
            completedPomodoros = Math.min(4, completedPomodoros + 1);
            saveStats();
            setMode(completedPomodoros >= 4 ? "long" : "short");
        } else if (finishedMode === "long") {
            // Terminata la pausa lunga, si riparte da capo con il ciclo di 4 pallini
            completedPomodoros = 0;
            saveStats();
            setMode("work");
        } else {
            setMode("work");
        }
    } else {
        // Senza sequenza, riporta la modalità attuale alla durata iniziale pronta per ripartire
        // (se preferisci restare fermo su 00:00, rimuovi la riga qui sotto e chiama solo render())
        setMode(finishedMode);
    }
}

function tick() {
    if (!isRunning || endTime === null) return;

    // Confrontiamo sempre con Date.now() invece di sottrarre 250 ms a mano:
    // così anche se browser/Notion rallentano gli interval in background non perdiamo secondi.
    remainingMs = Math.max(0, endTime - Date.now());
    render();

    if (remainingMs <= 0) {
        handleSessionComplete();
    }
}

function toggleStartPause() {
    if (isRunning) {
        // Ricalcola il residuo esatto prima di fermare l'interval
        remainingMs = endTime !== null ? Math.max(0, endTime - Date.now()) : remainingMs;
        stopTimer();
        render();
        return;
    }

    // Sblocca l'audio nel momento esatto del clic su "start"
    unlockAudio();

    if (remainingMs <= 0) {
        remainingMs = totalMs;
    }

    endTime = Date.now() + remainingMs;
    isRunning = true;
    // Controllo ogni 250 ms per aggiornare il secondo con reattività (senza pesare sulla CPU)
    intervalId = setInterval(tick, 250);
    render();
}

function resetTimer() {
    setMode(currentMode);
}

// =========================================================
// 7. MODALE IMPOSTAZIONI E TAB
// =========================================================
function switchTab(tabName) {
    els.tabBtns.forEach((btn) => {
        const isActive = btn.dataset.tab === tabName;
        btn.classList.toggle("active", isActive);
        btn.setAttribute("aria-selected", String(isActive));
    });

    els.tabPanels.forEach((panel) => {
        panel.hidden = panel.dataset.panel !== tabName;
    });
}

function syncCustomFieldsVisibility() {
    els.customBgGroup.hidden = els.themeSelect.value !== "custom";
    els.customSoundGroup.hidden = els.soundSelect.value !== "custom";
}

function populateSettingsForm() {
    els.themeSelect.value = settings.theme;
    els.fontSelect.value = settings.font;
    els.notifyToggle.checked = settings.notifications;

    els.pomodoroInput.value = settings.pomodoro;
    els.shortBreakInput.value = settings.shortBreak;
    els.longBreakInput.value = settings.longBreak;
    els.sequenceToggle.checked = settings.useSequence;

    els.soundSelect.value = settings.sound;
    els.soundToggle.checked = settings.soundEnabled;
    els.volumeSlider.value = settings.volume;

    updateVolumeTrack(settings.volume);
    syncCustomFieldsVisibility();
}

function openSettings() {
    populateSettingsForm();
    switchTab("general");
    // showModal() è nativo di <dialog>: apre la modale sopra tutto, attiva ::backdrop e il tasto Esc
    if (!els.settingsDialog.open) {
        els.settingsDialog.showModal();
    }
}

function closeSettings() {
    if (els.settingsDialog.open) {
        els.settingsDialog.close();
    }
}

function handleSaveSettings(event) {
    // Blocchiamo la chiusura automatica di <form method="dialog"> per salvare prima in JS
    event.preventDefault();

    const previousDurationMs = getDurationMs(currentMode);
    const wasTimerFresh = !isRunning && remainingMs === totalMs;
    const previousNotifications = settings.notifications;

    const chosenTheme = els.themeSelect.value;
    const chosenSound = els.soundSelect.value;

    // Se l'utente sceglie "custom" senza aver selezionato alcun file, restiamo sul valore precedente valido
    const nextTheme =
        chosenTheme === "custom" && !customBgObjectUrl
            ? (settings.theme === "custom" ? DEFAULT_SETTINGS.theme : settings.theme)
            : chosenTheme;

    const nextSound =
        chosenSound === "custom" && !customSoundObjectUrl
            ? (settings.sound === "custom" ? DEFAULT_SETTINGS.sound : settings.sound)
            : chosenSound;

    settings = {
        theme: VALID_THEMES.includes(nextTheme) ? nextTheme : DEFAULT_SETTINGS.theme,
        font: VALID_FONTS.includes(els.fontSelect.value) ? els.fontSelect.value : DEFAULT_SETTINGS.font,
        notifications: els.notifyToggle.checked,
        pomodoro: clampNumber(els.pomodoroInput.value, settings.pomodoro, 1, 180),
        shortBreak: clampNumber(els.shortBreakInput.value, settings.shortBreak, 1, 60),
        longBreak: clampNumber(els.longBreakInput.value, settings.longBreak, 1, 90),
        useSequence: els.sequenceToggle.checked,
        sound: VALID_SOUNDS.includes(nextSound) ? nextSound : DEFAULT_SETTINGS.sound,
        soundEnabled: els.soundToggle.checked,
        volume: clampVolume(els.volumeSlider.value)
    };

    saveSettings();
    applyAppearance();

    // Se il timer non sta girando e l'utente ha cambiato la durata della modalità corrente
    // (oppure era fermo all'inizio), aggiorniamo il display. Se era solo in pausa e ha
    // cambiato font/sfondo, non azzeriamo i minuti rimasti!
    const newDurationMs = getDurationMs(currentMode);
    if (!isRunning && (newDurationMs !== previousDurationMs || wasTimerFresh)) {
        totalMs = newDurationMs;
        remainingMs = newDurationMs;
    }

    // Richiedi il permesso solo quando l'utente abilita effettivamente il toggle
    if (settings.notifications && !previousNotifications) {
        requestNotificationPermission();
    }

    render();
    closeSettings();
}

function clearCustomObjectUrls() {
    if (customBgObjectUrl) {
        URL.revokeObjectURL(customBgObjectUrl);
        customBgObjectUrl = null;
    }
    if (customSoundObjectUrl) {
        URL.revokeObjectURL(customSoundObjectUrl);
        customSoundObjectUrl = null;
    }
    els.customBgInput.value = "";
    els.customSoundInput.value = "";
}

function handleResetSettings() {
    const previousDurationMs = getDurationMs(currentMode);

    clearCustomObjectUrls();
    settings = { ...DEFAULT_SETTINGS };
    completedPomodoros = 0;

    saveSettings();
    saveStats();
    applyAppearance();
    populateSettingsForm();

    const newDurationMs = getDurationMs(currentMode);
    if (!isRunning && (newDurationMs !== previousDurationMs || remainingMs === totalMs)) {
        totalMs = newDurationMs;
        remainingMs = newDurationMs;
    }

    render();
}

// =========================================================
// 8. EVENT LISTENER
// =========================================================
function bindEvents() {
    // Controlli principali
    els.startBtn.addEventListener("click", toggleStartPause);
    els.resetBtn.addEventListener("click", resetTimer);
    els.settingsBtn.addEventListener("click", openSettings);

    // Bottoni modalità (pomodoro, short break, long break)
    els.modeBtns.forEach((btn) => {
        btn.addEventListener("click", () => setMode(btn.dataset.mode));
    });

    // Navigazione tab dentro la modale
    els.tabBtns.forEach((btn) => {
        btn.addEventListener("click", () => switchTab(btn.dataset.tab));
    });

    // Mostra/nasconde il caricamento file solo quando l'opzione è "custom"
    els.themeSelect.addEventListener("change", syncCustomFieldsVisibility);
    els.soundSelect.addEventListener("change", syncCustomFieldsVisibility);

    // Upload sfondo custom (solo sessione corrente: revokeObjectURL evita memory leak)
    els.customBgInput.addEventListener("change", (event) => {
        const file = event.target.files?.[0];
        if (!file) return;

        if (customBgObjectUrl) URL.revokeObjectURL(customBgObjectUrl);
        customBgObjectUrl = URL.createObjectURL(file);
    });

    // Upload suono custom (funziona subito anche con il tasto "Test")
    els.customSoundInput.addEventListener("change", (event) => {
        const file = event.target.files?.[0];
        if (!file) return;

        if (customSoundObjectUrl) URL.revokeObjectURL(customSoundObjectUrl);
        customSoundObjectUrl = URL.createObjectURL(file);
    });

    // Slider volume (evento "input" scatta in tempo reale mentre trascini) e anteprima suono
    els.volumeSlider.addEventListener("input", (event) => {
        updateVolumeTrack(event.target.value);
    });

    els.testSoundBtn.addEventListener("click", () => {
        playSound(els.soundSelect.value, Number(els.volumeSlider.value));
    });

    // Salvataggio, chiusura e reset impostazioni
    els.settingsForm.addEventListener("submit", handleSaveSettings);
    els.closeSettingsBtn.addEventListener("click", closeSettings);
    els.resetSettingsBtn.addEventListener("click", handleResetSettings);

    // Chiusura cliccando fuori dal rettangolo della modale (sul ::backdrop).
    // Confrontare con getBoundingClientRect() evita chiusure accidentali cliccando sul padding interno.
    els.settingsDialog.addEventListener("click", (event) => {
        const rect = els.settingsDialog.getBoundingClientRect();
        const clickedOutside =
            event.clientX < rect.left ||
            event.clientX > rect.right ||
            event.clientY < rect.top ||
            event.clientY > rect.bottom;

        if (clickedOutside) {
            closeSettings();
        }
    });

    // Riallineamento immediato quando torni sulla scheda del browser o sull'app Notion
    document.addEventListener("visibilitychange", () => {
        if (!document.hidden && isRunning) {
            tick();
        }
    });
}

// =========================================================
// 9. AVVIO INIZIALE
// =========================================================
function init() {
    loadSettings();
    loadStats();
    applyAppearance();

    totalMs = getDurationMs(currentMode);
    remainingMs = totalMs;

    bindEvents();
    render();
}

init();