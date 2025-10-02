import React, { useState, useEffect, useRef } from "react";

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

  const isImage = (m) => m.startsWith("image/");
  const isVideo = (m) => m.startsWith("video/");

  return (
    <div style={{ fontFamily: "Inter, system-ui, sans-serif", padding: 24, maxWidth: 900, margin: "0 auto" }}>
      <h1 style={{ fontSize: 28, marginBottom: 12 }}>Simple Image/Video Uploader</h1>
      <p style={{ color: "#555", marginBottom: 16 }}>Files are stored on the server’s disk, not in MongoDB.</p>

      <div style={{
        border: "2px dashed #ccc", borderRadius: 12, padding: 24, marginBottom: 16, textAlign: "center"
      }}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const dt = e.dataTransfer;
          if (!dt.files?.length) return;
          const fakeEvent = { target: { files: dt.files, value: "" } };
          handleChange(fakeEvent);
        }}
      >
        <button onClick={handleChoose} style={{ padding: "10px 16px", borderRadius: 8, border: "1px solid #ddd", cursor: "pointer" }}>
          Choose files
        </button>
        <input ref={inputRef} type="file" multiple accept="image/*,video/*" style={{ display: "none" }} onChange={handleChange} />
        <p style={{ marginTop: 8, color: "#777" }}>or drag & drop here</p>

        {uploading && (
          <div style={{ marginTop: 12 }}>
            <div style={{ height: 8, background: "#eee", borderRadius: 999 }}>
              <div style={{ width: `${progress}%`, height: 8, borderRadius: 999, background: "#999" }} />
            </div>
            <div style={{ fontSize: 12, marginTop: 6 }}>{progress}%</div>
          </div>
        )}
      </div>

      <h2 style={{ fontSize: 20, margin: "16px 0" }}>Gallery</h2>
      {!files.length ? (
        <div style={{ color: "#777" }}>No files yet.</div>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 16 }}>
          {files.map(f => (
            <div key={f.filename} style={{ border: "1px solid #eee", borderRadius: 12, padding: 12 }}>
              <div style={{ aspectRatio: "16 / 9", background: "#fafafa", borderRadius: 8, overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center" }}>
                {isImage(f.mimetype) ? (
                  <img src={`${API}${f.url}`} alt={f.filename} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                ) : isVideo(f.mimetype) ? (
                  <video controls preload="metadata" style={{ width: "100%", height: "100%" }}>
                    <source src={`${API}${f.url}`} type={f.mimetype} />
                  </video>
                ) : (
                  <span>Unsupported type</span>
                )}
              </div>
              <div style={{ marginTop: 8, fontSize: 12, color: "#444" }}>{f.originalname || f.filename}</div>
              <div style={{ display: "flex", justifyContent: "space-between", marginTop: 8 }}>
                <a href={`${API}${f.url}`} target="_blank" rel="noreferrer" style={{ fontSize: 12 }}>Open</a>
                <button onClick={() => handleDelete(f.filename)} style={{ fontSize: 12, border: "1px solid #eee", borderRadius: 6, padding: "4px 8px", cursor: "pointer" }}>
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
