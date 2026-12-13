// auth.js – Unified Supabase Client with Persistent Session + Google + Forgot Password

const STORAGE_KEY = "madisenke_auth_token";

const _supabase = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    storageKey: STORAGE_KEY,
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    storage: window.localStorage,
  },
});


// ── Helper: Force UI update after session check ─────────────
async function refreshAuthUI() {
  const {
    data: { session },
  } = await _supabase.auth.getSession();
  const user = session?.user || null;
  const profile = user ? await getUserProfile(user.id) : null;
  updateAuthUI(user, profile);
}

// ── Auth functions ──────────────────────────────────────────
async function authSignIn(email, password) {
  const { data, error } = await _supabase.auth.signInWithPassword({
    email,
    password,
  });
  if (error) throw error;
  await refreshAuthUI();
  return data;
}

async function authSignInWithGoogle() {
  const { data, error } = await _supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: window.location.origin + window.location.pathname },
  });
  if (error) throw error;
  return data;
}

async function authSignOut() {
  await _supabase.auth.signOut();
  localStorage.removeItem(STORAGE_KEY);
  await refreshAuthUI();
  window.location.reload();
}

async function getCurrentUser() {
  const {
    data: { session },
  } = await _supabase.auth.getSession();
  return session?.user || null;
}

async function getUserProfile(userId) {
  const { data, error } = await _supabase
    .from("profiles")
    .select("*")
    .eq("id", userId)
    .single();
  if (error) return null;
  return data;
}

async function isAdmin() {
  const user = await getCurrentUser();
  if (!user) return false;
  const profile = await getUserProfile(user.id);
  return profile?.is_admin === true;
}

// ── UI update – builds the dropdown dynamically ─────────────
function updateAuthUI(user, profile) {
  const greeting = document.querySelector(".user-greeting");
  if (!greeting) return;

  if (user) {
    const fullName =
      profile?.full_name ||
      user.user_metadata?.full_name ||
      user.email?.split("@")[0] ||
      "User";
    const firstName = fullName.split(" ")[0];
    const isAdminUser = profile?.is_admin === true;

    greeting.innerHTML = `
      <i class="fas fa-user-circle"></i>
      <span class="user-name">${firstName}</span>
      <i class="fas fa-chevron-down" style="font-size:0.7rem; margin-left:4px;"></i>
      <div class="user-dropdown" id="user-dropdown">
        <div class="user-dropdown-header">
          <div class="dd-name">${fullName}</div>
          <div class="dd-email">${user.email}</div>
        </div>
        ${isAdminUser ? `<button class="user-dropdown-item" id="auth-admin-btn"><i class="fas fa-tachometer-alt"></i> Admin Dashboard</button>` : ""}
        <button class="user-dropdown-item dd-danger" id="auth-signout-btn"><i class="fas fa-sign-out-alt"></i> Sign Out</button>
      </div>
    `;
    const adminNav = document.getElementById("admin-nav-link");
    if (adminNav) adminNav.style.display = isAdminUser ? "" : "none";
  } else {
    // Improved mobile‑friendly sign‑in button (larger tap area)
    greeting.innerHTML = `<i class="fas fa-user-circle"></i><span id="auth-signin-trigger" style="cursor:pointer;font-weight:600; display:inline-block; padding:8px 12px;">Sign In</span>`;
    const adminNav = document.getElementById("admin-nav-link");
    if (adminNav) adminNav.style.display = "none";

    // Direct click listener for better mobile reliability
    const signInTrigger = document.getElementById("auth-signin-trigger");
    if (signInTrigger) {
      signInTrigger.addEventListener("click", (e) => {
        e.preventDefault();
        console.log("Sign-in trigger clicked (direct listener)");
        openAuthModal();
      });
    }
  }
}

// ── Global click handler for dropdown and auth actions ──────
document.addEventListener("click", async (e) => {
  // Handle sign‑in via delegation (fallback)
  if (e.target.closest("#auth-signin-trigger")) {
    console.log("Sign-in trigger clicked (delegation)");
    e.preventDefault();
    openAuthModal();
    return;
  }
  const greeting = e.target.closest(".user-greeting");
  const dropdown = document.getElementById("user-dropdown");
  if (greeting && !e.target.closest(".user-dropdown")) {
    if (dropdown) dropdown.classList.toggle("open");
    return;
  }
  if (dropdown && !e.target.closest(".user-dropdown") && !greeting) {
    dropdown.classList.remove("open");
  }
  if (e.target.closest("#auth-signout-btn")) {
    e.preventDefault();
    const btn = e.target.closest("#auth-signout-btn");
    btn.textContent = "Signing out…";
    btn.disabled = true;
    await authSignOut();
    return;
  }
  if (e.target.closest("#auth-admin-btn")) {
    e.preventDefault();
    window.location.href = "admin.html";
    return;
  }
});

// =================== MODAL FUNCTIONS ===================
function openAuthModal() {
  document.getElementById("auth-modal-backdrop")?.remove();

  const backdrop = document.createElement("div");
  backdrop.id = "auth-modal-backdrop";
  backdrop.style.cssText = `
    position:fixed; inset:0; background:rgba(0,0,0,0.55);
    backdrop-filter:blur(5px); display:flex; align-items:center;
    justify-content:center; z-index:100000; animation:authFadeIn 0.2s ease;
  `;
  backdrop.innerHTML = `
    <div id="auth-modal-box" style="
      background:#fff; border-radius:18px; padding:36px 32px;
      max-width:440px; width:calc(100% - 32px);
      box-shadow:0 24px 64px rgba(0,0,0,0.28); animation:authSlideUp 0.3s ease;
    ">
      <h2 id="auth-title" style="text-align:center;margin-bottom:22px;color:#1a237e;font-size:1.5rem;">Sign In</h2>
      <div id="auth-error" style="display:none;color:#c62828;background:#ffebee;padding:10px 14px;border-radius:8px;margin-bottom:14px;font-size:0.9rem;"></div>
      <div id="auth-success" style="display:none;color:#2e7d32;background:#e8f5e9;padding:10px 14px;border-radius:8px;margin-bottom:14px;font-size:0.9rem;"></div>

      <!-- Google Button -->
      <button id="auth-google-btn" style="
        width:100%;display:flex;align-items:center;justify-content:center;gap:12px;
        padding:12px 16px;border:2px solid #e0e0e0;border-radius:10px;background:#fff;
        cursor:pointer;font-size:1rem;font-weight:600;color:#333;margin-bottom:20px;
      ">
        <svg width="20" height="20" viewBox="0 0 48 48">
          <path fill="#FFC107" d="M43.611,20.083H42V20H24v8h11.303c-1.649,4.657-6.08,8-11.303,8c-6.627,0-12-5.373-12-12s5.373-12,12-12c3.059,0,5.842,1.154,7.961,3.039l5.657-5.657C34.046,6.053,29.268,4,24,4C12.955,4,4,12.955,4,24s8.955,20,20,20s20-8.955,20-20C44,22.659,43.862,21.35,43.611,20.083z"/>
          <path fill="#FF3D00" d="M6.306,14.691l6.571,4.819C14.655,15.108,18.961,12,24,12c3.059,0,5.842,1.154,7.961,3.039l5.657-5.657C34.046,6.053,29.268,4,24,4C16.318,4,9.656,8.337,6.306,14.691z"/>
          <path fill="#4CAF50" d="M24,44c5.166,0,9.86-1.977,13.409-5.192l-6.19-5.238C29.211,35.091,26.715,36,24,36c-5.202,0-9.619-3.317-11.283-7.946l-6.522,5.025C9.505,39.556,16.227,44,24,44z"/>
          <path fill="#1976D2" d="M43.611,20.083H42V20H24v8h11.303c-0.792,2.237-2.231,4.166-4.087,5.571l6.19,5.238C36.971,39.205,44,34,44,24C44,22.659,43.862,21.35,43.611,20.083z"/>
        </svg>
        Continue with Google
      </button>

      <div style="display:flex;align-items:center;gap:12px;margin-bottom:20px;">
        <div style="flex:1;height:1px;background:#e0e0e0;"></div>
        <span style="color:#999;font-size:0.85rem;">or use email</span>
        <div style="flex:1;height:1px;background:#e0e0e0;"></div>
      </div>

      <div id="signup-name-wrap" style="display:none;margin-bottom:14px;">
        <label style="display:block;font-weight:600;color:#555;font-size:0.9rem;margin-bottom:6px;">Full Name</label>
        <input id="auth-name" type="text" placeholder="Your full name" style="width:100%;padding:10px 14px;border:2px solid #e0e0e0;border-radius:8px;font-size:1rem;box-sizing:border-box;outline:none;">
      </div>
      <div style="margin-bottom:14px;">
        <label style="display:block;font-weight:600;color:#555;font-size:0.9rem;margin-bottom:6px;">Email</label>
        <input id="auth-email" type="email" placeholder="you@example.com" style="width:100%;padding:10px 14px;border:2px solid #e0e0e0;border-radius:8px;font-size:1rem;box-sizing:border-box;outline:none;">
      </div>
      <div style="margin-bottom:22px;">
        <label style="display:block;font-weight:600;color:#555;font-size:0.9rem;margin-bottom:6px;">Password</label>
        <input id="auth-password" type="password" placeholder="••••••••" style="width:100%;padding:10px 14px;border:2px solid #e0e0e0;border-radius:8px;font-size:1rem;box-sizing:border-box;outline:none;">
        <div style="text-align:right; margin-top:6px;">
          <a href="#" id="forgot-password-link" style="color:#1565c0; font-size:0.8rem; text-decoration:none;">Forgot password?</a>
        </div>
      </div>

      <button id="auth-submit-btn" style="
        width:100%;padding:13px;border:none;border-radius:10px;
        background:linear-gradient(135deg,#1565c0,#0d47a1);color:#fff;
        font-size:1rem;font-weight:700;cursor:pointer;margin-bottom:10px;
        box-shadow:0 2px 10px rgba(21,101,192,0.35);transition:all 0.2s;
      ">Sign In</button>
      <button id="auth-toggle-btn" style="background:none;border:none;color:#1565c0;cursor:pointer;font-size:0.9rem;padding:6px;width:100%;">
        Don't have an account? <strong>Sign Up</strong>
      </button>
      <button id="auth-close-btn" style="
        width:100%;padding:10px;border:2px solid #e0e0e0;border-radius:10px;
        background:transparent;color:#888;font-size:0.9rem;cursor:pointer;margin-top:8px;transition:all 0.2s;
      ">Cancel</button>
    </div>
  `;
  document.body.appendChild(backdrop);

  // Stop propagation so clicks inside the modal don't close it
  const modalBox = backdrop.querySelector("#auth-modal-box");
  if (modalBox) modalBox.addEventListener("click", (e) => e.stopPropagation());

  // Animation styles
  if (!document.getElementById("auth-modal-anim")) {
    const s = document.createElement("style");
    s.id = "auth-modal-anim";
    s.textContent = `
      @keyframes authFadeIn { from{opacity:0}to{opacity:1} }
      @keyframes authSlideUp { from{opacity:0;transform:translateY(24px)}to{opacity:1;transform:translateY(0)} }
      #auth-submit-btn:hover { box-shadow:0 4px 18px rgba(21,101,192,0.5); transform:translateY(-1px); }
      #auth-close-btn:hover  { border-color:#bbb; background:#f5f5f5; }
      #auth-google-btn:hover { border-color:#1565c0; background:#f5f8ff; }
    `;
    document.head.appendChild(s);
  }

  let isSignUp = false;
  const title = document.getElementById("auth-title");
  const nameWrap = document.getElementById("signup-name-wrap");
  const errorDiv = document.getElementById("auth-error");
  const successDiv = document.getElementById("auth-success");
  const submitBtn = document.getElementById("auth-submit-btn");
  const toggleBtn = document.getElementById("auth-toggle-btn");
  const closeBtn = document.getElementById("auth-close-btn");
  const googleBtn = document.getElementById("auth-google-btn");
  const emailInput = document.getElementById("auth-email");
  const passInput = document.getElementById("auth-password");
  const nameInput = document.getElementById("auth-name");

  function setError(msg) {
    errorDiv.textContent = msg;
    errorDiv.style.display = msg ? "block" : "none";
    successDiv.style.display = "none";
  }

  // Google Sign‑In
  googleBtn.onclick = async () => {
    setError("");
    googleBtn.disabled = true;
    googleBtn.textContent = "Redirecting to Google…";
    try {
      await authSignInWithGoogle();
      // The page redirects, no need to close modal
    } catch (err) {
      setError(err.message || "Google sign-in failed.");
      googleBtn.disabled = false;
      googleBtn.textContent = "Continue with Google";
    }
  };

  // Forgot Password
  const forgotLink = document.getElementById("forgot-password-link");
  forgotLink.onclick = async (e) => {
    e.preventDefault();
    const email = emailInput.value.trim();
    if (!email) {
      setError("Please enter your email address first.");
      return;
    }
    forgotLink.disabled = true;
    forgotLink.textContent = "Sending...";
    const { error } = await _supabase.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin + "/reset-password.html",
    });
    if (error) {
      setError(error.message);
    } else {
      successDiv.textContent = "Password reset email sent! Check your inbox.";
      successDiv.style.display = "block";
    }
    forgotLink.disabled = false;
    forgotLink.textContent = "Forgot password?";
  };

  // Toggle sign-in / sign-up
  toggleBtn.onclick = () => {
    isSignUp = !isSignUp;
    title.textContent = isSignUp ? "Create Account" : "Sign In";
    submitBtn.textContent = isSignUp ? "Sign Up" : "Sign In";
    toggleBtn.innerHTML = isSignUp
      ? "Already have an account? <strong>Sign In</strong>"
      : "Don't have an account? <strong>Sign Up</strong>";
    nameWrap.style.display = isSignUp ? "block" : "none";
    setError("");
  };

  closeBtn.onclick = () => backdrop.remove();
  backdrop.onclick = (e) => {
    if (e.target === backdrop) backdrop.remove();
  };

  // Submit (Sign In / Sign Up)
  submitBtn.onclick = async () => {
    const email = emailInput.value.trim();
    const pass = passInput.value;
    const name = nameInput.value.trim();
    setError("");
    if (!email || !pass) {
      setError("Please enter email and password.");
      return;
    }
    submitBtn.disabled = true;
    submitBtn.textContent = isSignUp ? "Creating account…" : "Signing in…";
    try {
      if (isSignUp) {
        await authSignUp(email, pass, name);
        successDiv.textContent =
          "Account created! Check your email to confirm, then sign in.";
        successDiv.style.display = "block";
        submitBtn.textContent = "Sign Up";
        submitBtn.disabled = false;
      } else {
        await authSignIn(email, pass);
        backdrop.remove();
        await refreshAuthUI();
      }
    } catch (err) {
      setError(err.message || "Authentication failed.");
      submitBtn.textContent = isSignUp ? "Sign Up" : "Sign In";
      submitBtn.disabled = false;
    }
  };

  // Enter key support
  [emailInput, passInput, nameInput].forEach((el) => {
    el?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") submitBtn.click();
    });
  });
}

async function authSignUp(email, password, fullName) {
  const { data, error } = await _supabase.auth.signUp({
    email,
    password,
    options: { data: { full_name: fullName } },
  });
  if (error) throw error;
  return data;
}

// Initialize on page load
document.addEventListener("DOMContentLoaded", async () => {
  await refreshAuthUI();
});
window.addEventListener("pageshow", async () => {
  await refreshAuthUI();
});

// Expose globally
window._supabase = _supabase;
window.getCurrentUser = getCurrentUser;
window.isAdmin = isAdmin;
window.authSignOut = authSignOut;
window.openAuthModal = openAuthModal;
