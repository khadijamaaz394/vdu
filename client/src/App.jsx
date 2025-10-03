import React, { useState, useEffect, useRef } from "react";
import "./App.css";
const API = import.meta.env.VITE_API_URL;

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

  useEffect(() => { fetchFiles(); }, []);

  const handleChoose = () => inputRef.current?.click();

  const handleChange = async (e) => {
    const picked = e.target.files;
    if (!picked?.length) return;

    const form = new FormData();
    for (const f of picked) form.append("files", f);

    setUploading(true);
    setProgress(0);

    // use fetch with progress (via xhr fallback)
    await new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", `${API}/api/upload`);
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

    // clear input so same file can be reselected
    e.target.value = "";
  };

  const handleDelete = async (filename) => {
    await fetch(`${API}/api/files/${encodeURIComponent(filename)}`, { method: "DELETE" });
    fetchFiles();
  };

const isImage = (f) =>
  f?.mimetype?.startsWith("image/") ||
  /\.(png|jpe?g|gif|webp|heic)$/i.test(f?.filename || f?.originalname || "");

const isVideo = (f) =>
  f?.mimetype?.startsWith("video/") ||
  /\.(mp4|mov|webm|mkv)$/i.test(f?.filename || f?.originalname || "");

 

return (
  <div className="container">
    <h1 className="title">Img / Vd Uploader</h1>
    <p className="subtitle">upload your files below ;)</p>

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
        {files.map((f) => (
          <div key={f.filename} className="card">
            <div className="media">
              {isImage(f) ? (
                <img src={`${API}${f.url}`} alt={f.filename} />
              ) : isVideo(f) ? (
                <video
                  controls
                  preload="metadata"
                  src={`${API}${f.url}#t=0.001`}
                />
              ) : (
                <span>Unsupported type</span>
              )}
            </div>
            <div className="filename">{f.originalname || f.filename}</div>
            <div className="cardActions">
              <a className="link" href={`${API}${f.url}`} target="_blank" rel="noreferrer">
                Open
              </a>
              <button
                type="button"
                className="deleteBtn"
                onClick={() => handleDelete(f.filename)}
              >
                Delete
              </button>
            </div>
          </div>
        ))}
      </div>
    )}
  </div>
);

}
