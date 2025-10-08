import { useState, useRef, useEffect } from "react";
import {
  Camera,
  RefreshCw,
  Printer,
  Sparkles,
  Download,
  Github,
  ImagePlus,
  Images,
  QrCode,
  Wand2,
  RotateCcw,
  ShieldAlert,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import QRCode from "qrcode";

/**
 * Photobox — Version complète STABLE (JS pur, Vite + React + Tailwind v4)
 * ✔ Photo simple + Bande (3)
 * ✔ Stickers & Cadres (néon/film)
 * ✔ QR code
 * ✔ Caméra robuste (HD par défaut 1280×720, autoplay overlay, device select, fallback 640×480)
 */

function DigitalAIBackground() {
  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div className="absolute -top-32 -left-32 h-96 w-96 rounded-full blur-3xl opacity-30 bg-gradient-to-tr from-fuchsia-500 via-violet-500 to-cyan-400 animate-pulse" />
      <div className="absolute bottom-0 right-0 h-[28rem] w-[28rem] rounded-full blur-3xl opacity-25 bg-gradient-to-br from-emerald-400 via-cyan-400 to-indigo-500 animate-[pulse_9s_ease-in-out_infinite]" />
      <svg className="absolute inset-0 w-full h-full opacity-20" xmlns="http://www.w3.org/2000/svg">
        {Array.from({ length: 22 }).map((_, i) => (
          <line key={i} x1={(i / 22) * 100 + "%"} y1="0" x2={(i / 22) * 100 + "%"} y2="100%" stroke="#64748b" strokeWidth="0.5" />
        ))}
        {Array.from({ length: 12 }).map((_, i) => (
          <line key={"h" + i} x1="0" y1={(i / 12) * 100 + "%"} x2="100%" y2={(i / 12) * 100 + "%"} stroke="#64748b" strokeWidth="0.5" />
        ))}
      </svg>
    </div>
  );
}

const STICKERS = ["😎", "🎉", "💖", "🤖", "🪩"];
const FRAMES = [
  { id: "none", label: "Aucun" },
  { id: "neon", label: "Néon" },
  { id: "film", label: "Film" },
];

function isLocalhost() {
  return /^(localhost|127\.0\.0\.1|\[::1\])$/.test(window.location.hostname);
}

function mapMediaErrorName(name) {
  if (name === "NotAllowedError" || name === "SecurityError") return "Permission refusée. Autorise la caméra dans les paramètres du site.";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "Aucune caméra détectée (ou contrainte non satisfaite).";
  if (name === "NotReadableError" || name === "TrackStartError") return "Caméra occupée par une autre application (Zoom/Teams/OBS).";
  return "Erreur inattendue. Consulte la console pour les détails.";
}

export default function PhotoboxApp() {
  // --- États ---
  const [photo, setPhoto] = useState(null);
  const [countdown, setCountdown] = useState(null);
  const [mirrored, setMirrored] = useState(true);
  const [status, setStatus] = useState("idle"); // idle | requesting | live | error
  const [errorMsg, setErrorMsg] = useState("");
  const [frame, setFrame] = useState("none"); // none | neon | film
  const [stickers, setStickers] = useState([]); // {emoji, x, y, size}
  const [qrDataUrl, setQrDataUrl] = useState(null);
  const [mode, setMode] = useState("single"); // single | strip
  const [stripShots, setStripShots] = useState([]);
  const [capturingStrip, setCapturingStrip] = useState(false);
  // Debug webcam
  const [devices, setDevices] = useState([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState("");
  const [isStarting, setIsStarting] = useState(false); // anti course
  const [needsUserTap, setNeedsUserTap] = useState(false); // autoplay fallback
  const [quality, setQuality] = useState("1080p"); // '1080p' | '720p' | '480p' | 'max'
  const [trackInfo, setTrackInfo] = useState(null); // getSettings() snapshot

  // --- Refs ---
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const stripShotsRef = useRef([]);

  // --- Effets ---
  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, []);

  useEffect(() => { stripShotsRef.current = stripShots; }, [stripShots]);

  // Génération du QR à chaque nouvelle photo
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        if (!photo) { setQrDataUrl(null); return; }
        const blob = await (await fetch(photo)).blob();
        const url = URL.createObjectURL(blob);
        const dataUrl = await QRCode.toDataURL(url, { margin: 1, width: 256 });
        if (alive) setQrDataUrl(dataUrl);
      } catch (e) {
        console.warn("QR generation failed", e);
        if (alive) setQrDataUrl(null);
      }
    })();
    return () => { alive = false; };
  }, [photo]);

  // --- Canvas helpers ---
  function clipRoundedRect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
    ctx.clip();
  }

  function drawFrame(ctx, w, h) {
    if (frame === "none") return;
    if (frame === "neon") {
      ctx.save();
      ctx.strokeStyle = "rgba(168, 85, 247, 0.9)"; // violet
      ctx.shadowColor = "rgba(99,102,241,0.9)";
      ctx.shadowBlur = 30;
      ctx.lineWidth = 20;
      ctx.strokeRect(15, 15, w - 30, h - 30);
      ctx.restore();
    } else if (frame === "film") {
      ctx.save();
      ctx.fillStyle = "rgba(0,0,0,0.85)";
      ctx.fillRect(0, 0, w, 40);
      ctx.fillRect(0, h - 40, w, 40);
      const hole = 14; const gap = 10; let x = 10;
      ctx.fillStyle = "#fff";
      while (x + hole < w - 10) { ctx.fillRect(x, 15, hole, 10); ctx.fillRect(x, h - 25, hole, 10); x += hole + gap; }
      ctx.restore();
    }
  }

  function drawStickers(ctx) {
    for (const s of stickers) {
      const size = s.size || 96;
      ctx.save();
      ctx.font = `bold ${size}px system-ui, Apple Color Emoji, Segoe UI Emoji`;
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(s.emoji, s.x, s.y);
      ctx.restore();
    }
  }

  function captureToDataURL() {
    const canvas = canvasRef.current; const video = videoRef.current;
    if (!canvas || !video) return null;
    const w = video.videoWidth || 1280;
    const h = video.videoHeight || 720;
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext("2d"); if (!ctx) return null;
    ctx.save();
    if (mirrored) { ctx.translate(w, 0); ctx.scale(-1, 1); }
    ctx.drawImage(video, 0, 0, w, h);
    ctx.restore();
    drawStickers(ctx);
    drawFrame(ctx, w, h);
    return canvas.toDataURL("image/png");
  }

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });
  }

  async function composePhotostrip(shots) {
    const count = Math.max(1, Math.min(3, shots.length));
    const panelW = 450, panelH = 600, gap = 24, margin = 40;
    const width = margin * 2 + panelW;
    const height = margin * 2 + count * panelH + (count - 1) * gap;
    const c = document.createElement("canvas"); c.width = width; c.height = height;
    const ctx = c.getContext("2d");

    const grd = ctx.createLinearGradient(0, 0, width, height);
    grd.addColorStop(0, "#0f172a"); grd.addColorStop(1, "#312e81");
    ctx.fillStyle = grd; ctx.fillRect(0, 0, width, height);

    let y = margin;
    for (let i = 0; i < count; i++) {
      const img = await loadImage(shots[i]);
      const dx = margin, dy = y, dw = panelW, dh = panelH;
      ctx.save();
      clipRoundedRect(ctx, dx, dy, dw, dh, 18);
      const iw = img.width, ih = img.height;
      const scale = Math.max(dw / iw, dh / ih);
      const drawW = iw * scale, drawH = ih * scale;
      const offX = dx + (dw - drawW) / 2; const offY = dy + (dh - drawH) / 2;
      ctx.drawImage(img, offX, offY, drawW, drawH);
      ctx.restore();
      ctx.strokeStyle = "rgba(255,255,255,0.15)"; ctx.lineWidth = 2;
      ctx.save(); clipRoundedRect(ctx, dx, dy, dw, dh, 18); ctx.stroke(); ctx.restore();
      y += panelH + gap;
    }

    ctx.fillStyle = "rgba(255,255,255,0.9)"; ctx.font = "600 22px system-ui, -apple-system, Segoe UI, Roboto";
    ctx.fillText(`Photobox • ${new Date().toLocaleString()}`, margin, height - 12);

    return c.toDataURL("image/png");
  }

  // --- Caméra ---
  async function startCamera(forceHD) {
    if (isStarting) return; // évite les courses
    setIsStarting(true);
    if (!window.isSecureContext && !isLocalhost()) {
      setIsStarting(false);
      setStatus("error"); setErrorMsg("HTTPS requis (ou utiliser localhost)"); return;
    }
    try {
      setStatus("requesting"); setErrorMsg(""); setNeedsUserTap(false);

      // 1) Recenser les devices
      const devs = await navigator.mediaDevices.enumerateDevices();
      const videoInputs = devs.filter(d => d.kind === 'videoinput');
      setDevices(videoInputs);
      const deviceId = selectedDeviceId || (videoInputs[0] && videoInputs[0].deviceId) || undefined;

      // 2) Choix de contrainte selon 'quality' + fallbacks
      const wanted = (q) => {
        const base = (w, h) => deviceId
          ? { video: { deviceId: { exact: deviceId }, width: w, height: h, frameRate: { ideal: 30 }, facingMode: 'user' }, audio: false }
          : { video: { width: w, height: h, frameRate: { ideal: 30 }, facingMode: 'user' }, audio: false };
        if (q === 'max') return deviceId ? { video: { deviceId: { exact: deviceId }, width: { ideal: 2560 }, height: { ideal: 1440 }, frameRate: { ideal: 30 }, facingMode: 'user' }, audio: false } : { video: { width: { ideal: 2560 }, height: { ideal: 1440 }, frameRate: { ideal: 30 }, facingMode: 'user' }, audio: false };
        if (q === '1080p') return base(1920, 1080);
        if (q === '720p') return base(1280, 720);
        return base(640, 480);
      };

      const trials = [wanted(quality), wanted('720p'), wanted('480p')];
      let stream;
      let lastErr = null;
      for (const c of trials) {
        try { stream = await navigator.mediaDevices.getUserMedia(c); break; } catch (e) { lastErr = e; }
      }
      if (!stream) throw lastErr || new Error('Impossible d\'obtenir la caméra');

      console.log("Devices:", devs);
      console.log("Selected deviceId:", deviceId);
      console.log("Tracks:", stream.getTracks());
      console.log("Video tracks:", stream.getVideoTracks());
      const vt = stream.getVideoTracks();
      if (!vt.length) { setStatus("error"); setErrorMsg("Aucune piste vidéo disponible"); setIsStarting(false); return; }
      const settings = vt[0].getSettings ? vt[0].getSettings() : null;
      setTrackInfo(settings);

      // 3) Stop ancien flux + reset
      if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = stream;

      const videoEl = videoRef.current;
      if (videoEl) {
        if (videoEl.pause) { videoEl.pause(); }
        videoEl.srcObject = null;
        videoEl.srcObject = stream;
        // Rendre l'aperçu immédiatement pour permettre le clic overlay si autoplay est bloqué
        // status déjà passé à 'live' dès l'attachement du flux
        await new Promise((resolve) => {
          if (videoEl.readyState >= 2) resolve();
          else {
            const onMeta = () => { videoEl.removeEventListener('loadedmetadata', onMeta); resolve(); };
            videoEl.addEventListener('loadedmetadata', onMeta, { once: true });
          }
        });
        try {
          await videoEl.play();
        } catch (e) {
          // Autoplay gate → on demande un tap utilisateur
          console.warn('video.play() requiert une interaction utilisateur', e);
          setNeedsUserTap(true);
        }
      }
      setStatus("live");
    } catch (err) {
      console.error(err);
      setStatus("error");
      setErrorMsg(mapMediaErrorName(err && err.name ? err.name : "UnknownError"));
    } finally {
      setIsStarting(false);
    }
  }

  function stopCamera() {
    if (streamRef.current) { streamRef.current.getTracks().forEach((t) => t.stop()); streamRef.current = null; }
    setStatus("idle");
  }

  function capture() {
    const url = captureToDataURL(); if (!url) return; setPhoto(url); stopCamera();
  }

  // Permet de monter en définition "à chaud" sans recréer tout le stream
  async function applyQualityPreset(q) {
    setQuality(q);
    try {
      if (!streamRef.current) { await startCamera(true); return; }
      const track = streamRef.current.getVideoTracks()[0];
      if (!track) { await startCamera(true); return; }
      const preset = (qq) => {
        if (qq === 'max') return { width: { ideal: 2560 }, height: { ideal: 1440 }, frameRate: { ideal: 30 } };
        if (qq === '1080p') return { width: 1920, height: 1080, frameRate: { ideal: 30 } };
        if (qq === '720p') return { width: 1280, height: 720, frameRate: { ideal: 30 } };
        return { width: 640, height: 480, frameRate: { ideal: 30 } };
      };
      await track.applyConstraints(preset(q));
      const s = track.getSettings ? track.getSettings() : null;
      setTrackInfo(s);
      const v = videoRef.current;
      if (v) { v.srcObject = streamRef.current; try { await v.play(); } catch(e){} }
    } catch (e) {
      console.warn('applyConstraints failed, relaunching stream', e);
      await startCamera(true);
    }
  }

  function startCountdown() {
    let n = 3; setCountdown(n);
    const id = setInterval(() => { n -= 1; if (n === 0) { clearInterval(id); setCountdown(null); capture(); } else setCountdown(n); }, 700);
  }

  async function startStripSequence() {
    if (capturingStrip) return;
    setStripShots([]); setCapturingStrip(true);
    if (status !== "live") await startCamera(true);
    const takeOne = async () => new Promise((resolve) => {
      let n = 3; setCountdown(n);
      const id = setInterval(() => { n -= 1; if (n === 0) { clearInterval(id); setCountdown(null); const shot = captureToDataURL(); if (shot) setStripShots((s) => [...s, shot]); resolve(); } else setCountdown(n); }, 700);
    });
    for (let i = 0; i < 3; i++) { // eslint-disable-next-line no-await-in-loop
      await takeOne();
    }
    stopCamera();
    const strip = await composePhotostrip(stripShotsRef.current || []);
    setPhoto(strip);
    setCapturingStrip(false);
  }

  function printPhoto() {
    if (!photo) return;
    const w = window.open("", "_blank"); if (!w) return;
    w.document.write(`<style>body,html{margin:0} img{width:100vw;height:100vh;object-fit:contain}</style><img src="${photo}"/>`);
    w.document.close(); w.focus(); w.print();
  }

  function useDemoImage() {
    const c = document.createElement("canvas"); c.width = 1280; c.height = 720; const g = c.getContext("2d");
    const grd = g.createLinearGradient(0, 0, c.width, c.height); grd.addColorStop(0, "#8b5cf6"); grd.addColorStop(1, "#06b6d4");
    g.fillStyle = grd; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = "rgba(255,255,255,0.9)"; g.font = "bold 84px system-ui, -apple-system, Segoe UI, Roboto"; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText("Photo démo", c.width/2, c.height/2);
    setPhoto(c.toDataURL("image/png"));
  }

  async function testRawCapture() {
    try {
      if (!streamRef.current) { setErrorMsg('Pas de stream: clique "Activer la caméra"'); return; }
      const track = streamRef.current.getVideoTracks()[0];
      if (!track) { setErrorMsg('Aucune piste vidéo'); return; }
      if (window.ImageCapture) {
        const cap = new window.ImageCapture(track);
        const blob = await cap.takePhoto().catch(async () => cap.grabFrame().then((bmp) => {
          const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height; const ctx = c.getContext('2d'); ctx.drawImage(bmp, 0, 0); return new Promise(res => c.toBlob(res, 'image/png')); }));
        if (blob) { setPhoto(URL.createObjectURL(blob)); stopCamera(); }
        else setErrorMsg('ImageCapture: échec de capture');
      } else {
        const url = captureToDataURL(); if (url) { setPhoto(url); stopCamera(); } else setErrorMsg('Fallback capture échouée');
      }
    } catch (e) { console.error(e); setErrorMsg('Raw capture error: ' + e.message); }
  }

  function addSticker(emoji) { setStickers([...stickers, { emoji, x: 640, y: 360, size: 96 }]); }
  function resetAll() { setPhoto(null); setStatus("idle"); setStripShots([]); setCapturingStrip(false); setErrorMsg(""); }

  // --- Rendu ---
  const showPreviewSingle = status !== "idle" && !photo && mode === "single";
  const showPreviewStrip = status !== "idle" && !photo && mode === "strip";

  return (
    <div className="relative min-h-screen flex items-center justify-center bg-neutral-950 text-white selection:bg-fuchsia-500/60">
      <DigitalAIBackground />

      {/* Top bar */}
      <div className="absolute top-0 inset-x-0 flex items-center justify-between p-4 text-sm/relaxed">
        <div className="flex items-center gap-2 text-white/80">
          <Sparkles className="h-5 w-5" />
          <span className="tracking-wider uppercase">Photobox AI</span>
        </div>
        <div className="flex items-center gap-2 text-white/70">
          <button onClick={() => setMirrored((m) => !m)} className="px-3 py-1 rounded-full bg-white/10 hover:bg-white/15 backdrop-blur border border-white/10 transition">{mirrored ? "Miroir: ON" : "Miroir: OFF"}</button>
          <a href="https://github.com/" target="_blank" rel="noreferrer" className="px-3 py-1 rounded-full bg-white/10 hover:bg-white/15 backdrop-blur border border-white/10 transition flex items-center gap-2"><Github className="h-4 w-4"/>Code</a>
        </div>
      </div>

      {/* Card principale */}
      <motion.div initial={{ y: 12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="relative w-[min(92vw,1140px)] rounded-3xl border border-white/15 bg-white/5 backdrop-blur-xl shadow-[0_0_0_1px_rgba(255,255,255,0.08)] p-5 md:p-8" style={{ boxShadow: "0 10px 50px rgba(99, 102, 241, 0.25)" }}>
        <div className="grid md:grid-cols-5 gap-5 md:gap-6">
          {/* Zone vidéo / aperçu */}
          <div className="md:col-span-3 relative rounded-2xl overflow-hidden border border-white/10 bg-black/40">
            {showPreviewSingle ? (
              <div className="relative">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  style={{ aspectRatio: '16 / 9' }}
                  className={`w-full object-cover ${mirrored ? "scale-x-[-1]" : ""}`}
                />
                {needsUserTap && (
                  <button
                    onClick={async () => { try { await videoRef.current.play(); setNeedsUserTap(false); } catch(e){} }}
                    className="absolute inset-0 m-auto h-14 w-56 rounded-xl bg-white/15 border border-white/30 backdrop-blur text-white font-medium"
                  >Cliquer pour lancer l'aperçu</button>
                )}
                <AnimatePresence>
                  {countdown && (
                    <motion.div key="cd" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 grid place-items-center backdrop-blur-sm">
                      <motion.div initial={{ scale: 0.6 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 200, damping: 15 }} className="h-36 w-36 rounded-full bg-white/10 border border-white/30 grid place-items-center text-6xl font-black tracking-tight shadow-2xl">{countdown}</motion.div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            ) : showPreviewStrip ? (
              <div className="relative">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  style={{ aspectRatio: '16 / 9' }}
                  className={`w-full object-cover ${mirrored ? "scale-x-[-1]" : ""}`}
                />
                {needsUserTap && (
                  <button
                    onClick={async () => { try { await videoRef.current.play(); setNeedsUserTap(false); } catch(e){} }}
                    className="absolute inset-0 m-auto h-14 w-56 rounded-xl bg-white/15 border border-white/30 backdrop-blur text-white font-medium"
                  >Cliquer pour lancer l'aperçu</button>
                )}
                <div className="absolute top-3 left-3 text-xs bg-white/10 border border-white/20 px-2 py-1 rounded-full">Bande — prises: {stripShots.length}/3</div>
                <AnimatePresence>
                  {countdown && (
                    <motion.div key="cd2" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 grid place-items-center backdrop-blur-sm">
                      <motion.div initial={{ scale: 0.6 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 200, damping: 15 }} className="h-36 w-36 rounded-full bg-white/10 border border-white/30 grid place-items-center text-6xl font-black tracking-tight shadow-2xl">{countdown}</motion.div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            ) : photo ? (
              <img src={photo} alt="photo" className="w-full object-contain" style={{ aspectRatio: mode === "strip" ? undefined : '16 / 9' }} />
            ) : (
              <div className="aspect-video w-full grid place-items-center p-8">
                <div className="text-center space-y-3 max-w-md">
                  {status === "error" ? (
                    <>
                      <ShieldAlert className="w-10 h-10 mx-auto opacity-80" />
                      <p className="text-white/80 font-medium">Erreur caméra</p>
                      <p className="text-sm text-white/60">{errorMsg}</p>
                    </>
                  ) : (
                    <>
                      <Camera className="w-10 h-10 mx-auto opacity-80" />
                      <p className="text-white/80 font-medium">Prêt à démarrer la caméra</p>
                      <p className="text-sm text-white/60">Clique sur "Activer la caméra" pour commencer.</p>
                    </>
                  )}
                </div>
              </div>
            )}
            <canvas ref={canvasRef} className="hidden" />
          </div>

          {/* Panneau latéral */}
          <div className="md:col-span-2 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 mb-2">
                <h1 className="text-2xl md:text-3xl font-semibold tracking-tight flex items-center gap-2"><Sparkles className="h-6 w-6" /> Mode Photo Booth</h1>
                <Wand2 className="opacity-70" />
              </div>
              <p className="text-white/70 leading-relaxed">Souriez ✨ Compte à rebours rapide pour des poses spontanées.</p>

              {/* Sélecteur de webcam (debug) */}
              {devices.length > 0 && (
                <div className="mt-4">
                  <div className="text-xs mb-1 text-white/60">Webcam</div>
                  <select
                    className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2"
                    value={selectedDeviceId}
                    onChange={(e) => setSelectedDeviceId(e.target.value)}
                  >
                    <option value="">(Par défaut)</option>
                    {devices.map(d => (
                      <option key={d.deviceId} value={d.deviceId}>{d.label || `Caméra ${d.deviceId.slice(0,6)}...`}</option>
                    ))}
                  </select>
                </div>
              )}

              {/* Qualité vidéo */}
              <div className="mt-4">
                <div className="text-xs mb-1 text-white/60">Qualité</div>
                <div className="grid grid-cols-4 gap-2">
                  {['480p','720p','1080p','max'].map(q => (
                    <button key={q} onClick={() => applyQualityPreset(q)} className={`px-2 py-1 rounded-lg border text-xs ${quality===q? 'border-white/40 bg-white/15':'border-white/15 bg-white/5 hover:bg-white/10'}`}>{q.toUpperCase()}</button>
                  ))}
                </div>
                {trackInfo && (
                  <div className="mt-1 text-[11px] text-white/50">
                    Flux actuel: {trackInfo.width}×{trackInfo.height}{trackInfo.frameRate?` @ ${Math.round(trackInfo.frameRate)}fps`:''}
                  </div>
                )}
              </div>

              {/* Sélecteur de mode */}
              <div className="mt-4 grid grid-cols-2 gap-2">
                <button onClick={() => { setMode("single"); setPhoto(null); }} className={`px-3 py-2 rounded-xl border ${mode === "single" ? "border-fuchsia-300/40 bg-fuchsia-300/10" : "border-white/15 bg-white/5 hover:bg-white/10"} transition flex items-center justify-center gap-2`}><ImagePlus className="h-5 w-5"/> Photo</button>
                <button onClick={() => { setMode("strip"); setPhoto(null); setStripShots([]); }} className={`px-3 py-2 rounded-xl border ${mode === "strip" ? "border-cyan-300/40 bg-cyan-300/10" : "border-white/15 bg-white/5 hover:bg-white/10"} transition flex items-center justify-center gap-2`}><Images className="h-5 w-5"/> Bande (3)</button>
              </div>

              {/* Personnalisation */}
              <div className="mt-4 grid gap-3">
                <div>
                  <div className="text-xs mb-1 text-white/60">Cadre</div>
                  <div className="flex flex-wrap gap-2">
                    {FRAMES.map((f) => (
                      <button key={f.id} onClick={() => setFrame(f.id)} className={`px-3 py-1 rounded-full border ${frame === f.id ? "border-white/40 bg-white/15" : "border-white/15 bg-white/5 hover:bg-white/10"}`}>{f.label}</button>
                    ))}
                  </div>
                </div>
                <div>
                  <div className="text-xs mb-1 text-white/60">Stickers</div>
                  <div className="flex flex-wrap gap-2">
                    {STICKERS.map((e) => (
                      <button key={e} onClick={() => addSticker(e)} className="px-3 py-1 rounded-full border border-white/15 bg-white/5 hover:bg-white/10">{e}</button>
                    ))}
                    <button onClick={() => setStickers([])} className="px-3 py-1 rounded-full border border-white/15 bg-white/5 hover:bg-white/10 flex items-center gap-2"><RotateCcw className="h-4 w-4"/> Tout retirer</button>
                  </div>
                </div>
              </div>

              {/* Actions */}
              {!photo ? (
                <div className="mt-6 grid gap-3">
                  {status === "live" ? (
                    mode === "single" ? (
                      <button onClick={startCountdown} className="group relative overflow-hidden rounded-2xl px-6 py-4 text-lg font-semibold tracking-wide bg-gradient-to-r from-fuchsia-500 via-violet-500 to-cyan-400">
                        <span className="relative z-10 flex items-center justify-center gap-3"><Camera className="h-6 w-6"/> Prendre la photo</span>
                        <span className="absolute inset-0 opacity-0 group-hover:opacity-100 transition bg-white/20" />
                      </button>
                    ) : (
                      <button disabled={capturingStrip} onClick={startStripSequence} className="group relative overflow-hidden rounded-2xl px-6 py-4 text-lg font-semibold tracking-wide bg-gradient-to-r from-cyan-500 via-sky-500 to-indigo-400 disabled:opacity-60">
                        <span className="relative z-10 flex items-center justify-center gap-3"><Images className="h-6 w-6"/>{capturingStrip ? "En cours..." : "Capturer la bande (3)"}</span>
                        <span className="absolute inset-0 opacity-0 group-hover:opacity-100 transition bg-white/20" />
                      </button>
                    )
                  ) : (
                    <div className="grid gap-3">
                      <button onClick={() => startCamera(true)} className="rounded-2xl px-4 py-3 border border-white/15 bg-white/5 hover:bg-white/10 transition flex items-center justify-center gap-2"><Camera className="h-5 w-5"/> Activer la caméra</button>
                      <div className="grid grid-cols-2 gap-2">
                        <button onClick={() => startCamera(true)} className="rounded-xl px-3 py-2 border border-white/15 bg-white/5 hover:bg-white/10 text-xs">Forcer 1280×720</button>
                        <button onClick={async () => { setSelectedDeviceId(selectedDeviceId); await startCamera(true); }} className="rounded-xl px-3 py-2 border border-white/15 bg-white/5 hover:bg-white/10 text-xs">Relancer avec sélection</button>
                      </div>
                      <button onClick={useDemoImage} className="rounded-2xl px-4 py-3 border border-white/15 bg-white/5 hover:bg-white/10 transition flex items-center justify-center gap-2"><Download className="h-5 w-5"/> Utiliser une image de démo</button>
                      <button onClick={testRawCapture} className="rounded-xl px-3 py-2 border border-white/15 bg-white/5 hover:bg-white/10 text-xs">Test capture brute</button>
                    </div>
                  )}

                  {errorMsg && (<p className="text-xs text-white/60 mt-2">{errorMsg}</p>)}
                </div>
              ) : (
                <div className="mt-6 grid gap-3">
                  <div className="grid grid-cols-2 gap-3">
                    <button onClick={resetAll} className="rounded-2xl px-4 py-4 border border-amber-200/30 bg-amber-300/10 hover:bg-amber-300/20 text-amber-100 font-medium flex items-center justify-center gap-2"><RefreshCw className="h-5 w-5"/> Recommencer</button>
                    <button onClick={printPhoto} className="rounded-2xl px-4 py-4 border border-emerald-200/30 bg-emerald-300/10 hover:bg-emerald-300/20 text-emerald-100 font-medium flex items-center justify-center gap-2"><Printer className="h-5 w-5"/> Imprimer</button>
                  </div>
                  <a download={mode === "strip" ? "photostrip.png" : "photo.png"} href={photo} className="rounded-2xl px-4 py-4 border border-white/15 bg-white/5 hover:bg-white/10 transition flex items-center justify-center gap-2"><Download className="h-5 w-5"/> Télécharger</a>

                  {/* QR code */}
                  <div className="mt-2 p-3 rounded-xl border border-white/10 bg-white/5 grid grid-cols-[auto,1fr] gap-3 items-center">
                    <div className="w-28 h-28 bg-white rounded-lg grid place-items-center overflow-hidden">{qrDataUrl ? <img src={qrDataUrl} alt="QR" className="w-full h-full object-contain"/> : <QrCode className="w-10 h-10 text-black"/>}</div>
                    <div className="text-sm text-white/80">
                      <div className="font-semibold mb-1">Télécharger via QR</div>
                      <div className="text-white/60">Scannez avec votre téléphone pour ouvrir la photo (URL locale éphémère).</div>
                    </div>
                  </div>
                </div>
              )}

              {status === "error" && !photo && (
                <div className="text-xs text-white/60 mt-3 space-y-1">
                  <p>Conseils :</p>
                  <ul className="list-disc list-inside space-y-1">
                    <li>Fermer les apps qui utilisent la caméra (Zoom/Teams/OBS)</li>
                    <li>Vérifier les permissions (icône cadenas → Caméra → Autoriser)</li>
                    <li>Hors localhost, utiliser <span className="font-mono">https://</span></li>
                  </ul>
                </div>
              )}
            </div>

            <p className="mt-6 text-xs text-white/50">Astuce : approchez-vous pour un meilleur cadrage. L'image est traitée en plein écran au tirage.</p>
          </div>
        </div>
      </motion.div>

      {/* Footer */}
      <div className="absolute bottom-3 inset-x-0 text-center text-xs text-white/50">Fait avec amour • UI néon + verre • Bande 3 poses • Stickers/Frames • QR</div>
    </div>
  );
}
