import { AnimatePresence, motion } from "framer-motion";
import { ChevronRight, Eye, EyeOff, UserPlus } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../../api/config";
import GoogleSignInButton from "../../components/auth/GoogleSignInButton";
import { HUDLabel, LEDIndicator } from "../../components/background/HUD";
import { useAuth } from "../../context/AuthContext";
import { useTheme } from "../../context/ThemeContext";
import { notify } from "../../lib/notify";
import { useAppDispatch } from "../../store/hooks";
import { clearError, registerUser, setTeamSession } from "../../store/slices/authSlice";
import logger from "../../utils/logger";

const Register = () => {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const { isDarkMode } = useTheme();
  const {
    register: registerIndividual,
    verifyEmailOtp,
    resendVerificationOtp,
    loginWithGoogle,
    isLoading: authLoading,
  } = useAuth();

  // Auth mode: "individual" (unified user account) | "team" (collaborative workspace)
  const [authMode, setAuthMode] = useState("individual");

  // Individual registration state
  const [individualForm, setIndividualForm] = useState({
    firstName: "",
    emailId: "",
    password: "",
    confirmPassword: "",
  });
  const [verificationEmail, setVerificationEmail] = useState(null);
  const [unverifiedExistingEmail, setUnverifiedExistingEmail] = useState(null);
  const [otp, setOtp] = useState("");
  const [resendCooldown, setResendCooldown] = useState(0);
  const [infoMessage, setInfoMessage] = useState(null);

  // Team registration state
  const [formData, setFormData] = useState({
    teamName: "",
    adminName: "",
    adminEmail: "",
    password: "",
  });

  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const busy = submitting || authLoading || googleSubmitting;

  useEffect(() => {
    return () => {
      dispatch(clearError());
    };
  }, [dispatch]);

  useEffect(() => {
    if (resendCooldown <= 0) return undefined;
    const timer = setTimeout(() => setResendCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  const handleGoogleCredential = useCallback(
    async (credential) => {
      if (googleSubmitting) return;
      setGoogleSubmitting(true);
      setError(null);
      setInfoMessage(null);
      const result = await loginWithGoogle(credential);
      setGoogleSubmitting(false);
      if (result.success) {
        notify("Registered with Google", "success");
        navigate("/dashboard", { replace: true });
        return;
      }
      const msg = result.message || "Google sign-in failed";
      setError(msg);
      notify(msg, "error");
    },
    [googleSubmitting, loginWithGoogle, navigate],
  );

  const handleGoogleError = useCallback((message) => {
    setError(message);
  }, []);

  const handleTeamGoogleCredential = useCallback(
    async (credential) => {
      if (googleSubmitting) return;
      const trimmedTeam = (formData.teamName || "").trim();
      if (!trimmedTeam || trimmedTeam.length < 3) {
        setError("Enter a Team Name (at least 3 characters) before signing up with Google.");
        return;
      }
      setGoogleSubmitting(true);
      setError(null);
      try {
        const res = await api.post("/auth/google", {
          credential,
          teamName: trimmedTeam,
          action: "register",
        });
        if (res.data?.token && res.data?.user) {
          dispatch(setTeamSession({ user: res.data.user, token: res.data.token }));
          notify("Team Workspace created with Google", "success");
          navigate("/dashboard", { replace: true });
          return;
        }
        setError(res.data?.message || "Google workspace registration failed");
      } catch (err) {
        const msg =
          err.response?.data?.message || "Google workspace registration failed";
        setError(msg);
        notify(msg, "error");
      } finally {
        setGoogleSubmitting(false);
      }
    },
    [dispatch, formData.teamName, googleSubmitting, navigate],
  );

  const onIndividualChange = (field) => (e) =>
    setIndividualForm((prev) => ({ ...prev, [field]: e.target.value }));

  const handleIndividualSubmit = async (e) => {
    e.preventDefault();
    if (busy) return;

    const firstName = individualForm.firstName.trim();
    const emailId = individualForm.emailId.trim().toLowerCase();
    if (!firstName || firstName.length < 3) {
      setError("Name must be at least 3 characters.");
      return;
    }
    if (!emailId || !individualForm.password || !individualForm.confirmPassword) {
      setError("All fields are required.");
      return;
    }
    if (individualForm.password !== individualForm.confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    if (individualForm.password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }

    setSubmitting(true);
    setError(null);
    setInfoMessage(null);
    setUnverifiedExistingEmail(null);
    logger.debug("Auth", "Registration submit started", { mode: "individual" });
    const result = await registerIndividual({
      firstName,
      emailId,
      password: individualForm.password,
      confirmPassword: individualForm.confirmPassword,
    });
    setSubmitting(false);

    if (result.success) {
      if (result.needsVerification) {
        setVerificationEmail(result.email || emailId);
        setResendCooldown(60);
        setInfoMessage(
          result.message ||
            "Account created. Enter the 6-digit verification OTP to activate your account.",
        );
        notify(result.message || "Verification required", "success");
        return;
      }
      notify("Account created.", "success");
      navigate("/dashboard", { replace: true });
      return;
    }
    if (result.needsVerification) {
      setUnverifiedExistingEmail(result.email || emailId);
    }
    const msg = result.message || "Registration failed";
    setError(msg);
    notify(msg, "error");
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(otp.trim())) {
      setError("Please enter the 6-digit verification OTP.");
      return;
    }
    setSubmitting(true);
    setError(null);
    const result = await verifyEmailOtp(verificationEmail, otp.trim());
    setSubmitting(false);
    if (result.success) {
      notify("Email verified! Welcome to CodeX.", "success");
      navigate("/dashboard", { replace: true });
      return;
    }
    const msg = result.message || "OTP verification failed";
    setError(msg);
    notify(msg, "error");
  };

  const handleResendOtp = async (targetEmail = verificationEmail) => {
    if (resendCooldown > 0 || !targetEmail || busy) return;
    setSubmitting(true);
    setError(null);
    const result = await resendVerificationOtp(targetEmail);
    setSubmitting(false);
    if (result.success) {
      setVerificationEmail(targetEmail);
      setUnverifiedExistingEmail(null);
      setResendCooldown(60);
      setInfoMessage(result.message || "Verification OTP requested.");
      notify(result.message || "Verification OTP requested", "success");
      return;
    }
    const msg = result.message || "Failed to resend OTP";
    setError(msg);
    notify(msg, "error");
  };

  const handleTeamChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (error) setError(null);
  };

  const handleTeamSubmit = async (e) => {
    e.preventDefault();
    const trimmedAdminName = (formData.adminName || "").trim();
    const trimmedAdminEmail = (formData.adminEmail || "").trim().toLowerCase();
    const trimmedTeamName = (formData.teamName || "").trim();

    if (!trimmedAdminName || !trimmedAdminEmail || !trimmedTeamName || !formData.password) {
      setError("Team name, admin name, admin email, and password are required.");
      return;
    }

    try {
      setSubmitting(true);
      setError(null);
      const result = await dispatch(
        registerUser({
          teamName: trimmedTeamName,
          adminName: trimmedAdminName,
          adminEmail: trimmedAdminEmail,
          password: formData.password,
        }),
      );
      if (registerUser.fulfilled.match(result)) {
        logger.info("Auth", "Registration succeeded", { mode: "team" });
        notify("Team registration successful", "success");
        navigate("/login");
      } else {
        logger.warn("Auth", "Registration failed", { mode: "team" });
        setError(result.payload || "Team registration failed");
      }
    } catch {
      setError("System error. Try again.");
      notify("Registration failed", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const switchMode = (mode) => {
    setAuthMode(mode);
    setError(null);
    setInfoMessage(null);
    setVerificationEmail(null);
    setUnverifiedExistingEmail(null);
    setOtp("");
  };

  return (
    <div
      className={`relative min-h-screen w-full overflow-hidden flex flex-col justify-between font-sans selection:bg-[#17E1FF] selection:text-black ${
        isDarkMode
          ? "bg-[#0B0E11] text-[#E6E8E5]"
          : "bg-[#F4F5F3] text-[#0B0E11]"
      }`}
    >
      <header className="relative z-50 p-6 md:p-8 flex justify-between items-center">
        <div className="flex items-center gap-4">
          <LEDIndicator status="online" />
          <span
            className={`font-mono text-[10px] tracking-[0.3em] uppercase ${
              isDarkMode ? "text-white/40" : "text-[#0B0E11]/60"
            }`}
          >
            CodeX Registration
          </span>
        </div>
        <button
          type="button"
          onClick={() => navigate("/")}
          className={`font-mono text-[10px] tracking-widest uppercase transition-colors ${
            isDarkMode
              ? "text-white/40 hover:text-white"
              : "text-[#0B0E11]/60 hover:text-[#0B0E11]"
          }`}
        >
          Back to Home →
        </button>
      </header>

      <main className="relative z-10 flex-1 flex items-center justify-center px-6 py-12">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-xl"
        >
          <div className="mb-10 space-y-3">
            <div
              className={`inline-flex items-center gap-3 px-4 py-1.5 rounded-full border backdrop-blur-sm ${
                isDarkMode
                  ? "border-white/10 bg-white/5"
                  : "border-[#0B0E11]/10 bg-white/80"
              }`}
            >
              <LEDIndicator />
              <span
                className={`text-[12px] font-mono tracking-[0.3em] uppercase ${
                  isDarkMode ? "text-white/40" : "text-[#0B0E11]/60"
                }`}
              >
                01 / CREATE ACCOUNT
              </span>
            </div>
            <h1 className="text-4xl md:text-5xl font-black tracking-[-0.03em] uppercase leading-none">
              Join{" "}
              <span className="text-transparent bg-clip-text bg-gradient-to-b from-[#17E1FF] to-[#17E1FF]/40">
                CodeX
              </span>
            </h1>
            <p
              className={`text-sm md:text-base ${
                isDarkMode ? "text-white/50" : "text-[#0B0E11]/70"
              }`}
            >
              Create your personal CodeX account or register a collaborative Team Workspace.
            </p>
          </div>

          {/* Mode Switcher */}
          <div
            className={`mb-8 grid grid-cols-2 rounded-xl border p-1 ${
              isDarkMode
                ? "border-white/10 bg-white/[0.03]"
                : "border-[#0B0E11]/10 bg-white"
            }`}
            role="tablist"
            aria-label="Registration mode"
          >
            {[
              { id: "individual", label: "Individual Account" },
              { id: "team", label: "Team Workspace" },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={authMode === tab.id}
                onClick={() => switchMode(tab.id)}
                className={`rounded-lg py-2.5 text-xs font-mono uppercase tracking-wider transition-all ${
                  authMode === tab.id
                    ? "bg-[#17E1FF] text-black font-bold"
                    : isDarkMode
                      ? "text-white/60 hover:text-white"
                      : "text-[#0B0E11]/60 hover:text-[#0B0E11]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <AnimatePresence>
            {error && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="mb-6 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-300"
              >
                <p>{error}</p>
                {unverifiedExistingEmail && (
                  <button
                    type="button"
                    onClick={() => handleResendOtp(unverifiedExistingEmail)}
                    disabled={busy}
                    className="mt-2 underline text-[#17E1FF] font-semibold text-xs"
                  >
                    Verify existing account / Resend OTP
                  </button>
                )}
              </motion.div>
            )}
            {infoMessage && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="mb-6 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300"
              >
                {infoMessage}
              </motion.div>
            )}
          </AnimatePresence>

          {authMode === "individual" ? (
            verificationEmail ? (
              <form onSubmit={handleVerifyOtp} className="space-y-5">
                <p
                  className={`text-sm ${
                    isDarkMode ? "text-white/70" : "text-[#0B0E11]/70"
                  }`}
                >
                  Enter the 6-digit OTP for{" "}
                  <span className="font-semibold text-[#17E1FF]">
                    {verificationEmail}
                  </span>
                </p>
                <label className="block">
                  <span className="font-mono text-[10px] uppercase tracking-widest opacity-60">
                    Verification OTP
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                    disabled={busy}
                    placeholder="123456"
                    className={`mt-2 w-full rounded-xl border bg-transparent px-4 py-3 tracking-[0.3em] font-mono outline-none focus:border-[#17E1FF] ${
                      isDarkMode ? "border-white/15" : "border-[#0B0E11]/15"
                    }`}
                  />
                </label>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full h-12 rounded-full border border-[#17E1FF]/40 bg-[#17E1FF]/10 font-bold uppercase tracking-widest text-sm hover:bg-[#17E1FF] hover:text-black transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {busy ? "Verifying…" : "Verify Email"}
                  {!busy && <ChevronRight size={16} />}
                </button>
                <div className="flex items-center justify-between text-xs">
                  <button
                    type="button"
                    onClick={() => handleResendOtp(verificationEmail)}
                    disabled={busy || resendCooldown > 0}
                    className="underline text-[#17E1FF] disabled:opacity-50"
                  >
                    {resendCooldown > 0
                      ? `Resend code (${resendCooldown}s)`
                      : "Resend verification code"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setVerificationEmail(null);
                      setOtp("");
                      setError(null);
                      setInfoMessage(null);
                    }}
                    className="opacity-60 hover:opacity-100 underline"
                  >
                    Back
                  </button>
                </div>
              </form>
            ) : (
              <>
                <form onSubmit={handleIndividualSubmit} className="space-y-4">
                  <label className="block">
                    <span className="font-mono text-[10px] uppercase tracking-widest opacity-60">
                      Name
                    </span>
                    <input
                      type="text"
                      value={individualForm.firstName}
                      onChange={onIndividualChange("firstName")}
                      disabled={busy}
                      placeholder="Your name"
                      className={`mt-2 w-full rounded-xl border bg-transparent px-4 py-3 outline-none focus:border-[#17E1FF] ${
                        isDarkMode ? "border-white/15" : "border-[#0B0E11]/15"
                      }`}
                    />
                  </label>

                  <label className="block">
                    <span className="font-mono text-[10px] uppercase tracking-widest opacity-60">
                      Email
                    </span>
                    <input
                      type="email"
                      value={individualForm.emailId}
                      onChange={onIndividualChange("emailId")}
                      disabled={busy}
                      placeholder="you@example.com"
                      className={`mt-2 w-full rounded-xl border bg-transparent px-4 py-3 outline-none focus:border-[#17E1FF] ${
                        isDarkMode ? "border-white/15" : "border-[#0B0E11]/15"
                      }`}
                    />
                  </label>

                  <label className="block">
                    <span className="font-mono text-[10px] uppercase tracking-widest opacity-60">
                      Password
                    </span>
                    <div className="relative mt-2">
                      <input
                        type={showPassword ? "text" : "password"}
                        value={individualForm.password}
                        onChange={onIndividualChange("password")}
                        disabled={busy}
                        placeholder="At least 6 characters"
                        className={`w-full rounded-xl border bg-transparent px-4 py-3 pr-12 outline-none focus:border-[#17E1FF] ${
                          isDarkMode ? "border-white/15" : "border-[#0B0E11]/15"
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 opacity-50 hover:opacity-100"
                        aria-label="Toggle password visibility"
                      >
                        {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                      </button>
                    </div>
                  </label>

                  <label className="block">
                    <span className="font-mono text-[10px] uppercase tracking-widest opacity-60">
                      Confirm password
                    </span>
                    <input
                      type={showPassword ? "text" : "password"}
                      value={individualForm.confirmPassword}
                      onChange={onIndividualChange("confirmPassword")}
                      disabled={busy}
                      placeholder="Re-enter password"
                      className={`mt-2 w-full rounded-xl border bg-transparent px-4 py-3 outline-none focus:border-[#17E1FF] ${
                        isDarkMode ? "border-white/15" : "border-[#0B0E11]/15"
                      }`}
                    />
                  </label>

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full h-12 rounded-full border border-[#17E1FF]/40 bg-[#17E1FF]/10 font-bold uppercase tracking-widest text-sm hover:bg-[#17E1FF] hover:text-black transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                  >
                    {busy ? "Creating…" : "Create Account"}
                    {!busy && <ChevronRight size={16} />}
                  </button>
                </form>

                <div className="my-6 flex items-center gap-3">
                  <div
                    className={`h-px flex-1 ${isDarkMode ? "bg-white/10" : "bg-black/10"}`}
                  />
                  <span className="font-mono text-[10px] uppercase opacity-40">
                    or
                  </span>
                  <div
                    className={`h-px flex-1 ${isDarkMode ? "bg-white/10" : "bg-black/10"}`}
                  />
                </div>

                <GoogleSignInButton
                  onCredential={handleGoogleCredential}
                  onError={handleGoogleError}
                  disabled={busy}
                  text="signup_with"
                />
              </>
            )
          ) : (
            <form onSubmit={handleTeamSubmit} className="space-y-5">
              <label className="block">
                <span className="font-mono text-[10px] uppercase tracking-widest opacity-60">
                  Team Name*
                </span>
                <input
                  type="text"
                  name="teamName"
                  value={formData.teamName}
                  onChange={handleTeamChange}
                  autoComplete="organization"
                  required
                  disabled={busy}
                  placeholder="Enter workspace name"
                  className={`mt-2 w-full rounded-xl border bg-transparent px-4 py-3 outline-none focus:border-[#17E1FF] ${
                    isDarkMode ? "border-white/15" : "border-[#0B0E11]/15"
                  }`}
                />
              </label>

              <label className="block">
                <span className="font-mono text-[10px] uppercase tracking-widest opacity-60">
                  Admin Name*
                </span>
                <input
                  type="text"
                  name="adminName"
                  value={formData.adminName}
                  onChange={handleTeamChange}
                  autoComplete="name"
                  required
                  disabled={busy}
                  placeholder="Workspace admin name"
                  className={`mt-2 w-full rounded-xl border bg-transparent px-4 py-3 outline-none focus:border-[#17E1FF] ${
                    isDarkMode ? "border-white/15" : "border-[#0B0E11]/15"
                  }`}
                />
              </label>

              <label className="block">
                <span className="font-mono text-[10px] uppercase tracking-widest opacity-60">
                  Admin Email*
                </span>
                <input
                  type="email"
                  name="adminEmail"
                  value={formData.adminEmail}
                  onChange={handleTeamChange}
                  autoComplete="email"
                  required
                  disabled={busy}
                  placeholder="admin@example.com"
                  className={`mt-2 w-full rounded-xl border bg-transparent px-4 py-3 outline-none focus:border-[#17E1FF] ${
                    isDarkMode ? "border-white/15" : "border-[#0B0E11]/15"
                  }`}
                />
              </label>

              <label className="block">
                <span className="font-mono text-[10px] uppercase tracking-widest opacity-60">
                  Team Password*
                </span>
                <div className="relative mt-2">
                  <input
                    type={showPassword ? "text" : "password"}
                    name="password"
                    value={formData.password}
                    onChange={handleTeamChange}
                    autoComplete="new-password"
                    required
                    disabled={busy}
                    placeholder="Secure team password"
                    className={`w-full rounded-xl border bg-transparent px-4 py-3 pr-12 outline-none focus:border-[#17E1FF] ${
                      isDarkMode ? "border-white/15" : "border-[#0B0E11]/15"
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 opacity-50 hover:opacity-100"
                    aria-label="Toggle password visibility"
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </label>

              <button
                type="submit"
                disabled={busy}
                className="w-full h-12 rounded-full border border-[#17E1FF]/40 bg-[#17E1FF]/10 font-bold uppercase tracking-widest text-sm hover:bg-[#17E1FF] hover:text-black transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {busy ? "Creating Team…" : "Create Team Workspace"}
                {!busy && <ChevronRight size={16} />}
              </button>

              <div className="my-4 flex items-center gap-3">
                <div
                  className={`h-px flex-1 ${isDarkMode ? "bg-white/10" : "bg-black/10"}`}
                />
                <span className="font-mono text-[10px] uppercase opacity-40">
                  or create workspace with google
                </span>
                <div
                  className={`h-px flex-1 ${isDarkMode ? "bg-white/10" : "bg-black/10"}`}
                />
              </div>

              <GoogleSignInButton
                onCredential={handleTeamGoogleCredential}
                onError={handleGoogleError}
                disabled={busy}
                text="signup_with"
              />
            </form>
          )}

          <div
            className={`mt-12 pt-6 border-t flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
              isDarkMode ? "border-white/5" : "border-[#0B0E11]/10"
            }`}
          >
            <div className="flex items-center gap-2">
              <UserPlus
                size={16}
                className={isDarkMode ? "text-white/30" : "text-[#0B0E11]/40"}
              />
              <p
                className={`text-sm font-mono ${
                  isDarkMode ? "text-white/50" : "text-[#0B0E11]/70"
                }`}
              >
                Already have an account?{" "}
                <button
                  type="button"
                  onClick={() => navigate("/login")}
                  className="underline text-[#17E1FF] font-bold"
                >
                  Sign In
                </button>
              </p>
            </div>
            <div className="flex gap-6">
              <HUDLabel label="NETWORK" value="SECURE" />
              <HUDLabel label="LATENCY" value="12MS" />
            </div>
          </div>
        </motion.div>
      </main>
    </div>
  );
};

export default Register;
