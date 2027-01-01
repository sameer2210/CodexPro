import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import api from "../../api/config";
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
import { useAppDispatch } from "../../store/hooks";
import { clearError, registerUser, setTeamSession } from "../../store/slices/authSlice";
import logger from "../../utils/logger";

const Register = () => {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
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
          title="Welcome to CodeX"
          linkPrompt="Already have an account?"
          linkText="Log in"
          linkTo="/login"
        />

        {/* Mode Switcher */}
        <div
          className="mb-5 grid grid-cols-2 rounded-full border border-black/10 bg-[#F4F4F5] p-1"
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
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="mb-4 rounded-[12px] border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
            >
              <p>{error}</p>
              {unverifiedExistingEmail && (
                <button
                  type="button"
                  onClick={() => handleResendOtp(unverifiedExistingEmail)}
                  disabled={busy}
                  className="mt-1.5 underline font-semibold text-black cursor-pointer"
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
                Enter the 6-digit OTP for{" "}
                <span className="font-semibold text-black">
                  {verificationEmail}
                </span>
              </p>
              <AuthInput
                id="register-verify-otp"
                label="Verification OTP"
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                disabled={busy}
                placeholder="123456"
                className="tracking-[0.25em] font-mono text-center"
              />
              <AuthSubmitButton isLoading={busy}>
                {busy ? "Verifying…" : "Verify Email"}
              </AuthSubmitButton>
              <div className="flex items-center justify-between text-xs pt-1">
                <button
                  type="button"
                  onClick={() => handleResendOtp(verificationEmail)}
                  disabled={busy || resendCooldown > 0}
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
                    setError(null);
                    setInfoMessage(null);
                  }}
                  className="text-black/55 hover:text-black underline cursor-pointer"
                >
                  Back
                </button>
              </div>
            </form>
          ) : (
            <>
              <form onSubmit={handleIndividualSubmit} className="space-y-3.5">
                <AuthInput
                  id="register-name"
                  label="Name"
                  type="text"
                  value={individualForm.firstName}
                  onChange={onIndividualChange("firstName")}
                  disabled={busy}
                  placeholder="Your name"
                />

                <AuthInput
                  id="register-email"
                  label="Email"
                  type="email"
                  value={individualForm.emailId}
                  onChange={onIndividualChange("emailId")}
                  disabled={busy}
                  placeholder="you@example.com"
                />

                <PasswordInput
                  id="register-password"
                  label="Password"
                  value={individualForm.password}
                  onChange={onIndividualChange("password")}
                  disabled={busy}
                  placeholder="At least 6 characters"
                  showPassword={showPassword}
                  onTogglePassword={() => setShowPassword((v) => !v)}
                />

                <AuthInput
                  id="register-confirm-password"
                  label="Confirm password"
                  type={showPassword ? "text" : "password"}
                  value={individualForm.confirmPassword}
                  onChange={onIndividualChange("confirmPassword")}
                  disabled={busy}
                  placeholder="Re-enter password"
                />

                <div className="pt-1">
                  <AuthSubmitButton isLoading={busy}>
                    {busy ? "Creating…" : "Create Account"}
                  </AuthSubmitButton>
                </div>
              </form>

              <AuthDivider />

              <GoogleSignInButton
                onCredential={handleGoogleCredential}
                onError={handleGoogleError}
                disabled={busy}
                text="signup_with"
              />
            </>
          )
        ) : (
          <form onSubmit={handleTeamSubmit} className="space-y-3.5">
            <AuthInput
              id="team-reg-name"
              label="Team Name*"
              type="text"
              name="teamName"
              value={formData.teamName}
              onChange={handleTeamChange}
              autoComplete="organization"
              required
              disabled={busy}
              placeholder="Enter workspace name"
            />

            <AuthInput
              id="team-reg-admin-name"
              label="Admin Name*"
              type="text"
              name="adminName"
              value={formData.adminName}
              onChange={handleTeamChange}
              autoComplete="name"
              required
              disabled={busy}
              placeholder="Workspace admin name"
            />

            <AuthInput
              id="team-reg-admin-email"
              label="Admin Email*"
              type="email"
              name="adminEmail"
              value={formData.adminEmail}
              onChange={handleTeamChange}
              autoComplete="email"
              required
              disabled={busy}
              placeholder="admin@example.com"
            />

            <PasswordInput
              id="team-reg-password"
              label="Team Password*"
              name="password"
              value={formData.password}
              onChange={handleTeamChange}
              autoComplete="new-password"
              required
              disabled={busy}
              placeholder="Secure team password"
              showPassword={showPassword}
              onTogglePassword={() => setShowPassword((v) => !v)}
            />

            <div className="pt-1">
              <AuthSubmitButton isLoading={busy}>
                {busy ? "Creating Team…" : "Create Team Workspace"}
              </AuthSubmitButton>
            </div>

            <AuthDivider label="or create with google" />

            <GoogleSignInButton
              onCredential={handleTeamGoogleCredential}
              onError={handleGoogleError}
              disabled={busy}
              text="signup_with"
            />
          </form>
        )}

        <AuthFooter>
          By creating an account, you agree to CodeX workspace terms and privacy policy.
        </AuthFooter>
      </AuthCard>
    </motion.div>
  );
};

export default Register;
