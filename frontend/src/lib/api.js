import axios from "axios";

export const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

export const api = axios.create({ baseURL: API });

api.interceptors.request.use((cfg) => {
  const t = localStorage.getItem("gt_token");
  if (t) cfg.headers.Authorization = `Bearer ${t}`;
  return cfg;
});

export const LOGO =
  "https://customer-assets-4nw71qhi.emergentagent.net/job_sustainable-dash/artifacts/o1rxwz05_WhatsApp%20Image%202026-08-04%20at%2012.12.53%20PM.jpeg";

export const IMG = {
  hero: "https://images.unsplash.com/photo-1483982258113-b72862e6cff6?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NjA1NDh8MHwxfHNlYXJjaHwxfHxkYXJrJTIwZm9yZXN0JTIwbWlzdHklMjBkZWVwJTIwZ3JlZW58ZW58MHx8fHwxNzg2MTE4NTc4fDA&ixlib=rb-4.1.0&q=85",
  pines:
    "https://images.unsplash.com/photo-1506452305024-9d3f02d1c9b5?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NjA1NDh8MHwxfHNlYXJjaHwzfHxkYXJrJTIwZm9yZXN0JTIwbWlzdHklMjBkZWVwJTIwZ3JlZW58ZW58MHx8fHwxNzg2MTE4NTc4fDA&ixlib=rb-4.1.0&q=85",
  turbines:
    "https://images.unsplash.com/photo-1466611653911-95081537e5b7?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NjAzMjd8MHwxfHNlYXJjaHwxfHxyZW5ld2FibGUlMjBlbmVyZ3klMjBzb2xhciUyMHdpbmQlMjBkYXJrfGVufDB8fHx8MTc4NjExODU3OHww&ixlib=rb-4.1.0&q=85",
  turbines2:
    "https://images.unsplash.com/photo-1467533003447-e295ff1b0435?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NjAzMjd8MHwxfHNlYXJjaHwzfHxyZW5ld2FibGUlMjBlbmVyZ3klMjBzb2xhciUyMHdpbmQlMjBkYXJrfGVufDB8fHx8MTc4NjExODU3OHww&ixlib=rb-4.1.0&q=85",
};
