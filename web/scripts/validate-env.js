const required = [
  "VITE_API_URL",
  "VITE_SOCKET_URL",
  "VITE_FIREBASE_API_KEY",
  "VITE_FIREBASE_AUTH_DOMAIN",
  "VITE_FIREBASE_PROJECT_ID",
  "VITE_FIREBASE_STORAGE_BUCKET",
  "VITE_FIREBASE_MESSAGING_SENDER_ID",
  "VITE_FIREBASE_APP_ID",
];

const missing = required.filter((key) => !process.env[key]);

if (missing.length > 0) {
  console.error(`Missing required web build env vars: ${missing.join(", ")}`);
  process.exit(1);
}

for (const key of ["VITE_API_URL", "VITE_SOCKET_URL"]) {
  if (process.env[key].includes("localhost")) {
    console.error(`${key} must not point to localhost in deployment builds.`);
    process.exit(1);
  }
}
