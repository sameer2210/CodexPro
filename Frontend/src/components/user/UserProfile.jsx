import React, { useEffect, useState } from "react";
import { NavLink } from "react-router-dom";
import { toast } from "sonner";
import { ArrowLeft, ShieldAlert } from "lucide-react";
import EmailVerification from "../auth/EmailVerification";
import axiosClient from "../../utils/axiosClient";
import AppShell from "../layout/AppShell";
import Button from "../ui/Button";
import ConfirmModal from "../ui/ConfirmModal";

const UserProfile = () => {
  const [profile, setProfile] = useState(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileError, setProfileError] = useState(null);
  const [updateProfileLoading, setUpdateProfileLoading] = useState(false);
  const [updateProfileError, setUpdateProfileError] = useState(null);
  const [changePasswordLoading, setChangePasswordLoading] = useState(false);
  const [changePasswordError, setChangePasswordError] = useState(null);
  const [deleteProfileLoading, setDeleteProfileLoading] = useState(false);

  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [formData, setFormData] = useState({
    firstName: "",
    lastName: "",
    age: "",
    linkedin: "",
    github: "",
    twitter: "",
    website: "",
    profileImage: null,
    profileImagePreview: null,
  });

  const [showEmailVerification, setShowEmailVerification] = useState(false);

  useEffect(() => {
    if (profile?.emailVerified) {
      setShowEmailVerification(false);
    }
  }, [profile]);
  const [showChangePassword, setShowChangePassword] = useState(false);
  const [emailForVerification, setEmailForVerification] = useState("");
  const [verificationOtp, setVerificationOtp] = useState("");
  const [passwordData, setPasswordData] = useState({
    oldPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [dragActive, setDragActive] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");
  const [validationErrors, setValidationErrors] = useState({});
  const [passwordErrors, setPasswordErrors] = useState({});

  const fetchUserProfile = async () => {
    try {
      setProfileLoading(true);
      const res = await axiosClient.get("/user/getProfile");
      const userObj = res.data.user || res.data;
      setProfile(userObj);
    } catch (err) {
      setProfileError(err.message || "Failed to load profile");
    } finally {
      setProfileLoading(false);
    }
  };

  useEffect(() => {
    fetchUserProfile();
  }, []);

  const [contestHistory, setContestHistory] = useState([]);
  const [contestHistoryLoading, setContestHistoryLoading] = useState(true);

  useEffect(() => {
    const fetchContestHistory = async () => {
      try {
        const response = await axiosClient.get("/contest/user/history");
        setContestHistory(response.data.contestHistory);
      } catch (error) {
        console.error("Error fetching contest history:", error);
      } finally {
        setContestHistoryLoading(false);
      }
    };

    fetchContestHistory();
  }, []);

  useEffect(() => {
    if (profile) {
      setFormData({
        firstName: profile?.firstName || "",
        lastName: profile?.lastName || "",
        age: profile?.age || "",
        linkedin: profile?.socialLinks?.linkedin || "",
        github: profile?.socialLinks?.github || "",
        twitter: profile?.socialLinks?.twitter || "",
        website: profile?.socialLinks?.website || "",
        profileImage: null,
        profileImagePreview: profile?.profileImage || null,
      });
      setEmailForVerification(profile?.emailId || "");
    }
  }, [profile]);

  useEffect(() => {
    if (profile?.emailVerified) {
      setShowEmailVerification(false);
    }
  }, [profile]);

  const validateForm = () => {
    const errors = {};

    if (!formData.firstName.trim()) {
      errors.firstName = "First name is required";
    }

    if (formData.age && (formData.age < 6 || formData.age > 80)) {
      errors.age = "Age must be between 6 and 80";
    }

    const urlRegex = /^https?:\/\/.+/;
    if (formData.linkedin && !urlRegex.test(formData.linkedin)) {
      errors.linkedin =
        "Please enter a valid URL starting with http:// or https://";
    }
    if (formData.github && !urlRegex.test(formData.github)) {
      errors.github =
        "Please enter a valid URL starting with http:// or https://";
    }
    if (formData.twitter && !urlRegex.test(formData.twitter)) {
      errors.twitter =
        "Please enter a valid URL starting with http:// or https://";
    }
    if (formData.website && !urlRegex.test(formData.website)) {
      errors.website =
        "Please enter a valid URL starting with http:// or https://";
    }

    setValidationErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const validatePasswordChange = () => {
    const errors = {};

    if (!passwordData.oldPassword) {
      errors.oldPassword = "Current password is required";
    }

    if (!passwordData.newPassword) {
      errors.newPassword = "New password is required";
    } else if (passwordData.newPassword.length < 6) {
      errors.newPassword = "Password must be at least 6 characters";
    }

    if (passwordData.newPassword !== passwordData.confirmPassword) {
      errors.confirmPassword = "Passwords do not match";
    }

    setPasswordErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleChange = (e) => {
    const { name, value, files } = e.target;
    if (name === "profileImage" && files.length > 0) {
      const file = files[0];
      if (file.size > 5 * 1024 * 1024) {
        setValidationErrors((prev) => ({
          ...prev,
          profileImage: "File size must be less than 5MB",
        }));
        return;
      }
      setFormData((prev) => ({
        ...prev,
        profileImage: file,
        profileImagePreview: URL.createObjectURL(file),
      }));
      setValidationErrors((prev) => ({ ...prev, profileImage: null }));
    } else {
      setFormData((prev) => ({
        ...prev,
        [name]: value,
      }));
      if (validationErrors[name]) {
        setValidationErrors((prev) => ({ ...prev, [name]: null }));
      }
    }
  };

  const handlePasswordChange = (e) => {
    const { name, value } = e.target;
    setPasswordData((prev) => ({
      ...prev,
      [name]: value,
    }));
    if (passwordErrors[name]) {
      setPasswordErrors((prev) => ({ ...prev, [name]: null }));
    }
  };

  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const file = e.dataTransfer.files[0];
      if (file.type.startsWith("image/")) {
        if (file.size > 5 * 1024 * 1024) {
          setValidationErrors((prev) => ({
            ...prev,
            profileImage: "File size must be less than 5MB",
          }));
          return;
        }
        setFormData((prev) => ({
          ...prev,
          profileImage: file,
          profileImagePreview: URL.createObjectURL(file),
        }));
        setValidationErrors((prev) => ({ ...prev, profileImage: null }));
      }
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validateForm()) return;

    try {
      setUpdateProfileLoading(true);
      setUpdateProfileError(null);
      await axiosClient.put("/user/updateProfile", {
        firstName: formData.firstName,
        lastName: formData.lastName,
        age: formData.age,
        socialLinks: {
          linkedin: formData.linkedin,
          github: formData.github,
          twitter: formData.twitter,
          website: formData.website,
        },
      });
      setSuccessMessage("Profile updated successfully! 🎉");
      fetchUserProfile();
      setTimeout(() => setSuccessMessage(""), 5000);
    } catch (err) {
      const msg = err.response?.data?.message || "Failed to update profile";
      setUpdateProfileError(msg);
      toast.error(msg);
    } finally {
      setUpdateProfileLoading(false);
    }
  };

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    if (!validatePasswordChange()) return;

    try {
      setChangePasswordLoading(true);
      setChangePasswordError(null);
      await axiosClient.post("/user/changePassword", {
        oldPassword: passwordData.oldPassword,
        newPassword: passwordData.newPassword,
      });
      toast.success("Password changed successfully! 🎉");
      setPasswordData({
        oldPassword: "",
        newPassword: "",
        confirmPassword: "",
      });
      setShowChangePassword(false);
    } catch (err) {
      const msg = err.response?.data?.message || "Failed to change password";
      setChangePasswordError(msg);
      toast.error(msg);
    } finally {
      setChangePasswordLoading(false);
    }
  };

  const handleRequestVerificationOTP = async () => {
    if (!emailForVerification) {
      toast.error("Email is not available for verification.");
      return;
    }
    try {
      await axiosClient.post("/user/requestEmailVerificationOTP", {
        email: emailForVerification,
      });
      toast.success("Verification OTP sent to your email.");
      setShowEmailVerification(true);
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to send OTP.");
    }
  };

  const handleVerifyEmail = async () => {
    if (!verificationOtp) {
      setValidationErrors((prev) => ({ ...prev, otp: "OTP is required" }));
      return;
    }
    try {
      await axiosClient.post("/user/verifyEmailOTP", {
        email: emailForVerification,
        otp: verificationOtp,
      });
      toast.success("Email verified successfully! 🎉");
      setShowEmailVerification(false);
      fetchUserProfile();
    } catch (err) {
      toast.error(err.response?.data?.message || "Invalid OTP");
    }
  };

  const handleEmailVerified = () => {
    fetchUserProfile();
    setShowEmailVerification(false);
  };

  const handleDeleteAccount = async () => {
    try {
      setDeleteProfileLoading(true);
      await axiosClient.delete("/user/deleteProfile");
      toast.success("Account deleted successfully.");
      localStorage.clear();
      window.location.href = "/";
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to delete account.");
    } finally {
      setDeleteProfileLoading(false);
    }
  };

  if (profileLoading) {
    return (
      <AppShell
        eyebrow="Account"
        title="Profile Settings"
        subtitle="Manage your account settings and preferences"
        maxWidthClass="max-w-5xl"
      >
        <div className="bg-[var(--cx-bg-canvas-muted)] rounded-[20px] p-8 border border-[var(--cx-border-subtle)] flex items-center justify-center gap-3">
          <div className="animate-spin rounded-full h-6 w-6 border-2 border-[var(--cx-border-default)] border-t-[var(--cx-ink-primary)]" />
          <span className="text-[var(--cx-text-secondary)] text-sm font-medium">
            Loading your profile...
          </span>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell
      eyebrow="Account"
      title="Profile Settings"
      subtitle="Manage your account settings and preferences"
      maxWidthClass="max-w-5xl"
      actions={
        <NavLink to="/">
          <Button variant="secondary" size="sm">
            <ArrowLeft className="w-4 h-4 mr-1.5" />
            Back
          </Button>
        </NavLink>
      }
    >
      <div className="codex-profile-surface">

        {/* Success Message */}
        {successMessage && (
          <div className="mb-6 p-4 bg-green-500/20 border border-green-500/30 rounded-xl text-green-400 text-center animate-fadeIn">
            {successMessage}
          </div>
        )}

        {/* Error Message */}
        {profileError && (
          <div className="mb-6 p-4 bg-red-500/20 border border-red-500/30 rounded-xl text-red-400 text-center">
            ⚠️ {profileError}
          </div>
        )}

        <div className="space-y-8">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            {/* Left Column - Profile Image */}
            <div className="lg:col-span-1">
              <div className="bg-[var(--cx-bg-canvas-muted)] rounded-[20px] p-6 border border-[var(--cx-border-subtle)] sticky top-8">
                <h3 className="text-xl font-semibold text-[var(--cx-text-primary)] mb-6 flex items-center">
                  <span className="mr-2">📸</span>
                  Profile Photo
                </h3>

                {/* Profile Image Display */}
                <div className="text-center mb-6">
                  <div className="relative inline-block">
                    <div className="w-32 h-32 rounded-full overflow-hidden bg-gradient-to-br from-orange-400 to-orange-600 p-1 mx-auto shadow-xl">
                      <div className="w-full h-full rounded-full bg-gray-800 flex items-center justify-center overflow-hidden">
                        {formData.profileImagePreview ? (
                          <img
                            src={formData.profileImagePreview}
                            alt="Profile"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span className="text-4xl text-[var(--cx-text-primary)]">
                            {formData.firstName
                              ? formData.firstName.charAt(0).toUpperCase()
                              : "👤"}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="absolute bottom-0 right-0 bg-orange-500 rounded-full p-2 border-2 border-gray-800 shadow-lg">
                      <span className="text-white text-sm">✏️</span>
                    </div>
                  </div>
                </div>

                {/* Drag and Drop Zone */}
                <div
                  className={`border-2 border-dashed rounded-xl p-6 text-center transition-all duration-300 ${
                    dragActive
                      ? "border-orange-400 bg-orange-400/10"
                      : "border-[var(--cx-border-default)] hover:border-orange-400/50 hover:bg-orange-400/5"
                  }`}
                  onDragEnter={handleDrag}
                  onDragLeave={handleDrag}
                  onDragOver={handleDrag}
                  onDrop={handleDrop}
                >
                  <div className="text-[var(--cx-text-muted)] mb-4">
                    <span className="text-3xl block mb-2">📤</span>
                    <p className="text-sm">Drag & drop your photo here</p>
                    <p className="text-xs text-gray-500 mt-1">or</p>
                  </div>
                  <label className="cursor-pointer">
                    <input
                      type="file"
                      name="profileImage"
                      accept="image/*"
                      onChange={handleChange}
                      className="hidden"
                    />
                    <span className="bg-orange-500 hover:bg-orange-600 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors duration-200 inline-block">
                      Choose File
                    </span>
                  </label>
                  <p className="text-xs text-gray-500 mt-2">Max size: 5MB</p>
                </div>

                {/* Image Upload Error */}
                {validationErrors.profileImage && (
                  <div className="mt-3 text-red-400 text-sm text-center">
                    ⚠️ {validationErrors.profileImage}
                  </div>
                )}

                {/* Current Image Info */}
                {profile?.profileImage && (
                  <div className="mt-4 p-3 bg-[var(--cx-bg-canvas)] rounded-lg">
                    <p className="text-xs text-[var(--cx-text-muted)] text-center">
                      Current image will be replaced if you upload a new one
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Right Column - Form */}
            <div className="lg:col-span-2">
              <form onSubmit={handleSubmit} className="space-y-6">
                {/* Personal Information Section */}
                <div className="bg-[var(--cx-bg-canvas-muted)] rounded-[20px] p-6 border border-[var(--cx-border-subtle)]">
                  <h3 className="text-xl font-semibold text-[var(--cx-text-primary)] mb-6 flex items-center">
                    <span className="mr-2">👤</span>
                    Personal Information
                  </h3>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* First Name */}
                    <div>
                      <label className="block text-[var(--cx-text-secondary)] text-sm font-medium mb-2">
                        First Name *
                      </label>
                      <input
                        type="text"
                        name="firstName"
                        value={formData.firstName}
                        onChange={handleChange}
                        className={`w-full px-4 py-3 bg-[var(--cx-bg-canvas)] border rounded-xl text-[var(--cx-text-primary)] placeholder:text-[var(--cx-text-muted)] focus:outline-none focus:ring-2 transition-all duration-200 ${
                          validationErrors.firstName
                            ? "border-red-500 focus:ring-red-500/30"
                            : "border-[var(--cx-border-default)] focus:ring-[var(--cx-border-strong)]/25 focus:border-[var(--cx-border-strong)]"
                        }`}
                        placeholder="Enter your first name"
                      />
                      {validationErrors.firstName && (
                        <p className="mt-2 text-red-400 text-sm">
                          ⚠️ {validationErrors.firstName}
                        </p>
                      )}
                    </div>

                    {/* Last Name */}
                    <div>
                      <label className="block text-[var(--cx-text-secondary)] text-sm font-medium mb-2">
                        Last Name
                      </label>
                      <input
                        type="text"
                        name="lastName"
                        value={formData.lastName}
                        onChange={handleChange}
                        className="w-full px-4 py-3 bg-[var(--cx-bg-canvas)] border border-[var(--cx-border-default)] rounded-xl text-[var(--cx-text-primary)] placeholder:text-[var(--cx-text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--cx-border-strong)]/25 focus:border-[var(--cx-border-strong)] transition-all duration-200"
                        placeholder="Enter your last name"
                      />
                    </div>

                    {/* Age */}
                    <div className="md:col-span-2">
                      <label className="block text-[var(--cx-text-secondary)] text-sm font-medium mb-2">
                        Age
                      </label>
                      <input
                        type="number"
                        name="age"
                        value={formData.age}
                        onChange={handleChange}
                        min="6"
                        max="80"
                        className={`w-full px-4 py-3 bg-[var(--cx-bg-canvas)] border rounded-xl text-[var(--cx-text-primary)] placeholder:text-[var(--cx-text-muted)] focus:outline-none focus:ring-2 transition-all duration-200 ${
                          validationErrors.age
                            ? "border-red-500 focus:ring-red-500/30"
                            : "border-[var(--cx-border-default)] focus:ring-[var(--cx-border-strong)]/25 focus:border-[var(--cx-border-strong)]"
                        }`}
                        placeholder="Enter your age (6-80)"
                      />
                      {validationErrors.age && (
                        <p className="mt-2 text-red-400 text-sm">
                          ⚠️ {validationErrors.age}
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                {/* Social Links Section */}
                <div className="bg-[var(--cx-bg-canvas-muted)] rounded-[20px] p-6 border border-[var(--cx-border-subtle)]">
                  <h3 className="text-xl font-semibold text-[var(--cx-text-primary)] mb-6 flex items-center">
                    <span className="mr-2">🌐</span>
                    Social Links
                  </h3>

                  <div className="space-y-4">
                    {/* LinkedIn */}
                    <div>
                      <label className="block text-[var(--cx-text-secondary)] text-sm font-medium mb-2 flex items-center">
                        <span className="mr-2">💼</span>
                        LinkedIn
                      </label>
                      <input
                        type="url"
                        name="linkedin"
                        value={formData.linkedin}
                        onChange={handleChange}
                        className={`w-full px-4 py-3 bg-[var(--cx-bg-canvas)] border rounded-xl text-[var(--cx-text-primary)] placeholder:text-[var(--cx-text-muted)] focus:outline-none focus:ring-2 transition-all duration-200 ${
                          validationErrors.linkedin
                            ? "border-red-500 focus:ring-red-500/30"
                            : "border-[var(--cx-border-default)] focus:ring-[var(--cx-border-strong)]/25 focus:border-[var(--cx-border-strong)]"
                        }`}
                        placeholder="https://linkedin.com/in/yourprofile"
                      />
                      {validationErrors.linkedin && (
                        <p className="mt-2 text-red-400 text-sm">
                          ⚠️ {validationErrors.linkedin}
                        </p>
                      )}
                    </div>

                    {/* GitHub */}
                    <div>
                      <label className="block text-[var(--cx-text-secondary)] text-sm font-medium mb-2 flex items-center">
                        <span className="mr-2">🐙</span>
                        GitHub
                      </label>
                      <input
                        type="url"
                        name="github"
                        value={formData.github}
                        onChange={handleChange}
                        className={`w-full px-4 py-3 bg-[var(--cx-bg-canvas)] border rounded-xl text-[var(--cx-text-primary)] placeholder:text-[var(--cx-text-muted)] focus:outline-none focus:ring-2 transition-all duration-200 ${
                          validationErrors.github
                            ? "border-red-500 focus:ring-red-500/30"
                            : "border-[var(--cx-border-default)] focus:ring-[var(--cx-border-strong)]/25 focus:border-[var(--cx-border-strong)]"
                        }`}
                        placeholder="https://github.com/yourusername"
                      />
                      {validationErrors.github && (
                        <p className="mt-2 text-red-400 text-sm">
                          ⚠️ {validationErrors.github}
                        </p>
                      )}
                    </div>

                    {/* Twitter */}
                    <div>
                      <label className="block text-[var(--cx-text-secondary)] text-sm font-medium mb-2 flex items-center">
                        <span className="mr-2">🐦</span>
                        Twitter
                      </label>
                      <input
                        type="url"
                        name="twitter"
                        value={formData.twitter}
                        onChange={handleChange}
                        className={`w-full px-4 py-3 bg-[var(--cx-bg-canvas)] border rounded-xl text-[var(--cx-text-primary)] placeholder:text-[var(--cx-text-muted)] focus:outline-none focus:ring-2 transition-all duration-200 ${
                          validationErrors.twitter
                            ? "border-red-500 focus:ring-red-500/30"
                            : "border-[var(--cx-border-default)] focus:ring-[var(--cx-border-strong)]/25 focus:border-[var(--cx-border-strong)]"
                        }`}
                        placeholder="https://twitter.com/yourusername"
                      />
                      {validationErrors.twitter && (
                        <p className="mt-2 text-red-400 text-sm">
                          ⚠️ {validationErrors.twitter}
                        </p>
                      )}
                    </div>

                    {/* Website */}
                    <div>
                      <label className="block text-[var(--cx-text-secondary)] text-sm font-medium mb-2 flex items-center">
                        <span className="mr-2">🌐</span>
                        Website
                      </label>
                      <input
                        type="url"
                        name="website"
                        value={formData.website}
                        onChange={handleChange}
                        className={`w-full px-4 py-3 bg-[var(--cx-bg-canvas)] border rounded-xl text-[var(--cx-text-primary)] placeholder:text-[var(--cx-text-muted)] focus:outline-none focus:ring-2 transition-all duration-200 ${
                          validationErrors.website
                            ? "border-red-500 focus:ring-red-500/30"
                            : "border-[var(--cx-border-default)] focus:ring-[var(--cx-border-strong)]/25 focus:border-[var(--cx-border-strong)]"
                        }`}
                        placeholder="https://yourwebsite.com"
                      />
                      {validationErrors.website && (
                        <p className="mt-2 text-red-400 text-sm">
                          ⚠️ {validationErrors.website}
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                {/* Update Profile Error */}
                {updateProfileError && (
                  <div className="p-4 bg-red-500/20 border border-red-500/30 rounded-xl text-red-400 text-center">
                    ⚠️ {updateProfileError}
                  </div>
                )}

                {/* Submit Button */}
                <div className="flex justify-end pt-6">
                  <button
                    type="submit"
                    disabled={updateProfileLoading}
                    className={`px-8 py-3 rounded-xl font-semibold text-white transition-all duration-200 transform hover:scale-105 focus:outline-none focus:ring-4 focus:ring-orange-500/30 ${
                      updateProfileLoading
                        ? "bg-gray-600 cursor-not-allowed"
                        : "bg-gradient-to-r from-orange-500 to-orange-600 hover:from-orange-600 hover:to-orange-700 shadow-lg hover:shadow-xl"
                    }`}
                  >
                    {updateProfileLoading ? (
                      <div className="flex items-center space-x-2">
                        <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white"></div>
                        <span>Updating...</span>
                      </div>
                    ) : (
                      <div className="flex items-center space-x-2">
                        <span>💾</span>
                        <span>Update Profile</span>
                      </div>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>

          {/* Email Verification Section */}
          <div className="bg-[var(--cx-bg-canvas-muted)] rounded-[20px] p-6 border border-[var(--cx-border-subtle)]">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-xl font-semibold text-[var(--cx-text-primary)] flex items-center">
                <span className="mr-2">✉️</span>
                Email Verification
              </h3>
              {profile?.emailVerified ? (
                <span className="px-3 py-1 bg-green-500/20 text-green-400 text-sm rounded-full flex items-center">
                  <span className="mr-1">✓</span> Verified
                </span>
              ) : (
                <button
                  onClick={() =>
                    setShowEmailVerification(!showEmailVerification)
                  }
                  className="px-3 py-1 bg-orange-500/20 text-[var(--cx-text-primary)] text-sm rounded-full hover:bg-orange-500/30 transition-colors"
                >
                  {showEmailVerification ? "Hide" : "Verify Email"}
                </button>
              )}
            </div>

            {!profile?.emailVerified && showEmailVerification && (
              <EmailVerification
                email={emailForVerification}
                onVerified={handleEmailVerified}
              />
            )}
          </div>

          {/* Change Password Section */}
          <div className="bg-[var(--cx-bg-canvas-muted)] rounded-[20px] p-6 border border-[var(--cx-border-subtle)]">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-xl font-semibold text-[var(--cx-text-primary)] flex items-center">
                <span className="mr-2">🔒</span>
                Change Password
              </h3>
              <button
                onClick={() => setShowChangePassword(!showChangePassword)}
                className="px-3 py-1 bg-orange-500/20 text-[var(--cx-text-primary)] text-sm rounded-full hover:bg-orange-500/30 transition-colors"
              >
                {showChangePassword ? "Hide" : "Change Password"}
              </button>
            </div>

            {showChangePassword && (
              <form onSubmit={handlePasswordSubmit} className="mt-4 space-y-4">
                {changePasswordError && (
                  <div className="p-3 bg-red-500/20 border border-red-500/30 rounded-xl text-red-400 text-sm">
                    ⚠️ {changePasswordError}
                  </div>
                )}

                <div>
                  <label className="block text-[var(--cx-text-secondary)] text-sm font-medium mb-2">
                    Current Password
                  </label>
                  <input
                    type="password"
                    name="oldPassword"
                    value={passwordData.oldPassword}
                    onChange={handlePasswordChange}
                    className={`w-full px-4 py-3 bg-[var(--cx-bg-canvas)] border rounded-xl text-[var(--cx-text-primary)] placeholder:text-[var(--cx-text-muted)] focus:outline-none focus:ring-2 transition-all duration-200 ${
                      passwordErrors.oldPassword
                        ? "border-red-500 focus:ring-red-500/30"
                        : "border-[var(--cx-border-default)] focus:ring-[var(--cx-border-strong)]/25 focus:border-[var(--cx-border-strong)]"
                    }`}
                    placeholder="Enter your current password"
                  />
                  {passwordErrors.oldPassword && (
                    <p className="mt-2 text-red-400 text-sm">
                      ⚠️ {passwordErrors.oldPassword}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-[var(--cx-text-secondary)] text-sm font-medium mb-2">
                    New Password
                  </label>
                  <input
                    type="password"
                    name="newPassword"
                    value={passwordData.newPassword}
                    onChange={handlePasswordChange}
                    className={`w-full px-4 py-3 bg-[var(--cx-bg-canvas)] border rounded-xl text-[var(--cx-text-primary)] placeholder:text-[var(--cx-text-muted)] focus:outline-none focus:ring-2 transition-all duration-200 ${
                      passwordErrors.newPassword
                        ? "border-red-500 focus:ring-red-500/30"
                        : "border-[var(--cx-border-default)] focus:ring-[var(--cx-border-strong)]/25 focus:border-[var(--cx-border-strong)]"
                    }`}
                    placeholder="Enter new password (min 6 characters)"
                  />
                  {passwordErrors.newPassword && (
                    <p className="mt-2 text-red-400 text-sm">
                      ⚠️ {passwordErrors.newPassword}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-[var(--cx-text-secondary)] text-sm font-medium mb-2">
                    Confirm New Password
                  </label>
                  <input
                    type="password"
                    name="confirmPassword"
                    value={passwordData.confirmPassword}
                    onChange={handlePasswordChange}
                    className={`w-full px-4 py-3 bg-[var(--cx-bg-canvas)] border rounded-xl text-[var(--cx-text-primary)] placeholder:text-[var(--cx-text-muted)] focus:outline-none focus:ring-2 transition-all duration-200 ${
                      passwordErrors.confirmPassword
                        ? "border-red-500 focus:ring-red-500/30"
                        : "border-[var(--cx-border-default)] focus:ring-[var(--cx-border-strong)]/25 focus:border-[var(--cx-border-strong)]"
                    }`}
                    placeholder="Confirm your new password"
                  />
                  {passwordErrors.confirmPassword && (
                    <p className="mt-2 text-red-400 text-sm">
                      ⚠️ {passwordErrors.confirmPassword}
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={changePasswordLoading}
                  className={`w-full px-4 py-3 rounded-xl font-medium text-white transition-all ${
                    changePasswordLoading
                      ? "bg-gray-600 cursor-not-allowed"
                      : "bg-orange-500 hover:bg-orange-600"
                  }`}
                >
                  {changePasswordLoading ? (
                    <div className="flex items-center justify-center space-x-2">
                      <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white"></div>
                      <span>Updating...</span>
                    </div>
                  ) : (
                    "Change Password"
                  )}
                </button>
              </form>
            )}
          </div>

          {/* Delete Account Section */}
          <div className="bg-gradient-to-br from-red-900/50 to-red-800/50 rounded-2xl p-6 border border-red-500/50 shadow-2xl">
            <h3 className="text-xl font-semibold text-red-400 mb-4 flex items-center">
              <ShieldAlert className="mr-2" />
              Delete Account
            </h3>
            <p className="text-[var(--cx-text-muted)] mb-4">
              Permanently delete your account and all associated data. This
              action cannot be undone.
            </p>
            <button
              onClick={() => setShowDeleteModal(true)}
              className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white font-semibold rounded-lg transition-colors"
            >
              Delete My Account
            </button>
          </div>

          {/* Profile Preview Section */}
          {(formData.firstName ||
            formData.lastName ||
            Object.values(formData).some(
              (val) => typeof val === "string" && val.startsWith("http"),
            )) && (
            <div className="bg-[var(--cx-bg-canvas-muted)] rounded-[20px] p-6 border border-[var(--cx-border-subtle)]">
              <h3 className="text-xl font-semibold text-[var(--cx-text-primary)] mb-6 flex items-center">
                <span className="mr-2">👁️</span>
                Profile Preview
              </h3>

              <div className="flex flex-col md:flex-row items-center md:items-start space-y-4 md:space-y-0 md:space-x-6">
                {/* Preview Image */}
                <div className="flex-shrink-0">
                  <div className="w-20 h-20 rounded-full overflow-hidden bg-gradient-to-br from-orange-400 to-orange-600 p-1 shadow-lg">
                    <div className="w-full h-full rounded-full bg-gray-800 flex items-center justify-center overflow-hidden">
                      {formData.profileImagePreview ? (
                        <img
                          src={formData.profileImagePreview}
                          alt="Profile Preview"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-2xl text-[var(--cx-text-primary)]">
                          {formData.firstName
                            ? formData.firstName.charAt(0).toUpperCase()
                            : "👤"}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Preview Info */}
                <div className="flex-1 text-center md:text-left">
                  <h4 className="text-lg font-semibold text-[var(--cx-text-primary)] mb-2">
                    {formData.firstName} {formData.lastName}
                    {formData.age && (
                      <span className="text-[var(--cx-text-muted)] text-sm ml-2">
                        ({formData.age} years old)
                      </span>
                    )}
                  </h4>

                  {/* Email Verification Status */}
                  <div className="mb-3">
                    <span
                      className={`text-sm ${
                        profile?.emailVerified
                          ? "text-green-400"
                          : "text-yellow-400"
                      }`}
                    >
                      {profile?.emailVerified ? (
                        <span className="flex items-center">
                          <span className="mr-1">✓</span> Verified Email:{" "}
                          {profile?.emailId}
                        </span>
                      ) : (
                        <span className="flex items-center">
                          <span className="mr-1">⚠️</span> Email not verified:{" "}
                          {profile?.emailId}
                        </span>
                      )}
                    </span>
                  </div>

                  {/* Social Links Preview */}
                  <div className="flex flex-wrap justify-center md:justify-start gap-3 mt-3">
                    {formData.linkedin && (
                      <a
                        href={formData.linkedin}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center space-x-1 px-3 py-1 bg-blue-600/20 border border-blue-600/30 rounded-full text-blue-400 text-sm hover:bg-blue-600/30 transition-colors duration-200"
                      >
                        <span>💼</span>
                        <span>LinkedIn</span>
                      </a>
                    )}
                    {formData.github && (
                      <a
                        href={formData.github}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center space-x-1 px-3 py-1 bg-gray-600/20 border border-[var(--cx-border-default)]/30 rounded-full text-[var(--cx-text-muted)] text-sm hover:bg-gray-600/30 transition-colors duration-200"
                      >
                        <span>🐙</span>
                        <span>GitHub</span>
                      </a>
                    )}
                    {formData.twitter && (
                      <a
                        href={formData.twitter}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center space-x-1 px-3 py-1 bg-blue-400/20 border border-blue-400/30 rounded-full text-blue-400 text-sm hover:bg-blue-400/30 transition-colors duration-200"
                      >
                        <span>🐦</span>
                        <span>Twitter</span>
                      </a>
                    )}
                    {formData.website && (
                      <a
                        href={formData.website}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center space-x-1 px-3 py-1 bg-green-600/20 border border-green-600/30 rounded-full text-green-400 text-sm hover:bg-green-600/30 transition-colors duration-200"
                      >
                        <span>🌐</span>
                        <span>Website</span>
                      </a>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Contest Stats Section */}
          <div className="bg-[var(--cx-bg-canvas-muted)] rounded-[20px] p-6 border border-[var(--cx-border-subtle)]">
            <h3 className="text-xl font-semibold text-[var(--cx-text-primary)] mb-6 flex items-center">
              <span className="mr-2">🏆</span>
              Contest Stats
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="bg-[var(--cx-bg-canvas)] p-4 rounded-xl flex items-center">
                <div className="p-3 bg-orange-500/20 rounded-full mr-4">
                  <span className="text-2xl">🔥</span>
                </div>
                <div>
                  <div className="text-[var(--cx-text-muted)] text-sm">Contest Streak</div>
                  <div className="text-[var(--cx-text-primary)] text-2xl font-bold">
                    {profile?.streak || 0}
                  </div>
                </div>
              </div>
              <div className="bg-[var(--cx-bg-canvas)] p-4 rounded-xl flex items-center">
                <div className="p-3 bg-green-500/20 rounded-full mr-4">
                  <span className="text-2xl">🏅</span>
                </div>
                <div>
                  <div className="text-[var(--cx-text-muted)] text-sm">
                    Contests Completed
                  </div>
                  <div className="text-[var(--cx-text-primary)] text-2xl font-bold">
                    {profile?.contestsCompleted?.length || 0}
                  </div>
                </div>
              </div>
            </div>
            <div className="mt-6">
              <h4 className="text-lg font-semibold text-[var(--cx-text-primary)] mb-4">
                Contest History
              </h4>
              {contestHistoryLoading ? (
                <div className="flex justify-center">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-orange-500"></div>
                </div>
              ) : contestHistory.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left text-[var(--cx-text-muted)]">
                    <thead className="text-xs text-[var(--cx-text-muted)] uppercase bg-[var(--cx-bg-canvas)]">
                      <tr>
                        <th scope="col" className="px-6 py-3">
                          Contest
                        </th>
                        <th scope="col" className="px-6 py-3">
                          Rank
                        </th>
                        <th scope="col" className="px-6 py-3">
                          Score
                        </th>
                        <th scope="col" className="px-6 py-3">
                          Problems Solved
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {contestHistory.map((contest) => (
                        <tr
                          key={contest.contestId}
                          className="bg-gray-800/50 border-b border-gray-700"
                        >
                          <th
                            scope="row"
                            className="px-6 py-4 font-medium text-[var(--cx-text-primary)] whitespace-nowrap"
                          >
                            {contest.name}
                          </th>
                          <td className="px-6 py-4">{contest.rank}</td>
                          <td className="px-6 py-4">{contest.score}</td>
                          <td className="px-6 py-4">
                            {contest.problemsSolved}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-gray-500">No contest history yet.</p>
              )}
            </div>
          </div>
        </div>
      </div>
      <ConfirmModal
        isOpen={showDeleteModal}
        onClose={() => setShowDeleteModal(false)}
        onConfirm={handleDeleteAccount}
        title="Are you sure?"
        description="This action is irreversible. All your data, including submissions and profile information, will be permanently deleted."
        confirmLabel="Delete Account"
        cancelLabel="Cancel"
        isLoading={deleteProfileLoading}
        danger
      />
    </AppShell>
  );
};

export default UserProfile;
