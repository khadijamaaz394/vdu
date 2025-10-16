import React, { useEffect, useRef, useState } from "react";
import "./App.css";

const API = import.meta.env.VITE_API_URL;

// Detect image/video by mimetype or filename (robust even if mimetype is missing)
const isImage = (f) =>
  f?.mimetype?.startsWith("image/") ||
  /\.(png|jpe?g|gif|webp|heic)$/i.test(f?.filename || f?.originalname || "");

const isVideo = (f) =>
  f?.mimetype?.startsWith("video/") ||
  /\.(mp4|mov|webm|mkv)$/i.test(f?.filename || f?.originalname || "");

// Support absolute S3 / CDN URLs and local /uploads paths
const mediaUrl = (u) => (u?.startsWith("http") ? u : `${API}${u}`);

export default function App() {
  const [files, setFiles] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const inputRef = useRef(null);

  const fetchFiles = async () => {
    const res = await fetch(`${API}/api/files`);
    const data = await res.json();
    if (data.ok) setFiles(data.files);
  };

  useEffect(() => {
    fetchFiles();
  }, []);

  // Realtime refresh via SSE (Mongo change streams)
  useEffect(() => {
    const es = new EventSource(`${API}/api/files/changes`);
    es.onmessage = () => fetchFiles();
    es.onerror = () => es.close();
    return () => es.close();
  }, []);

  const handleChoose = () => inputRef.current?.click();

  const handleChange = async (e) => {
    const picked = e.target.files;
    if (!picked?.length) return;

    const form = new FormData();
    for (const f of picked) form.append("files", f);

    setUploading(true);
    setProgress(0);

    // Use XHR for upload progress
    await new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", `${API}/api/files/upload`);
      xhr.upload.onprogress = (evt) => {
        if (evt.lengthComputable) {
          setProgress(Math.round((evt.loaded / evt.total) * 100));
        }
      };
      xhr.onload = () => {
        setUploading(false);
        setProgress(0);
        fetchFiles();
        resolve();
      };
      xhr.onerror = () => {
        setUploading(false);
        reject(new Error("Upload failed"));
      };
      xhr.send(form);
    });

    // allow re-selecting the same file
    e.target.value = "";
  };

  
const handleDelete = async (idOrFilename) => {
  try {
    const res = await fetch(
      `${API}/api/files/${encodeURIComponent(idOrFilename)}`,
      { method: "DELETE" }
    );

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      console.error("Delete failed:", res.status, err);
      return;
    }
    fetchFiles();
  } catch (e) {
    console.error("Delete threw:", e);
  }
};


  return (
    <div className="container">
      <h1 className="title">Simple Image/Video Uploader</h1>
      <p className="subtitle">Files are stored on disk or S3 (metadata in MongoDB).</p>

      <div
        className="dropzone"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const dt = e.dataTransfer;
          if (!dt.files?.length) return;
          const fakeEvent = { target: { files: dt.files, value: "" } };
          handleChange(fakeEvent);
        }}
      >
        <button type="button" className="uploadButton" onClick={handleChoose}>
          Choose files
        </button>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept="image/*,video/*"
          className="hiddenInput"
          onChange={handleChange}
        />
        <p className="dropHint">or drag &amp; drop here</p>

        {uploading && (
          <div
            className="progressWrap"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress}
          >
            <div className="progressTrack">
              <div className="progressBar" style={{ width: `${progress}%` }} />
            </div>
            <div className="progressText">{progress}%</div>
          </div>
        )}
      </div>

      <h2 className="galleryTitle">Gallery</h2>
      {!files.length ? (
        <div className="empty">No files yet.</div>
      ) : (
        <div className="grid">
          {files.map((f) => {
            const href = mediaUrl(isVideo(f) ? (f.downloadUrl || f.url) : f.url);

            return (
              <div key={f._id || f.filename} className="card">
                <div className="media">
                  {isImage(f) ? (
                    <img src={mediaUrl(f.url)} alt={f.filename} />
                  ) : isVideo(f) ? (
                    <video
                      controls
                      preload="metadata"
                      src={`${mediaUrl(f.url)}#t=0.001`}
                    />
                  ) : (
                    <span>Unsupported type</span>
                  )}
                </div>

                <div className="filename">{f.originalname || f.filename}</div>

                <div className="cardActions">
                  <a
                    className="link"
                    href={href}
                    target={isImage(f) ? "_blank" : undefined}
                    rel={isImage(f) ? "noreferrer" : undefined}
                    download={!href.startsWith("http") && isVideo(f) ? f.filename : undefined}
                  >
                    {isVideo(f) ? "download video" : isImage(f) ? "preview photo" : "open"}
                  </a>

                   <button className="btn-6"
                          type="button"
                          onClick={() => handleDelete(f._id || f.filename)}
                          >
                          <span class="button-text"></span>
                          <span class="animation">
                            <span class="paper-wrapper">
                              <span class="paper"></span>
                            </span>
                            <span class="shredded-wrapper">
                              <span class="shredded"></span>
                            </span>
                            <span class="lid"></span>
                            <span class="can">
                              <span class="filler"></span>
                            </span>
                          </span>
                        </button> 
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
