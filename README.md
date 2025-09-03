bpmpanda

A tiny mobile‑first metronome web app built with Vite + React and deployed to Firebase Hosting.

- Slider selects BPM (30–400), with quick +/-1 and +/-10.
- Tap tempo: large tap area (3s rolling median, de‑bounced).
- Plays a tick sample (`public/tick.wav`) with audio‑clock scheduling for stable timing.
- Offline‑friendly via a lightweight service worker (static assets cached; HTML and sw.js not cached).

Dev
- `npm run dev` (port 8080)
- `npm run build`
- `npm run deploy`

