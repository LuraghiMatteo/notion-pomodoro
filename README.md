# Notion Pomodoro Timer

Widget Pomodoro minimalista in dark mode pensato per essere incorporato in **Notion** tramite `/embed`. Realizzato in un unico file statico (`index.html`) senza dipendenze esterne né build step, pronto per la pubblicazione con **GitHub Pages**.

**URL del widget:** `https://luraghimatteo.github.io/notion-pomodoro/`

## Funzionalità

- **Tre modalità:** Pomodoro (25 min), Pausa breve (5 min) e Pausa lunga (15 min) con passaggio automatico alla pausa lunga ogni 4 sessioni completate.
- **Timer preciso in background:** calcolo basato su timestamp (`Date.now()`) invece che su un semplice decremento, così da non perdere secondi quando la scheda o l'app non è in primo piano.
- **Suono di fine sessione:** avviso audio generato tramite Web Audio API (nessun file audio esterno richiesto) attivabile o disattivabile dalle impostazioni.
- **Contatore giornaliero:** tiene traccia delle sessioni completate nella giornata corrente.
- **Tema dark e layout responsivo:** colori di default pensati per integrarsi con la dark mode di Notion (`#191919`) e dimensioni adattabili al blocco iframe.
- **Configurazione flessibile:** modifica delle durate dal pannello impostazioni (icona ingranaggio) oppure direttamente tramite parametri nell'URL.

## Come usarlo in Notion

1. Copia l'URL pubblicato su GitHub Pages (`https://luraghimatteo.github.io/notion-pomodoro/`).
2. Apri la tua pagina Notion e posizionati su una riga vuota.
3. Incolla il link e scegli **Create embed** (o **Crea incorporamento**), oppure usa il comando `/embed`.
4. Ridimensiona i bordi del riquadro fino a ottenere l'ingombro desiderato.

## Personalizzazione via URL

Puoi riutilizzare lo stesso widget su pagine Notion diverse passando parametri in query string (i colori vanno inseriti in esadecimale a 6 cifre, **senza `#`**):

| Parametro | Default | Descrizione |
| --- | --- | --- |
| `work` | `25` | Durata della sessione Pomodoro in minuti (`1–180`) |
| `short` | `5` | Durata della pausa breve in minuti (`1–180`) |
| `long` | `15` | Durata della pausa lunga in minuti (`1–180`) |
| `bg` | `191919` | Colore di sfondo (es. `191919`) |
| `accent` | `4d9e81` | Colore principale per pulsanti attivi e barra di avanzamento |

Esempio:

```text
[https://luraghimatteo.github.io/notion-pomodoro/?work=50&short=10&long=20&bg=191919&accent=4da3ff](https://luraghimatteo.github.io/notion-pomodoro/?work=50&short=10&long=20&bg=191919&accent=4da3ff)
```

> **Nota:** le preferenze salvate dall'icona dell'ingranaggio e il contatore giornaliero restano nel `localStorage` del browser/client in uso (con fallback sicuro se lo storage è bloccato nell'iframe). I parametri nell'URL hanno precedenza sulle durate salvate in locale.

## Sviluppo in locale e deploy

```bash
git clone [https://github.com/LuraghiMatteo/notion-pomodoro.git](https://github.com/LuraghiMatteo/notion-pomodoro.git)
cd notion-pomodoro
```

Apri `index.html` nel browser (o con Live Server in VS Code) per testare le modifiche. La pubblicazione avviene automaticamente tramite **GitHub Pages** dal branch `main` (root `/`) a ogni `git push`.

## Stack

- HTML5
- CSS3 (layout fluido e variabili CSS)
- JavaScript vanilla (Web Audio API, `localStorage`)
- GitHub Pages
