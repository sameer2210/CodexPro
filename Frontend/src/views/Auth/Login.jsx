import { AnimatePresence, motion } from "framer-motion";
import { ChevronRight, CornerDownRight, Eye, EyeOff } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import api from "../../api/config";
import {
  getValidAcademyToken,
  getValidTeamToken,
} from "../../api/authTokens";
import GoogleSignInButton from "../../components/auth/GoogleSignInButton";
import { HUDLabel, LEDIndicator } from "../../components/background/HUD";
import { useAuth } from "../../context/AuthContext";
import { useTheme } from "../../context/ThemeContext";
import { notify } from "../../lib/notify";
import { useAppDispatch, useAppSelector } from "../../store/hooks";
import { clearError, loginUser, setTeamSession } from "../../store/slices/authSlice";
import logger from "../../utils/logger";

const Login = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useAppDispatch();

  // Auth mode: "individual" (unified user account) | "team" (collaborative workspace)
  const [authMode, setAuthMode] = useState("individual");

  // Team form state
  const [formData, setFormData] = useState({
    teamName: "",
    username: "",
    password: "",
  });

  // Individual form state
  const [emailId, setEmailId] = useState("");
  const [individualPassword, setIndividualPassword] = useState("");
  const [verificationEmail, setVerificationEmail] = useState(null);
  const [otp, setOtp] = useState("");
  const [resendCooldown, setResendCooldown] = useState(0);
  const [infoMessage, setInfoMessage] = useState(null);

  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState(null);
  const [individualSubmitting, setIndividualSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);

  const [individualMethod, setIndividualMethod] = useState("password"); // "password" | "email_otp" | "mobile_otp"
  const [emailOtpTarget, setEmailOtpTarget] = useState("");
  const [emailOtpSent, setEmailOtpSent] = useState(false);
  const [countryCode, setCountryCode] = useState("+91");
  const [mobileNumber, setMobileNumber] = useState("");
  const [mobileOtpSent, setMobileOtpSent] = useState(false);
  const [normalizedMobileTarget, setNormalizedMobileTarget] = useState("");

  const {
    login,
    verifyEmailOtp,
    resendVerificationOtp,
    requestEmailLoginOtp,
    verifyEmailLoginOtp,
    requestMobileOtp,
    resendMobileOtp,
    verifyMobileOtp,
    loginWithGoogle,
    isLoading: authLoading,
  } = useAuth();

  // Redux state
  const reduxLoading = useAppSelector((state) => state.auth.isLoading);
  const reduxError = useAppSelector((state) => state.auth.error);
  const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated);
  const { isDarkMode } = useTheme();

  const isLoading = reduxLoading || authLoading || individualSubmitting || googleSubmitting;
  const error = localError || reduxError;

  const isMountedRef = useRef(true);
  const otpRequestSeqRef = useRef(0);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      dispatch(clearError());
      setLocalError(null);
    };
  }, [dispatch]);

  useEffect(() => {
    if (resendCooldown <= 0) return undefined;
    const timer = setTimeout(() => setResendCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  useEffect(() => {
    const hasValidTeamToken = !!getValidTeamToken();
    const hasValidAcademyToken = !!getValidAcademyToken();
    if (location.pathname === "/login") {
      if ((isAuthenticated && hasValidTeamToken) || hasValidTeamToken || hasValidAcademyToken) {
        navigate("/dashboard", { replace: true });
      }
    }
  }, [isAuthenticated, navigate, location.pathname]);

  const handleGoogleCredential = useCallback(
    async (credential) => {
      if (googleSubmitting) return;
      setGoogleSubmitting(true);
      setLocalError(null);
      setInfoMessage(null);
      const result = await loginWithGoogle(credential);
      setGoogleSubmitting(false);
      if (result.success) {
        notify("Signed in with Google", "success");
        navigate("/dashboard", { replace: true });
        return;
      }
      const msg = result.message || "Google sign-in failed";
      setLocalError(msg);
      notify(msg, "error");
    },
    [googleSubmitting, loginWithGoogle, navigate],
  );

  const handleGoogleError = useCallback((message) => {
    setLocalError(message);
  }, []);

  const handleTeamGoogleCredential = useCallback(
    async (credential) => {
      if (googleSubmitting) return;
      setGoogleSubmitting(true);
      setLocalError(null);
      try {
        const res = await api.post("/auth/google", {
          credential,
          teamName: (formData.teamName || "").trim() || undefined,
          action: "login",
        });
        if (res.data?.token && res.data?.user) {
          dispatch(setTeamSession({ user: res.data.user, token: res.data.token }));
          notify("Signed in to Team Workspace with Google", "success");
          navigate("/dashboard", { replace: true });
          return;
        }
        setLocalError(res.data?.message || "Google workspace login failed");
      } catch (err) {
        const msg =
          err.response?.data?.message || "Google workspace login failed";
        setLocalError(msg);
        notify(msg, "error");
      } finally {
        setGoogleSubmitting(false);
      }
    },
    [dispatch, formData.teamName, googleSubmitting, navigate],
  );

  const handleIndividualSubmit = async (e) => {
    e.preventDefault();
    if (isLoading) return;

    const email = emailId.trim().toLowerCase();
    if (!email || !individualPassword) {
      setLocalError("Email and password are required.");
      return;
    }

    setIndividualSubmitting(true);
    setLocalError(null);
    setInfoMessage(null);
    logger.debug("Auth", "Login submit started", { mode: "individual" });
    const result = await login(email, individualPassword);
    setIndividualSubmitting(false);

    if (result.success) {
      logger.info("Auth", "Login succeeded", { mode: "individual" });
      notify("Login successful", "success");
      navigate("/dashboard", { replace: true });
      return;
    }
    if (result.needsVerification) {
      setVerificationEmail(result.email || email);
      setLocalError(
        result.message ||
          "Email not verified. Enter the 6-digit OTP or request a new code below.",
      );
      return;
    }
    const msg = result.message || "Login failed. Please try again.";
    setLocalError(msg);
    notify(msg, "error");
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(otp.trim())) {
      setLocalError("Please enter the 6-digit verification OTP.");
      return;
    }
    setIndividualSubmitting(true);
    setLocalError(null);
    const result = await verifyEmailOtp(verificationEmail, otp.trim());
    setIndividualSubmitting(false);
    if (result.success) {
      notify("Email verified and signed in", "success");
      navigate("/dashboard", { replace: true });
      return;
    }
    const msg = result.message || "OTP verification failed";
    setLocalError(msg);
    notify(msg, "error");
  };

  const handleResendOtp = async () => {
    if (resendCooldown > 0 || !verificationEmail || isLoading) return;
    setIndividualSubmitting(true);
    setLocalError(null);
    const result = await resendVerificationOtp(verificationEmail);
    setIndividualSubmitting(false);
    if (result.success) {
      setResendCooldown(60);
      setInfoMessage(result.message || "Verification OTP requested.");
      notify(result.message || "Verification OTP requested", "success");
      return;
    }
    const msg = result.message || "Failed to resend OTP";
    setLocalError(msg);
    notify(msg, "error");
  };

  const handleTeamSubmit = async (e) => {
    e.preventDefault();
    if (isLoading) return;

    setLocalError(null);
    dispatch(clearError());

    const trimmedUsername = (formData.username || "").trim();
    const trimmedTeamName = (formData.teamName || "").trim();
    if (!trimmedUsername || !trimmedTeamName || !formData.password) {
      setLocalError("Please complete all required fields.");
      return;
    }

    try {
      const result = await dispatch(
        loginUser({
          ...formData,
          username: trimmedUsername,
          teamName: trimmedTeamName,
        }),
      );

      if (loginUser.fulfilled.match(result)) {
        logger.info("Auth", "Login succeeded", { mode: "team" });
        notify("Login successful", "success");
        navigate("/dashboard", { replace: true });
      } else {
        logger.warn("Auth", "Login failed", { mode: "team" });
        const errorMessage =
          result.payload || "Login failed. Please try again.";
        setLocalError(errorMessage);
        notify(errorMessage, "error");
      }
    } catch (err) {
      const errorMessage = err?.message || "An unexpected error occurred";
      setLocalError(errorMessage);
      notify("Login failed", "error");
    }
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (error) {
      setLocalError(null);
      dispatch(clearError());
    }
  };

  const switchMode = (mode) => {
    setAuthMode(mode);
    setLocalError(null);
    setInfoMessage(null);
    setVerificationEmail(null);
    setOtp("");
    dispatch(clearError());
  };

  const containerVariants = {
    initial: { opacity: 0 },
    animate: {
      opacity: 1,
      transition: { staggerChildren: 0.1, delayChildren: 0.15 },
    },
  };

  const itemVariants = {
    initial: { opacity: 0, y: 20 },
    animate: {
      opacity: 1,
      y: 0,
      transition: { duration: 0.6, ease: [0.22, 1, 0.36, 1] },
    },
  };

  return (
    <div
      className={`relative min-h-screen w-full overflow-hidden flex flex-col justify-between font-sans selection:bg-[#17E1FF] selection:text-black ${
        isDarkMode
          ? "bg-[#0B0E11] text-[#E6E8E5]"
          : "bg-[#F4F5F3] text-[#0B0E11]"
      }`}
    >
      {/* Top Header */}
      <header className="relative z-50 p-6 md:p-8 flex justify-between items-center">
        <div className="flex items-center gap-4">
          <LEDIndicator status="online" />
          <span
            className={`font-mono text-[10px] tracking-[0.3em] uppercase ${
              isDarkMode ? "text-white/40" : "text-[#0B0E11]/60"
            }`}
          >
            CodeX Authentication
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

      {/* Main Content */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-6 py-12">
        <motion.div
          variants={containerVariants}
          initial="initial"
          animate="animate"
          className="w-full max-w-xl"
        >
          <div className="mb-10 space-y-3">
            <motion.div
              variants={itemVariants}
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
                01 / SIGN IN
              </span>
            </motion.div>
            <motion.h1
              variants={itemVariants}
              className="text-4xl md:text-5xl font-black tracking-[-0.03em] uppercase leading-none"
            >
              Welcome back to{" "}
              <span className="text-transparent bg-clip-text bg-gradient-to-b from-[#17E1FF] to-[#17E1FF]/40">
                CodeX
              </span>
            </motion.h1>
            <motion.p
              variants={itemVariants}
              className={`text-sm md:text-base ${
                isDarkMode ? "text-white/50" : "text-[#0B0E11]/70"
              }`}
            >
              Sign in to your CodeX account or switch to Team Workspace access.
            </motion.p>
          </div>

          {/* Mode Switcher */}
          <div
            className={`mb-8 grid grid-cols-2 rounded-xl border p-1 ${
              isDarkMode
                ? "border-white/10 bg-white/[0.03]"
                : "border-[#0B0E11]/10 bg-white"
            }`}
            role="tablist"
            aria-label="Authentication mode"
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
                key="login-error"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="mb-6 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-300"
              >
                {error}
              </motion.div>
            )}
            {infoMessage && (
              <motion.div
                key="login-info"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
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
                  Verify email{" "}
                  <span className="font-semibold text-[#17E1FF]">
                    {verificationEmail}
                  </span>
                </p>
                <label className="block">
                  <span className="font-mono text-[10px] uppercase tracking-widest opacity-60">
                    6-Digit Verification OTP
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                    disabled={isLoading}
                    placeholder="123456"
                    className={`mt-2 w-full rounded-xl border bg-transparent px-4 py-3 tracking-[0.3em] font-mono outline-none focus:border-[#17E1FF] ${
                      isDarkMode ? "border-white/15" : "border-[#0B0E11]/15"
                    }`}
                  />
                </label>

                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full h-12 rounded-full border border-[#17E1FF]/40 bg-[#17E1FF]/10 font-bold uppercase tracking-widest text-sm hover:bg-[#17E1FF] hover:text-black transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {isLoading ? "Verifying…" : "Verify & Sign In"}
                  {!isLoading && <ChevronRight size={16} />}
                </button>

                <div className="flex items-center justify-between text-xs">
                  <button
                    type="button"
                    onClick={handleResendOtp}
                    disabled={isLoading || resendCooldown > 0}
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
                      setLocalError(null);
                      setInfoMessage(null);
                    }}
                    className="opacity-60 hover:opacity-100 underline"
                  >
                    Back to sign in
                  </button>
                </div>
              </form>
            ) : (
              <>
                <div
                  className={`mb-5 grid grid-cols-3 rounded-xl border p-1 ${
                    isDarkMode
                      ? "border-white/10 bg-white/[0.02]"
                      : "border-[#0B0E11]/10 bg-black/[0.02]"
                  }`}
                  role="tablist"
                  aria-label="Individual sign-in method"
                >
                  {[
                    { id: "password", label: "Password" },
                    { id: "email_otp", label: "Email OTP" },
                    { id: "mobile_otp", label: "Mobile OTP" },
                  ].map((method) => (
                    <button
                      key={method.id}
                      type="button"
                      role="tab"
                      aria-selected={individualMethod === method.id}
                      onClick={() => {
                        otpRequestSeqRef.current += 1;
                        setIndividualMethod(method.id);
                        setLocalError(null);
                        setInfoMessage(null);
                        setOtp("");
                      }}
                      className={`rounded-lg py-2 text-[11px] font-mono uppercase tracking-wider transition-all ${
                        individualMethod === method.id
                          ? isDarkMode
                            ? "bg-white/15 text-white font-bold"
                            : "bg-[#0B0E11] text-white font-bold"
                          : isDarkMode
                            ? "text-white/55 hover:text-white"
                            : "text-[#0B0E11]/60 hover:text-[#0B0E11]"
                      }`}
                    >
                      {method.label}
                    </button>
                  ))}
                </div>

                {individualMethod === "password" && (
                  <form
                    onSubmit={handleIndividualSubmit}
                    className="space-y-5"
                    aria-busy={isLoading}
                  >
                    <label className="block">
                      <span className="font-mono text-[10px] uppercase tracking-widest opacity-60">
                        Email
                      </span>
                      <input
                        type="email"
                        autoComplete="email"
                        value={emailId}
                        onChange={(e) => setEmailId(e.target.value)}
                        disabled={isLoading}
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
                          autoComplete="current-password"
                          value={individualPassword}
                          onChange={(e) => setIndividualPassword(e.target.value)}
                          disabled={isLoading}
                          placeholder="••••••••"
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

                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => navigate("/forgot-password")}
                        className="text-xs underline text-[#17E1FF] opacity-80 hover:opacity-100"
                      >
                        Forgot password?
                      </button>
                    </div>

                    <button
                      type="submit"
                      disabled={isLoading}
                      className="group w-full h-12 rounded-full border border-[#17E1FF]/40 bg-[#17E1FF]/10 font-bold uppercase tracking-widest text-sm hover:bg-[#17E1FF] hover:text-black transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                    >
                      {isLoading ? "Signing in…" : "Sign In"}
                      {!isLoading && <ChevronRight size={16} />}
                    </button>
                  </form>
                )}

                {individualMethod === "email_otp" && (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (isLoading) return;
                      const target = (emailOtpTarget || emailId).trim().toLowerCase();
                      if (!target) {
                        setLocalError("Please enter your email address.");
                        return;
                      }
                      if (!emailOtpSent) {
                        const seq = ++otpRequestSeqRef.current;
                        setIndividualSubmitting(true);
                        setLocalError(null);
                        setInfoMessage(null);
                        const res = await requestEmailLoginOtp(target);
                        if (!isMountedRef.current || seq !== otpRequestSeqRef.current) return;
                        setIndividualSubmitting(false);
                        if (res.success) {
                          setEmailOtpTarget(target);
                          setEmailOtpSent(true);
                          setResendCooldown(res.cooldownSeconds || 60);
                          setInfoMessage(res.message);
                        } else {
                          if (res.retryAfterSeconds) {
                            setResendCooldown(res.retryAfterSeconds);
                          }
                          setLocalError(res.message || "Failed to send OTP.");
                        }
                        return;
                      }
                      if (!/^\d{6}$/.test(otp.trim())) {
                        setLocalError("Please enter the 6-digit verification code.");
                        return;
                      }
                      const seq = ++otpRequestSeqRef.current;
                      setIndividualSubmitting(true);
                      setLocalError(null);
                      const res = await verifyEmailLoginOtp(target, otp.trim());
                      if (!isMountedRef.current || seq !== otpRequestSeqRef.current) return;
                      setIndividualSubmitting(false);
                      if (res.success) {
                        notify("Signed in with Email OTP", "success");
                        navigate("/dashboard", { replace: true });
                        return;
                      }
                      setOtp("");
                      setLocalError(res.message || "Invalid or expired OTP.");
                    }}
                    className="space-y-5"
                    aria-busy={isLoading}
                  >
                    <label className="block">
                      <span className="font-mono text-[10px] uppercase tracking-widest opacity-60">
                        Email Address
                      </span>
                      <input
                        type="email"
                        autoComplete="email"
                        value={emailOtpTarget || emailId}
                        onChange={(e) => {
                          setEmailOtpTarget(e.target.value);
                          setEmailOtpSent(false);
                        }}
                        disabled={isLoading}
                        placeholder="you@example.com"
                        className={`mt-2 w-full rounded-xl border bg-transparent px-4 py-3 outline-none focus:border-[#17E1FF] ${
                          isDarkMode ? "border-white/15" : "border-[#0B0E11]/15"
                        }`}
                      />
                    </label>

                    {emailOtpSent && (
                      <label className="block">
                        <span className="font-mono text-[10px] uppercase tracking-widest opacity-60">
                          6-Digit Email OTP
                        </span>
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          value={otp}
                          onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                          disabled={isLoading}
                          placeholder="123456"
                          className={`mt-2 w-full rounded-xl border bg-transparent px-4 py-3 tracking-[0.3em] font-mono outline-none focus:border-[#17E1FF] ${
                            isDarkMode ? "border-white/15" : "border-[#0B0E11]/15"
                          }`}
                        />
                      </label>
                    )}

                    <button
                      type="submit"
                      disabled={isLoading}
                      className="w-full h-12 rounded-full border border-[#17E1FF]/40 bg-[#17E1FF]/10 font-bold uppercase tracking-widest text-sm hover:bg-[#17E1FF] hover:text-black transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                    >
                      {isLoading
                        ? emailOtpSent
                          ? "Verifying…"
                          : "Sending Code…"
                        : emailOtpSent
                          ? "Verify & Sign In"
                          : "Send Email OTP"}
                      {!isLoading && <ChevronRight size={16} />}
                    </button>

                    {emailOtpSent && (
                      <div className="flex justify-between text-xs">
                        <button
                          type="button"
                          disabled={isLoading || resendCooldown > 0}
                          onClick={async () => {
                            const target = (emailOtpTarget || emailId).trim().toLowerCase();
                            const seq = ++otpRequestSeqRef.current;
                            setIndividualSubmitting(true);
                            setLocalError(null);
                            const res = await requestEmailLoginOtp(target);
                            if (!isMountedRef.current || seq !== otpRequestSeqRef.current) return;
                            setIndividualSubmitting(false);
                            if (res.success) {
                              setResendCooldown(res.cooldownSeconds || 60);
                              setInfoMessage(res.message);
                            } else {
                              if (res.retryAfterSeconds) {
                                setResendCooldown(res.retryAfterSeconds);
                              }
                              setLocalError(res.message);
                            }
                          }}
                          className="underline text-[#17E1FF] disabled:opacity-50"
                        >
                          {resendCooldown > 0
                            ? `Resend code (${resendCooldown}s)`
                            : "Resend code"}
                        </button>
                      </div>
                    )}
                  </form>
                )}

                {individualMethod === "mobile_otp" && (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (isLoading) return;
                      const digitsOnly = mobileNumber.replace(/[^\d]/g, "");
                      if (!digitsOnly || digitsOnly.length < 7 || digitsOnly.length > 15) {
                        setLocalError("Please enter a valid mobile number (7–15 digits).");
                        return;
                      }
                      if (!mobileOtpSent) {
                        const seq = ++otpRequestSeqRef.current;
                        setIndividualSubmitting(true);
                        setLocalError(null);
                        setInfoMessage(null);
                        const res = await requestMobileOtp(mobileNumber.trim(), countryCode);
                        if (!isMountedRef.current || seq !== otpRequestSeqRef.current) return;
                        setIndividualSubmitting(false);
                        if (res.success) {
                          setNormalizedMobileTarget(res.phoneNumber || mobileNumber.trim());
                          setMobileOtpSent(true);
                          setResendCooldown(res.cooldownSeconds || 30);
                          setInfoMessage(res.message);
                        } else {
                          if (res.retryAfterSeconds) {
                            setResendCooldown(res.retryAfterSeconds);
                          }
                          setLocalError(res.message || "Failed to send SMS OTP.");
                        }
                        return;
                      }
                      if (!/^\d{6}$/.test(otp.trim())) {
                        setLocalError("Please enter the 6-digit SMS verification code.");
                        return;
                      }
                      const seq = ++otpRequestSeqRef.current;
                      setIndividualSubmitting(true);
                      setLocalError(null);
                      const res = await verifyMobileOtp(
                        normalizedMobileTarget || mobileNumber.trim(),
                        countryCode,
                        otp.trim(),
                      );
                      if (!isMountedRef.current || seq !== otpRequestSeqRef.current) return;
                      setIndividualSubmitting(false);
                      if (res.success) {
                        notify("Signed in with Mobile OTP", "success");
                        navigate("/dashboard", { replace: true });
                        return;
                      }
                      setOtp("");
                      setLocalError(res.message || "Invalid or expired SMS OTP.");
                    }}
                    className="space-y-5"
                    aria-busy={isLoading}
                  >
                    <div>
                      <span className="font-mono text-[10px] uppercase tracking-widest opacity-60">
                        Mobile Number
                      </span>
                      <div className="mt-2 flex gap-2">
                        <select
                          aria-label="Country code"
                          value={countryCode}
                          onChange={(e) => {
                            setCountryCode(e.target.value);
                            setMobileOtpSent(false);
                          }}
                          disabled={isLoading}
                          className={`rounded-xl border bg-transparent px-3 py-3 text-sm outline-none focus:border-[#17E1FF] ${
                            isDarkMode ? "border-white/15 bg-[#0B0E11]" : "border-[#0B0E11]/15 bg-white"
                          }`}
                        >
                          <option value="+91">+91 (IN)</option>
                          <option value="+1">+1 (US)</option>
                          <option value="+44">+44 (UK)</option>
                          <option value="+61">+61 (AU)</option>
                          <option value="+65">+65 (SG)</option>
                        </select>
                        <input
                          type="tel"
                          autoComplete="tel-national"
                          value={mobileNumber}
                          onChange={(e) => {
                            setMobileNumber(e.target.value);
                            setMobileOtpSent(false);
                          }}
                          disabled={isLoading}
                          placeholder="9876543210"
                          className={`flex-1 rounded-xl border bg-transparent px-4 py-3 outline-none focus:border-[#17E1FF] ${
                            isDarkMode ? "border-white/15" : "border-[#0B0E11]/15"
                          }`}
                        />
                      </div>
                    </div>

                    {mobileOtpSent && (
                      <label className="block">
                        <span className="font-mono text-[10px] uppercase tracking-widest opacity-60">
                          6-Digit SMS OTP
                        </span>
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          value={otp}
                          onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                          disabled={isLoading}
                          placeholder="123456"
                          className={`mt-2 w-full rounded-xl border bg-transparent px-4 py-3 tracking-[0.3em] font-mono outline-none focus:border-[#17E1FF] ${
                            isDarkMode ? "border-white/15" : "border-[#0B0E11]/15"
                          }`}
                        />
                      </label>
                    )}

                    <button
                      type="submit"
                      disabled={isLoading}
                      className="w-full h-12 rounded-full border border-[#17E1FF]/40 bg-[#17E1FF]/10 font-bold uppercase tracking-widest text-sm hover:bg-[#17E1FF] hover:text-black transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                    >
                      {isLoading
                        ? mobileOtpSent
                          ? "Verifying…"
                          : "Sending SMS…"
                        : mobileOtpSent
                          ? "Verify & Sign In"
                          : "Send Mobile OTP"}
                      {!isLoading && <ChevronRight size={16} />}
                    </button>

                    {mobileOtpSent && (
                      <div className="flex justify-between text-xs">
                        <button
                          type="button"
                          disabled={isLoading || resendCooldown > 0}
                          onClick={async () => {
                            setIndividualSubmitting(true);
                            setLocalError(null);
                            const sendOrResend = resendMobileOtp || requestMobileOtp;
                            const res = await sendOrResend(mobileNumber.trim(), countryCode);
                            setIndividualSubmitting(false);
                            if (res.success) {
                              setResendCooldown(res.cooldownSeconds || 30);
                              setInfoMessage(res.message);
                            } else {
                              if (res.retryAfterSeconds) {
                                setResendCooldown(res.retryAfterSeconds);
                              }
                              setLocalError(res.message);
                            }
                          }}
                          className="underline text-[#17E1FF] disabled:opacity-50"
                        >
                          {resendCooldown > 0
                            ? `Resend SMS (${resendCooldown}s)`
                            : "Resend SMS code"}
                        </button>
                      </div>
                    )}
                  </form>
                )}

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
                  disabled={isLoading}
                  text="signin_with"
                />
              </>
            )
          ) : (
            <form
              onSubmit={handleTeamSubmit}
              className="space-y-6"
              aria-busy={isLoading}
            >
              <label className="block">
                <span className="font-mono text-[10px] uppercase tracking-widest opacity-60">
                  Admin Email or Username*
                </span>
                <input
                  type="text"
                  name="username"
                  value={formData.username}
                  onChange={handleChange}
                  autoComplete="username"
                  required
                  disabled={isLoading}
                  placeholder="admin@example.com or username"
                  className={`mt-2 w-full rounded-xl border bg-transparent px-4 py-3 outline-none focus:border-[#17E1FF] ${
                    isDarkMode ? "border-white/15" : "border-[#0B0E11]/15"
                  }`}
                />
              </label>

              <label className="block">
                <span className="font-mono text-[10px] uppercase tracking-widest opacity-60">
                  Team Name*
                </span>
                <input
                  type="text"
                  name="teamName"
                  value={formData.teamName}
                  onChange={handleChange}
                  autoComplete="organization"
                  required
                  disabled={isLoading}
                  placeholder="Enter team name"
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
                    onChange={handleChange}
                    autoComplete="current-password"
                    required
                    disabled={isLoading}
                    placeholder="••••••••"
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
                disabled={isLoading}
                className="group w-full h-12 rounded-full border border-[#17E1FF]/40 bg-[#17E1FF]/10 font-bold uppercase tracking-widest text-sm hover:bg-[#17E1FF] hover:text-black transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
              >
                <CornerDownRight size={16} />
                {isLoading ? "Processing..." : "Confirm Team Access"}
                {!isLoading && <ChevronRight size={16} />}
              </button>

              <div className="my-4 flex items-center gap-3">
                <div
                  className={`h-px flex-1 ${isDarkMode ? "bg-white/10" : "bg-black/10"}`}
                />
                <span className="font-mono text-[10px] uppercase opacity-40">
                  or team admin google
                </span>
                <div
                  className={`h-px flex-1 ${isDarkMode ? "bg-white/10" : "bg-black/10"}`}
                />
              </div>

              <GoogleSignInButton
                onCredential={handleTeamGoogleCredential}
                onError={handleGoogleError}
                disabled={isLoading}
                text="signin_with"
              />
            </form>
          )}

          {/* Footer Links */}
          <div
            className={`mt-12 pt-6 border-t flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
              isDarkMode ? "border-white/5" : "border-[#0B0E11]/10"
            }`}
          >
            <p
              className={`text-sm font-mono ${
                isDarkMode ? "text-white/50" : "text-[#0B0E11]/70"
              }`}
            >
              New to CodeX?{" "}
              <button
                type="button"
                onClick={() => navigate("/register")}
                className="underline text-[#17E1FF] font-bold"
              >
                Create Account
              </button>
            </p>
            <div className="flex gap-6">
              <HUDLabel label="ENCRYPTION" value="AES-256" />
              <HUDLabel label="PROTOCOL" value="TLS 1.3" />
            </div>
          </div>
        </motion.div>
      </main>
    </div>
  );
};

export default Login;
