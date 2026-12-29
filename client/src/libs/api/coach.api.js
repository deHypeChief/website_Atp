import axios from "axios";

// The coach portal signs in separately from players: its token lives under "coach-payload".
export const COACH_KEY = "coach-payload";

export const coachSession = () => {
  try { return JSON.parse(localStorage.getItem(COACH_KEY)) || null; } catch { return null; }
};
export const saveCoachSession = (data) => {
  try { localStorage.setItem(COACH_KEY, JSON.stringify({ token: data.token, coach: data.coach })); } catch { /* private mode */ }
};
export const clearCoachSession = () => { try { localStorage.removeItem(COACH_KEY); } catch { /* ignore */ } };

const coachApi = axios.create({ baseURL: import.meta.env.VITE_SERVER_API, headers: { "Content-Type": "application/json" } });
coachApi.interceptors.request.use((config) => {
  const token = coachSession()?.token;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});
// An ended session sends the coach back to sign in.
coachApi.interceptors.response.use((r) => r, (error) => {
  if (error?.response?.status === 401 && coachSession()) {
    clearCoachSession();
    if (!window.location.pathname.startsWith("/coach/login")) window.location.assign("/coach/login?ended=1");
  }
  return Promise.reject(error);
});

/** The server's message for a failed request, or a plain fallback. */
export const problem = (error, fallback = "That didn't work. Check your connection and try again.") =>
  error?.response?.data?.message || fallback;

const get = async (url, params) => (await coachApi.get(url, { params })).data;
const send = (method) => async (url, body) => (await coachApi[method](url, body)).data;
const post = send("post"), put = send("put"), patch = send("patch"), del = send("delete");

// Sign in
export const coachLogin = (email, password) => post("/coach/portal/login", { email, password });
export const coachForgot = (email) => post("/coach/portal/forgot", { email });
export const coachSetPassword = (email, code, password) => post("/coach/portal/set-password", { email, code, password });

// Portal
export const getCoachOverview = () => get("/coach/portal/overview");
export const getCoachMe = () => get("/coach/portal/me");
export const saveCoachMe = (body) => put("/coach/portal/me", body);
export const changeCoachPassword = (current, next) => post("/coach/portal/me/password", { current, next });
export const getCoachPlayers = () => get("/coach/portal/players");
export const getCoachPlayer = (id) => get(`/coach/portal/players/${id}`);
export const addAssessment = (playerId, body) => post(`/coach/portal/players/${playerId}/assessments`, body);
export const editAssessment = (id, body) => patch(`/coach/portal/assessments/${id}`, body);
export const deleteAssessment = (id) => del(`/coach/portal/assessments/${id}`);
export const getCoachClasses = (from, to) => get("/coach/portal/classes", { from, to });
export const addClass = (body) => post("/coach/portal/classes", body);
export const editClass = (id, body) => patch(`/coach/portal/classes/${id}`, body);
export const takeRegister = (id, attended) => post(`/coach/portal/classes/${id}/attendance`, { attended });
export const getCoachMessages = () => get("/coach/portal/messages");
export const sendCoachMessage = (body) => post("/coach/portal/messages", body);
export const getCoachReviews = () => get("/coach/portal/reviews");
export const getCoachFreeSessions = () => get("/coach/portal/free-sessions");
export const updateCoachFreeSession = (id, body) => patch(`/coach/portal/free-sessions/${id}`, body);

// Independent coaches: the yearly fee, paid from the portal.
export const getCoachRegistration = () => get("/coach/portal/registration");
export const payCoachRegistration = () => post("/coach/portal/registration/pay", {});

// Applying to coach with ATP (no sign-in).
const publicApi = axios.create({ baseURL: import.meta.env.VITE_SERVER_API });
export const getCoachApplyInfo = async () => (await publicApi.get("/coach-apply/info")).data;
export const sendCoachApplication = async (body) => (await publicApi.post("/coach-apply/", body)).data;
export const uploadCoachApplyPhoto = async (file) => { const form = new FormData(); form.append("image", file); return (await publicApi.post("/coach-apply/photo", form)).data; };
export const getCoachPaymentStatus = async (reference) => (await publicApi.get(`/coach-apply/status/${encodeURIComponent(reference)}`)).data;

// Weekly tutorials: describe, upload straight to storage, then send for review.
export const getCoachTutorials = () => get("/coach/portal/tutorials");
export const startCoachTutorial = (body) => post("/coach/portal/tutorials", body);
export const submitCoachTutorial = (id, durationSec) => post(`/coach/portal/tutorials/${id}/submit`, { durationSec });
export const updateCoachTutorial = (id, body) => patch(`/coach/portal/tutorials/${id}`, body);
export const deleteCoachTutorial = (id) => del(`/coach/portal/tutorials/${id}`);
export const uploadCoachTutorialPoster = async (id, blob) => {
  const form = new FormData();
  form.append("image", blob, "cover.jpg");
  return (await coachApi.post(`/coach/portal/tutorials/${id}/poster`, form, { headers: { "Content-Type": "multipart/form-data" } })).data;
};
/** PUTs the video to the signed storage address, reporting progress from 0 to 1. */
export const putVideo = (url, file, headers, onProgress) => new Promise((resolve, reject) => {
  const xhr = new XMLHttpRequest();
  xhr.open("PUT", url);
  Object.entries(headers || {}).forEach(([k, v]) => xhr.setRequestHeader(k, v));
  xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress?.(e.loaded / e.total); };
  xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`Upload failed (${xhr.status})`)));
  xhr.onerror = () => reject(new Error("The video couldn't upload. Check your connection and try again."));
  xhr.onabort = () => reject(new Error("Upload cancelled"));
  xhr.send(file);
});
