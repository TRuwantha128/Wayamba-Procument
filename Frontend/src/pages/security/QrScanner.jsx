import { useEffect, useRef, useState } from "react";
import { Flashlight, X } from "lucide-react";

// Camera QR reader. Uses the phone's own reader when it has one, otherwise jsQR.
export default function QrScanner({ onCode, onClose }) {
  const videoRef = useRef(null);
  const [error, setError] = useState("");
  const [torch, setTorch] = useState(null);

  useEffect(() => {
    let stream = null;
    let timer = null;
    let stopped = false;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true });

    const stop = () => {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };

    const start = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setError(window.isSecureContext
          ? "This phone's browser cannot open the camera. Type the pass number instead."
          : "The camera needs a secure (https) address. Type the pass number instead.");
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
      } catch (err) {
        setError(err?.name === "NotAllowedError"
          ? "Camera permission is blocked. Allow the camera for this app in the phone settings, or type the pass number."
          : err?.name === "NotFoundError" ? "No camera found. Type the pass number instead." : "The camera could not start. Type the pass number instead.");
        return;
      }
      if (stopped) { stream.getTracks().forEach((t) => t.stop()); return; }
      const video = videoRef.current;
      video.srcObject = stream;
      await video.play().catch(() => {});
      const track = stream.getVideoTracks()[0];
      if (track?.getCapabilities?.().torch) setTorch({ track, on: false });

      let detector = null;
      if ("BarcodeDetector" in window) {
        try {
          const formats = await window.BarcodeDetector.getSupportedFormats();
          if (formats.includes("qr_code")) detector = new window.BarcodeDetector({ formats: ["qr_code"] });
        } catch { detector = null; }
      }
      const jsQR = detector ? null : (await import("jsqr")).default;

      const tick = async () => {
        if (stopped) return;
        let text = null;
        if (video.readyState >= 2 && video.videoWidth) {
          try {
            if (detector) {
              const found = await detector.detect(video);
              text = found[0]?.rawValue || null;
            } else {
              const scale = Math.min(1, 720 / Math.max(video.videoWidth, video.videoHeight));
              canvas.width = Math.round(video.videoWidth * scale);
              canvas.height = Math.round(video.videoHeight * scale);
              ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
              const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
              text = jsQR(img.data, img.width, img.height, { inversionAttempts: "dontInvert" })?.data || null;
            }
          } catch { text = null; }
        }
        if (text && !stopped) {
          stop();
          navigator.vibrate?.(80);
          onCode(text);
          return;
        }
        timer = setTimeout(tick, 120);
      };
      tick();
    };

    start();
    return stop;
  }, []);

  const toggleTorch = async () => {
    if (!torch) return;
    try {
      await torch.track.applyConstraints({ advanced: [{ torch: !torch.on }] });
      setTorch({ ...torch, on: !torch.on });
    } catch { setTorch(null); }
  };

  return (
    <div className="sec-scanner">
      {error ? (
        <div className="sec-scanner-error">{error}</div>
      ) : (
        <>
          <video ref={videoRef} playsInline muted className="sec-video" />
          <div className="sec-frame" aria-hidden="true"><span /></div>
          <p className="sec-scanner-hint">Point the camera at the QR code on the supplier's gate pass</p>
        </>
      )}
      <div className="sec-scanner-tools">
        {torch && (
          <button type="button" className={`sec-round ${torch.on ? "on" : ""}`} onClick={toggleTorch} aria-label={torch.on ? "Turn light off" : "Turn light on"}>
            <Flashlight size={22} />
          </button>
        )}
        <button type="button" className="sec-round" onClick={onClose} aria-label="Close camera"><X size={22} /></button>
      </div>
    </div>
  );
}
