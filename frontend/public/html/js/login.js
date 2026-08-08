import { IMG, LOGO, api, toast, getUser, getToken, setAuth } from "./api.js";

document.getElementById("visualImg").src = IMG.pines;
document.getElementById("formLogo").src = LOGO;

const emailStep = document.getElementById("emailStep");
const otpStep = document.getElementById("otpStep");
const sendBtn = document.getElementById("sendBtn");
const verifyBtn = document.getElementById("verifyBtn");
const resendBtn = document.getElementById("resendBtn");
const codeInput = document.getElementById("code");

let cooldown = 0;

const u = getUser();
if (u && getToken()) location.href = u.role === "admin" ? "admin.html" : "dashboard.html";

codeInput.addEventListener("input", () => {
  codeInput.value = codeInput.value.replace(/\D/g, "");
});

function tickCooldown() {
  if (cooldown <= 0) {
    resendBtn.disabled = false;
    resendBtn.textContent = "Resend code →";
    return;
  }
  resendBtn.disabled = true;
  resendBtn.textContent = `Resend in ${cooldown}s`;
  cooldown -= 1;
  setTimeout(tickCooldown, 1000);
}

async function sendOtp() {
  const email = document.getElementById("email").value.trim();
  const name = document.getElementById("name").value.trim();
  if (!email.includes("@")) return toast("Enter a valid email address", "err");
  sendBtn.disabled = true;
  sendBtn.textContent = "Sending…";
  try {
    const data = await api.post("/auth/request-otp", { email, name });
    document.getElementById("sentTo").textContent = email;
    const devBox = document.getElementById("devBox");
    if (data.dev_code) {
      devBox.hidden = false;
      document.getElementById("devCode").textContent = data.dev_code;
    } else {
      devBox.hidden = true;
    }
    emailStep.hidden = true;
    otpStep.hidden = false;
    cooldown = 45;
    tickCooldown();
    toast(data.delivered ? "Code sent to " + email : "Code generated — shown below");
  } catch (e) {
    toast(e.message, "err");
  } finally {
    sendBtn.disabled = false;
    sendBtn.textContent = "Send verification code";
  }
}

emailStep.addEventListener("submit", (e) => {
  e.preventDefault();
  sendOtp();
});
resendBtn.addEventListener("click", sendOtp);

document.getElementById("backBtn").addEventListener("click", () => {
  otpStep.hidden = true;
  emailStep.hidden = false;
  codeInput.value = "";
  document.getElementById("devBox").hidden = true;
});

otpStep.addEventListener("submit", async (e) => {
  e.preventDefault();
  const code = codeInput.value.trim();
  const email = document.getElementById("email").value.trim();
  if (code.length !== 6) return toast("Enter the 6-digit code", "err");
  verifyBtn.disabled = true;
  verifyBtn.textContent = "Verifying…";
  try {
    const data = await api.post("/auth/verify-otp", { email, code });
    setAuth(data.token, data.user);
    toast("Welcome, " + data.user.name);
    location.href = data.user.role === "admin" ? "admin.html" : "dashboard.html";
  } catch (err) {
    toast(err.message, "err");
    verifyBtn.disabled = false;
    verifyBtn.textContent = "Verify & continue";
  }
});
