// DataCenterPrototype.jsx
// Single-file React prototype for a client-side "data center" where users can register/login
// and upload/download/delete files. This is a frontend-only prototype using localStorage and
// browser Blob URLs to simulate storage. Meant for quick demos — NOT production-ready.

// How to run:
// 1. Create a new React app (e.g. `npx create-react-app my-app`).
// 2. Replace src/App.jsx with this file's contents and ensure Tailwind is available if you want styles,
//    otherwise the app contains inline styles and will still work.
// 3. `npm start` to run locally.

// Notes & next steps (not in code):
// - For a real backend: store files in object storage (S3, DigitalOcean Spaces), use a real database
//   for metadata (Postgres, MongoDB), and add proper authentication (OAuth, JWT).
// - For larger files use chunks or presigned upload URLs. Add encryption-at-rest and in-transit.
// - This prototype purposefully keeps everything client-side to be free and easy to demo.

import React, { useEffect, useState, useRef } from 'react';

const STORAGE_PREFIX = 'dc_proto_';
const USERS_KEY = STORAGE_PREFIX + 'users';
const SESS_KEY = STORAGE_PREFIX + 'session';
const FILES_KEY_PREFIX = STORAGE_PREFIX + 'files_'; // files_{username}

function uid() {
  return Math.random().toString(36).slice(2, 10);
}

function saveUsers(users) {
  localStorage.setItem(USERS_KEY, JSON.stringify(users));
}
function loadUsers() {
  try {
    return JSON.parse(localStorage.getItem(USERS_KEY) || '{}');
  } catch (e) {
    return {};
  }
}

function saveSession(username) {
  localStorage.setItem(SESS_KEY, username);
}
function loadSession() {
  return localStorage.getItem(SESS_KEY);
}

function userFilesKey(username) {
  return FILES_KEY_PREFIX + username;
}

function saveFiles(username, files) {
  localStorage.setItem(userFilesKey(username), JSON.stringify(files));
}

function loadFiles(username) {
  try {
    return JSON.parse(localStorage.getItem(userFilesKey(username)) || '[]');
  } catch (e) {
    return [];
  }
}

export default function DataCenterPrototype() {
  const [user, setUser] = useState(null);
  const [view, setView] = useState('dashboard');
  const [users, setUsers] = useState(loadUsers());
  const [files, setFiles] = useState([]);
  const [message, setMessage] = useState('');
  const fileInputRef = useRef();

  useEffect(() => {
    const s = loadSession();
    if (s) {
      setUser(s);
    }
  }, []);

  useEffect(() => {
    if (user) {
      setFiles(loadFiles(user));
    } else {
      setFiles([]);
    }
  }, [user]);

  useEffect(() => {
    // persist users state
    saveUsers(users);
  }, [users]);

  function register(username, password) {
    if (!username || !password) return setMessage('username and password required');
    const all = { ...users };
    if (all[username]) return setMessage('username already exists');
    all[username] = { password, createdAt: new Date().toISOString() };
    setUsers(all);
    setMessage('registered — please login');
  }

  function login(username, password) {
    const all = loadUsers();
    if (!all[username] || all[username].password !== password) return setMessage('invalid');
    saveSession(username);
    setUser(username);
    setMessage('');
  }

  function logout() {
    localStorage.removeItem(SESS_KEY);
    setUser(null);
    setView('dashboard');
    setMessage('logged out');
  }

  async function handleUpload(ev) {
    const filesList = ev.target.files || ev;
    if (!user) return setMessage('please login');
    if (!filesList || filesList.length === 0) return;

    const current = loadFiles(user);
    for (let i = 0; i < filesList.length; i++) {
      const f = filesList[i];
      const id = uid();
      const dataUrl = await fileToDataUrl(f);
      const meta = {
        id,
        name: f.name,
        size: f.size,
        type: f.type,
        uploadedAt: new Date().toISOString(),
        dataUrl,
      };
      current.push(meta);
    }
    saveFiles(user, current);
    setFiles(current);
    setMessage('upload complete');
    if (fileInputRef.current) fileInputRef.current.value = null;
  }

  function fileToDataUrl(file) {
    return new Promise((res, rej) => {
      const reader = new FileReader();
      reader.onload = () => res(reader.result);
      reader.onerror = (e) => rej(e);
      reader.readAsDataURL(file);
    });
  }

  function downloadFile(fileMeta) {
    // create a blob and open download
    const a = document.createElement('a');
    a.href = fileMeta.dataUrl;
    a.download = fileMeta.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  function deleteFile(id) {
    if (!user) return;
    const cur = loadFiles(user).filter((f) => f.id !== id);
    saveFiles(user, cur);
    setFiles(cur);
    setMessage('deleted');
  }

  function makeShareLink(id) {
    // Writes a short-share token into URL's hash. For real systems you'd use server-backed tokens.
    const token = btoa(JSON.stringify({ user, id }));
    const link = `${window.location.origin}${window.location.pathname}#share=${token}`;
    navigator.clipboard && navigator.clipboard.writeText(link);
    setMessage('share link copied to clipboard');
    return link;
  }

  useEffect(() => {
    // check for share token in URL hash
    const { hash } = window.location;
    if (hash && hash.startsWith('#share=')) {
      try {
        const token = hash.replace('#share=', '');
        const data = JSON.parse(atob(token));
        const remoteFiles = loadFiles(data.user);
        const found = remoteFiles.find((f) => f.id === data.id);
        if (found) {
          // open a quick preview modal by setting view to preview and storing temp state
          setViewedFile(found);
          setView('preview');
        } else {
          setMessage('shared file not found');
        }
      } catch (e) {
        setMessage('invalid share token');
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [registerForm, setRegisterForm] = useState({ u: '', p: '' });
  const [loginForm, setLoginForm] = useState({ u: '', p: '' });
  const [viewedFile, setViewedFile] = useState(null);

  return (
    <div style={{ fontFamily: 'Inter, system-ui, -apple-system, sans-serif', padding: 20 }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h1 style={{ margin: 0 }}>✨ Data Center Prototype</h1>
        <div>
          {user ? (
            <>
              <strong>{user}</strong>
              <button onClick={logout} style={{ marginLeft: 12 }}>Logout</button>
            </>
          ) : (
            <em>Not signed in</em>
          )}
        </div>
      </header>

      <p style={{ color: '#666' }}>Free frontend-only prototype — data stored in your browser's localStorage.</p>

      <section style={{ display: 'flex', gap: 20 }}>
        <div style={{ minWidth: 280 }}>
          <nav style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <button onClick={() => setView('dashboard')}>Dashboard</button>
            <button onClick={() => setView('upload')}>Upload</button>
            <button onClick={() => setView('files')}>My Files ({files.length})</button>
            <button onClick={() => setView('account')}>Account</button>
          </nav>

          <div style={{ marginTop: 16, padding: 12, border: '1px dashed #ccc', borderRadius: 8 }}>
            <strong>Quick actions</strong>
            <div style={{ marginTop: 8 }}>
              <input ref={fileInputRef} type="file" multiple onChange={handleUpload} />
            </div>
          </div>

          <div style={{ marginTop: 12 }}>{message && <div style={{ color: '#b33' }}>{message}</div>}</div>
        </div>

        <main style={{ flex: 1 }}>
          {view === 'dashboard' && (
            <>
              <h2>Welcome{user ? `, ${user}` : ''}!</h2>
              <p>This is a demonstration: upload files, download them, and generate a quick share link.</p>

              <section style={{ marginTop: 12 }}>
                <h3>Your storage</h3>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px,1fr))', gap: 12 }}>
                  {files.slice(0, 6).map((f) => (
                    <Card key={f.id} file={f} onDownload={() => downloadFile(f)} onShare={() => makeShareLink(f.id)} onDelete={() => deleteFile(f.id)} onPreview={() => { setViewedFile(f); setView('preview'); }} />
                  ))}
                  {files.length === 0 && <em>No files yet — try uploading one.</em>}
                </div>
              </section>
            </>
          )}

          {view === 'upload' && (
            <div>
              <h2>Upload files</h2>
              <input type="file" multiple onChange={handleUpload} />
              <p style={{ color: '#666' }}>Files are saved in your browser (localStorage). Small files only for demo purposes.</p>
            </div>
          )}

          {view === 'files' && (
            <div>
              <h2>All files</h2>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr>
                    <th style={{ textAlign: 'left', borderBottom: '1px solid #eee', padding: 8 }}>Name</th>
                    <th style={{ borderBottom: '1px solid #eee', padding: 8 }}>Size</th>
                    <th style={{ borderBottom: '1px solid #eee', padding: 8 }}>Uploaded</th>
                    <th style={{ borderBottom: '1px solid #eee', padding: 8 }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {files.map((f) => (
                    <tr key={f.id}>
                      <td style={{ padding: 8 }}>{f.name}</td>
                      <td style={{ padding: 8 }}>{formatBytes(f.size)}</td>
                      <td style={{ padding: 8 }}>{new Date(f.uploadedAt).toLocaleString()}</td>
                      <td style={{ padding: 8 }}>
                        <button onClick={() => downloadFile(f)}>Download</button>
                        <button onClick={() => { setViewedFile(f); setView('preview'); }} style={{ marginLeft: 8 }}>Preview</button>
                        <button onClick={() => makeShareLink(f.id)} style={{ marginLeft: 8 }}>Share</button>
                        <button onClick={() => deleteFile(f.id)} style={{ marginLeft: 8 }}>Delete</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {view === 'account' && (
            <div style={{ display: 'flex', gap: 24 }}>
              <div style={{ flex: 1 }}>
                <h3>Register</h3>
                <input placeholder="username" value={registerForm.u} onChange={(e) => setRegisterForm({ ...registerForm, u: e.target.value })} />
                <input placeholder="password" type="password" value={registerForm.p} onChange={(e) => setRegisterForm({ ...registerForm, p: e.target.value })} />
                <button onClick={() => register(registerForm.u.trim(), registerForm.p)}>Register</button>
              </div>

              <div style={{ flex: 1 }}>
                <h3>Login</h3>
                <input placeholder="username" value={loginForm.u} onChange={(e) => setLoginForm({ ...loginForm, u: e.target.value })} />
                <input placeholder="password" type="password" value={loginForm.p} onChange={(e) => setLoginForm({ ...loginForm, p: e.target.value })} />
                <button onClick={() => login(loginForm.u.trim(), loginForm.p)}>Login</button>
              </div>
            </div>
          )}

          {view === 'preview' && viewedFile && (
            <div>
              <h2>Preview — {viewedFile.name}</h2>
              <div style={{ border: '1px solid #eee', padding: 12, borderRadius: 8 }}>
                {isImage(viewedFile.type) ? (
                  <img src={viewedFile.dataUrl} alt={viewedFile.name} style={{ maxWidth: '100%' }} />
                ) : (
                  <div>
                    <p>Type: {viewedFile.type || 'unknown'}</p>
                    <p>Size: {formatBytes(viewedFile.size)}</p>
                    <a href={viewedFile.dataUrl} download={viewedFile.name}>Download</a>
                  </div>
                )}
              </div>
              <div style={{ marginTop: 12 }}>
                <button onClick={() => { setView('dashboard'); setViewedFile(null); }}>Close</button>
              </div>
            </div>
          )}
        </main>
      </section>

      <footer style={{ marginTop: 28, color: '#999' }}>
        Prototype — data kept only in your browser. For production use a backend and real storage.
      </footer>
    </div>
  );
}

function Card({ file, onDownload, onShare, onDelete, onPreview }) {
  return (
    <div style={{ padding: 12, border: '1px solid #eee', borderRadius: 8 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <strong style={{ fontSize: 14 }}>{file.name}</strong>
        <span style={{ fontSize: 12 }}>{formatBytes(file.size)}</span>
      </div>
      <div style={{ marginTop: 8, display: 'flex', gap: 8 }}>
        <button onClick={onPreview}>Preview</button>
        <button onClick={onDownload}>Download</button>
        <button onClick={onShare}>Share</button>
        <button onClick={onDelete}>Delete</button>
      </div>
    </div>
  );
}

function formatBytes(bytes, decimals = 2) {
  if (!+bytes) return '0 B';
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
}

function isImage(mime) {
  return mime && mime.startsWith('image/');
}
