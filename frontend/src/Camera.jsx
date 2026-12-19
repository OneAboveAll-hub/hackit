import { useLang } from "./Language";
import React, { useEffect, useState, useRef } from "react";
import { Camera, Upload, RefreshCw } from "lucide-react";

function Live({ side, close, capture, flip, fail }) {
  const { t: tr } = useLang();
  const video = useRef(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let disposed = false,
      stream;
    function stop() {
      stream?.getTracks().forEach((t) => t.stop());
    }
    function leave() {
      stop();
      close();
    }
    function visibility() {
      if (document.hidden) leave();
    }
    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) {
        fail(
          "Live camera is unavailable here. Open the app on localhost or HTTPS, or upload a photo.",
        );
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: side },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
        });
        if (disposed) return stop();
        stream.getVideoTracks()[0].onended = () => {
          if (!disposed)
            fail("Camera disconnected. Try again or upload a photo.");
        };
        video.current.srcObject = stream;
        await video.current.play();
        if (!disposed) setReady(true);
      } catch (e) {
        if (!disposed)
          fail(
            e.name === "NotAllowedError"
              ? "Camera access blocked. Allow camera access in your browser and device settings, then try again."
              : e.name === "NotFoundError"
                ? "No camera detected. Connect one or upload a photo."
                : "Camera unavailable. Close other camera apps and try again, or upload a photo.",
          );
      }
    }
    window.addEventListener("pagehide", leave);
    document.addEventListener("visibilitychange", visibility);
    start();
    return () => {
      disposed = true;
      stop();
      window.removeEventListener("pagehide", leave);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, []);
  function snap() {
    const v = video.current,
      c = document.createElement("canvas");
    if (!v.videoWidth) return fail("No video frame available. Try again.");
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    c.getContext("2d").drawImage(v, 0, 0);
    c.toBlob(
      (blob) => {
        if (video.current)
          blob ? capture(blob) : fail("Capture failed. Please retry.");
      },
      "image/jpeg",
      0.92,
    );
  }
  return (
    <>
      {!ready && <p role="status">{tr("Waiting for camera access…")}</p>}
      <video
        muted
        playsInline
        autoPlay
        ref={video}
        aria-label={tr("Live camera")}
      />
      <div className="controls">
        <button className="primary" disabled={!ready} onClick={snap}>
          <Camera />
          {tr("Take photo")}
        </button>
        <button onClick={flip}>
          <RefreshCw />
          {tr("Switch camera")}
        </button>
        <button onClick={close}>{tr("Cancel")}</button>
      </div>
    </>
  );
}

export default function CameraPicker({
  preview,
  photo,
  record,
  onUpload,
  uploading,
}) {
  const { t: tr } = useLang();
  const [live, setLive] = useState(false),
    [side, setSide] = useState("environment"),
    [shot, setShot] = useState(""),
    [error, setError] = useState("");
  const input = useRef(null);
  useEffect(
    () => () => {
      if (shot) URL.revokeObjectURL(shot.url);
    },
    [shot],
  );
  function start() {
    setError("");
    setShot("");
    setLive(true);
  }
  function fail(message) {
    setLive(false);
    setError(message);
  }
  function pick(e) {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    if (
      !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
      file.size > 10000000
    )
      return fail("Choose a JPG, PNG or WebP up to 10 MB.");
    setError("");
    preview({ url: URL.createObjectURL(file), file });
  }
  return (
    <section>
      <h2>{tr("Crop photo")}</h2>
      <p>
        {tr(
          "Frame the affected area in good light. Upload your photo to save it to your farm history.",
        )}
      </p>
      {live ? (
        <Live
          key={side}
          side={side}
          fail={fail}
          flip={() => setSide(side === "environment" ? "user" : "environment")}
          close={() => setLive(false)}
          capture={(blob) => {
            setShot({ blob, url: URL.createObjectURL(blob) });
            setLive(false);
          }}
        />
      ) : shot ? (
        <>
          <img src={shot.url} alt={tr("Captured photo")} />
          <div className="controls">
            <button
              className="primary"
              onClick={() => {
                preview({
                  url: URL.createObjectURL(shot.blob),
                  file: shot.blob,
                });
                setShot("");
              }}
            >
              {tr("Use photo")}
            </button>
            <button onClick={start}>{tr("Retake")}</button>
            <button onClick={() => setShot("")}>{tr("Discard")}</button>
          </div>
        </>
      ) : (
        <>
          <div className="controls">
            <button className="primary" onClick={start}>
              <Camera />
              {tr("Open camera")}
            </button>
            <button onClick={() => input.current.click()}>
              <Upload />
              {tr("Upload photo")}
            </button>
          </div>
          <input
            hidden
            ref={input}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={pick}
          />
          {error && <p role="alert">{tr(error)}</p>}
          {photo?.url && (
            <>
              <img
                src={photo.url}
                alt={tr("Crop preview")}
                onError={() => {
                  preview(null);
                  fail("Image unreadable. Try another photo.");
                }}
              />
              <div className="controls">
                {onUpload && (
                  <button
                    className="primary"
                    disabled={uploading}
                    onClick={() => onUpload(photo.file)}
                  >
                    <Upload size={18} />
                    {tr(uploading ? "Uploading…" : "Send to backend")}
                  </button>
                )}
                <button disabled={uploading} onClick={record}>
                  {tr("Record observation")}
                </button>
                <button disabled={uploading} onClick={() => preview(null)}>
                  {tr("Remove photo")}
                </button>
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}
