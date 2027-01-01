import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import api from "../../api/config";
import {
  getValidAcademyToken,
  getValidTeamToken,
} from "../../api/authTokens";
import {
  AuthCard,
  AuthDivider,
  AuthFooter,
  AuthHeader,
  AuthInput,
  AuthSubmitButton,
  PasswordInput,
} from "../../components/auth/AuthPrimitives";
import GoogleSignInButton from "../../components/auth/GoogleSignInButton";
import { useAuth } from "../../context/AuthContext";
import { notify } from "../../lib/notify";
import { MOTION_DURATION, MOTION_EASE } from "../../lib/motion";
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

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: MOTION_DURATION.normal, ease: MOTION_EASE.primary }}
      className="w-full flex justify-center"
    >
      <AuthCard>
        <div className="mb-3">
          <Link
            to="/"
            aria-label="Back to landing page"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-black/60 hover:text-black transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Home</span>
          </Link>
        </div>
        <AuthHeader
          title="Welcome back"
          linkPrompt="Don't have an account?"
          linkText="Sign up"
          linkTo="/register"
        />

        {/* Mode Switcher */}
        <div
          className="mb-5 grid grid-cols-2 rounded-full border border-black/10 bg-[#F4F4F5] p-1"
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
              className={`rounded-full py-2 text-xs font-medium transition-all cursor-pointer ${
                authMode === tab.id
                  ? "bg-black text-white shadow-sm"
                  : "text-black/60 hover:text-black"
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
              className="mb-4 rounded-[12px] border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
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
              className="mb-4 rounded-[12px] border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-700"
            >
              {infoMessage}
            </motion.div>
          )}
        </AnimatePresence>

        {authMode === "individual" ? (
          verificationEmail ? (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <p className="text-xs text-black/70">
                Verify email{" "}
                <span className="font-semibold text-black">
                  {verificationEmail}
                </span>
              </p>
              <AuthInput
                id="login-verify-otp"
                label="6-Digit Verification OTP"
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                disabled={isLoading}
                placeholder="123456"
                className="tracking-[0.25em] font-mono text-center"
              />

              <AuthSubmitButton isLoading={isLoading}>
                {isLoading ? "Verifying…" : "Verify & Sign In"}
              </AuthSubmitButton>

              <div className="flex items-center justify-between text-xs pt-1">
                <button
                  type="button"
                  onClick={handleResendOtp}
                  disabled={isLoading || resendCooldown > 0}
                  className="underline text-black/70 hover:text-black disabled:opacity-50 cursor-pointer"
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
                  className="text-black/55 hover:text-black underline cursor-pointer"
                >
                  Back to sign in
                </button>
              </div>
            </form>
          ) : (
            <>
              <div
                className="mb-4 grid grid-cols-3 rounded-full border border-black/10 bg-[#F4F4F5] p-1"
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
                    className={`rounded-full py-1.5 text-[11px] font-medium transition-all cursor-pointer ${
                      individualMethod === method.id
                        ? "bg-white text-black shadow-sm"
                        : "text-black/55 hover:text-black"
                    }`}
                  >
                    {method.label}
                  </button>
                ))}
              </div>

              {individualMethod === "password" && (
                <form
                  onSubmit={handleIndividualSubmit}
                  className="space-y-4"
                  aria-busy={isLoading}
                >
                  <AuthInput
                    id="login-email"
                    label="Email"
                    type="email"
                    autoComplete="email"
                    value={emailId}
                    onChange={(e) => setEmailId(e.target.value)}
                    disabled={isLoading}
                    placeholder="you@example.com"
                  />

                  <PasswordInput
                    id="login-password"
                    label="Password"
                    autoComplete="current-password"
                    value={individualPassword}
                    onChange={(e) => setIndividualPassword(e.target.value)}
                    disabled={isLoading}
                    placeholder="••••••••"
                    showPassword={showPassword}
                    onTogglePassword={() => setShowPassword((v) => !v)}
                  />

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => navigate("/forgot-password")}
                      className="text-xs text-black/60 hover:text-black underline underline-offset-4 cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  </div>

                  <AuthSubmitButton isLoading={isLoading}>
                    {isLoading ? "Signing in…" : "Sign In"}
                  </AuthSubmitButton>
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
                  className="space-y-4"
                  aria-busy={isLoading}
                >
                  <AuthInput
                    id="login-email-otp"
                    label="Email Address"
                    type="email"
                    autoComplete="email"
                    value={emailOtpTarget || emailId}
                    onChange={(e) => {
                      setEmailOtpTarget(e.target.value);
                      setEmailOtpSent(false);
                    }}
                    disabled={isLoading}
                    placeholder="you@example.com"
                  />

                  {emailOtpSent && (
                    <AuthInput
                      id="login-email-otp-code"
                      label="6-Digit Email OTP"
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={otp}
                      onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                      disabled={isLoading}
                      placeholder="123456"
                      className="tracking-[0.25em] font-mono text-center"
                    />
                  )}

                  <AuthSubmitButton isLoading={isLoading}>
                    {isLoading
                      ? emailOtpSent
                        ? "Verifying…"
                        : "Sending Code…"
                      : emailOtpSent
                        ? "Verify & Sign In"
                        : "Send Email OTP"}
                  </AuthSubmitButton>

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
                        className="underline text-black/70 hover:text-black disabled:opacity-50 cursor-pointer"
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
                  className="space-y-4"
                  aria-busy={isLoading}
                >
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-black/75">
                      Mobile Number
                    </label>
                    <div className="flex gap-2">
                      <select
                        aria-label="Country code"
                        value={countryCode}
                        onChange={(e) => {
                          setCountryCode(e.target.value);
                          setMobileOtpSent(false);
                        }}
                        disabled={isLoading}
                        className="rounded-[12px] border border-black/15 bg-white px-2.5 py-2.5 text-xs text-black outline-none focus:border-black"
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
                        className="flex-1 rounded-[12px] border border-black/15 bg-white px-3.5 py-2.5 text-sm text-black placeholder:text-black/35 outline-none focus:border-black"
                      />
                    </div>
                  </div>

                  {mobileOtpSent && (
                    <AuthInput
                      id="login-sms-otp"
                      label="6-Digit SMS OTP"
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={otp}
                      onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                      disabled={isLoading}
                      placeholder="123456"
                      className="tracking-[0.25em] font-mono text-center"
                    />
                  )}

                  <AuthSubmitButton isLoading={isLoading}>
                    {isLoading
                      ? mobileOtpSent
                        ? "Verifying…"
                        : "Sending SMS…"
                      : mobileOtpSent
                        ? "Verify & Sign In"
                        : "Send Mobile OTP"}
                  </AuthSubmitButton>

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
                        className="underline text-black/70 hover:text-black disabled:opacity-50 cursor-pointer"
                      >
                        {resendCooldown > 0
                          ? `Resend SMS (${resendCooldown}s)`
                          : "Resend SMS code"}
                      </button>
                    </div>
                  )}
                </form>
              )}

              <AuthDivider />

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
            className="space-y-4"
            aria-busy={isLoading}
          >
            <AuthInput
              id="team-login-username"
              label="Admin Email or Username*"
              type="text"
              name="username"
              value={formData.username}
              onChange={handleChange}
              autoComplete="username"
              required
              disabled={isLoading}
              placeholder="admin@example.com or username"
            />

            <AuthInput
              id="team-login-name"
              label="Team Name*"
              type="text"
              name="teamName"
              value={formData.teamName}
              onChange={handleChange}
              autoComplete="organization"
              required
              disabled={isLoading}
              placeholder="Enter team name"
            />

            <PasswordInput
              id="team-login-password"
              label="Team Password*"
              name="password"
              value={formData.password}
              onChange={handleChange}
              autoComplete="current-password"
              required
              disabled={isLoading}
              placeholder="••••••••"
              showPassword={showPassword}
              onTogglePassword={() => setShowPassword((v) => !v)}
            />

            <AuthSubmitButton isLoading={isLoading}>
              {isLoading ? "Processing..." : "Confirm Team Access"}
            </AuthSubmitButton>

            <AuthDivider label="or team google" />

            <GoogleSignInButton
              onCredential={handleTeamGoogleCredential}
              onError={handleGoogleError}
              disabled={isLoading}
              text="signin_with"
            />
          </form>
        )}

        <AuthFooter>
          By continuing, you agree to CodeX workspace terms and session policies.
        </AuthFooter>
      </AuthCard>
    </motion.div>
  );
};

export default Login;
