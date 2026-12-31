import React, { useState, useEffect } from "react";
import {
  Check,
  Star,
  Zap,
  Brain,
  Code,
  Users,
  Shield,
  Sparkles,
  ArrowRight,
  CheckCircle,
  Crown,
  Gift,
  Home,
  ArrowLeft,
} from "lucide-react";
import { useSelector, useDispatch } from "react-redux";
import axiosClient from "../../utils/axiosClient";
import { useNavigate } from "react-router-dom";
import { NavLink } from "react-router-dom";
import Success from "../contest/Success";
import AppShell from "../layout/AppShell";
import Badge from "../ui/Badge";
import Button from "../ui/Button";
import Card from "../ui/Card";

const Premium = () => {
  const [isLoading, setIsLoading] = useState(null);
  const [hoveredPlan, setHoveredPlan] = useState(null);
  const [razorpayLoaded, setRazorpayLoaded] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [purchasedPlan, setPurchasedPlan] = useState(null);
  const [redirectCount, setRedirectCount] = useState(5);
  const { user } = useSelector((state) => state.auth);
  const navigate = useNavigate();
  const dispatch = useDispatch();

  const plans = [
    {
      id: "starter",
      name: "Starter",
      price: 199,
      originalPrice: 299,
      icon: <Code className="w-8 h-8" />,
      popular: false,
      color: "from-blue-500 to-cyan-500",
      features: [
        "AI Code Assistant",
        "Basic Interview Prep",
        "10 Practice Problems/month",
        "Community Access",
        "Basic Analytics",
        "Email Support",
      ],
    },
    {
      id: "pro",
      name: "Professional",
      price: 499,
      originalPrice: 799,
      icon: <Brain className="w-8 h-8" />,
      popular: true,
      color: "from-purple-500 to-pink-500",
      features: [
        "Advanced AI Interview Coach",
        "Unlimited Practice Problems",
        "Real-time Code Review",
        "Mock Interview Sessions",
        "Advanced Analytics Dashboard",
        "Priority Support",
        "Custom Learning Path",
        "API Access",
      ],
    },
    {
      id: "ultimate",
      name: "Ultimate",
      price: 799,
      originalPrice: 1199,
      icon: <Sparkles className="w-8 h-8" />,
      popular: false,
      color: "from-orange-500 to-red-500",
      features: [
        "Everything in Professional",
        "Personal AI Mentor",
        "1-on-1 Expert Sessions",
        "Company-specific Prep",
        "Advanced System Design",
        "White-label Solutions",
        "Custom Integrations",
        "Dedicated Account Manager",
      ],
    },
  ];

  useEffect(() => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => setRazorpayLoaded(true);
    script.onerror = () => {
      setRazorpayLoaded(false);
      alert("Failed to load payment gateway. Please refresh the page.");
    };
    document.body.appendChild(script);
    return () => document.body.removeChild(script);
  }, []);

  // Countdown and redirect effect
  useEffect(() => {
    if (showSuccess) {
      const timer = setInterval(() => {
        setRedirectCount((prev) => {
          if (prev <= 1) {
            clearInterval(timer);
            navigate("/");
            return 0;
          }
          return prev - 1;
        });
      }, 1000);

      return () => clearInterval(timer);
    }
  }, [showSuccess, navigate]);

  const handlePlanSelect = async (planId) => {
    if (!razorpayLoaded) {
      alert("Payment gateway not loaded. Please refresh the page.");
      return;
    }

    if (!user?._id) {
      alert("Please login first.");
      return;
    }

    setIsLoading(planId);

    try {
      const razorpayKey = import.meta.env.VITE_RAZORPAY_KEY;

      if (!razorpayKey) {
        alert("❌ Razorpay key not configured. Please contact support.");
        setIsLoading(null);
        return;
      }

      console.log("Razorpay Key:", razorpayKey);

      const { data: order } = await axiosClient.post("/payments/create-order", {
        plan: planId,
      });

      console.log("Order created:", order);

      const options = {
        key: razorpayKey,
        amount: order.amount,
        currency: order.currency || "INR",
        name: "The CodeWay Premium",
        description: `${planId.charAt(0).toUpperCase() + planId.slice(1)} Plan`,
        order_id: order.id,
        handler: async (response) => {
          console.log("Payment response:", response);
          try {
            const verifyResponse = await axiosClient.post("/payments/verify", {
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
              plan: planId,
              userId: user._id,
            });

            console.log("Verification response:", verifyResponse.data);

            if (verifyResponse.data.success) {
              const selectedPlan = plans.find((plan) => plan.id === planId);
              console.log("Selected plan:", selectedPlan);

              if (selectedPlan) {
                setPurchasedPlan(selectedPlan);
                setShowSuccess(true);
              } else {
                console.error("Plan not found:", planId);
                alert("⚠️ Plan configuration error. Please contact support.");
              }
            } else {
              alert(
                "⚠️ Payment verified but activation failed. Please contact support.",
              );
            }
          } catch (error) {
            console.error("Verification error:", error);
            alert(
              `❌ Payment verification failed: ${
                error.response?.data?.message || error.message
              }`,
            );
          }
          setIsLoading(null);
        },
        prefill: {
          name: user?.firstName || "CodeWay User",
          email: user?.emailId || "test@example.com",
          contact: user?.phoneNumber || "",
        },
        theme: {
          color: "#ff6b35",
        },
        modal: {
          ondismiss: () => {
            console.log("Payment modal dismissed");
            setIsLoading(null);
          },
        },
        retry: {
          enabled: true,
          max_count: 3,
        },
        timeout: 300,
      };

      const rzp = new window.Razorpay(options);

      rzp.on("payment.failed", (response) => {
        console.error("Payment failed:", response.error);
        const errorMessage =
          response.error?.description ||
          response.error?.reason ||
          "Unknown error";
        alert(`❌ Payment failed: ${errorMessage}`);
        setIsLoading(null);
      });

      rzp.open();
    } catch (error) {
      console.error("Payment initiation error:", error);
      const errorMessage =
        error.response?.data?.message || error.message || "Unknown error";
      alert(`❌ Payment could not be started: ${errorMessage}`);
      setIsLoading(null);
    }
  };

  const handleGoHome = () => {
    navigate("/");
  };

  const handleBuyTokens = async () => {
    if (!razorpayLoaded) {
      alert("Payment gateway not loaded. Please refresh the page.");
      return;
    }
    if (!user?._id) {
      alert("Please login first.");
      return;
    }
    setIsLoading("buy_tokens");
    try {
      const razorpayKey = import.meta.env.VITE_RAZORPAY_KEY;
      if (!razorpayKey) {
        alert("❌ Razorpay key not configured. Please contact support.");
        setIsLoading(null);
        return;
      }
      const { data: order } = await axiosClient.post("/payments/create-order", {
        plan: "buy_tokens",
      });
      const options = {
        key: razorpayKey,
        amount: order.amount,
        currency: order.currency || "INR",
        name: "CodeWay Premium",
        description: "Buy More Tokens",
        order_id: order.id,
        handler: async (response) => {
          try {
            const verifyResponse = await axiosClient.post("/payments/verify", {
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
              plan: "buy_tokens",
              userId: user._id,
            });
            if (verifyResponse.data.success) {
              setPurchasedPlan({ name: "Tokens" });
              setShowSuccess(true);
            } else {
              alert(
                "⚠️ Payment verified but activation failed. Please contact support.",
              );
            }
          } catch (error) {
            console.error("Verification error:", error);
            alert(
              `❌ Payment verification failed: ${
                error.response?.data?.message || error.message
              }`,
            );
          }
          setIsLoading(null);
        },
        prefill: {
          name: user?.firstName || "CodeWay User",
          email: user?.emailId || "test@example.com",
          contact: user?.phoneNumber || "",
        },
        theme: {
          color: "#ff6b35",
        },
        modal: {
          ondismiss: () => {
            setIsLoading(null);
          },
        },
        retry: {
          enabled: true,
          max_count: 3,
        },
        timeout: 300,
      };
      const rzp = new window.Razorpay(options);
      rzp.on("payment.failed", (response) => {
        console.error("Payment failed:", response.error);
        const errorMessage =
          response.error?.description ||
          response.error?.reason ||
          "Unknown error";
        alert(`❌ Payment failed: ${errorMessage}`);
        setIsLoading(null);
      });
      rzp.open();
    } catch (error) {
      console.error("Payment initiation error:", error);
      const errorMessage =
        error.response?.data?.message || error.message || "Unknown error";
      alert(`❌ Payment could not be started: ${errorMessage}`);
      setIsLoading(null);
    }
  };

  if (showSuccess && purchasedPlan) {
    return (
      <Success
        showSuccess={showSuccess}
        purchasedPlan={purchasedPlan}
        redirectCount={redirectCount}
        handleGoHome={handleGoHome}
      />
    );
  }

  const planSurfaceByIndex = [
    {
      iconBg: "bg-[var(--cx-accent-sky-soft)] text-[#0E0E10]",
      badgeVariant: "sky",
    },
    {
      iconBg: "bg-[var(--cx-accent-lime)] text-[#0E0E10]",
      badgeVariant: "lime",
    },
    {
      iconBg: "bg-[var(--cx-accent-amber)] text-[#0E0E10]",
      badgeVariant: "amber",
    },
  ];

  return (
    <AppShell
      eyebrow="Membership"
      title="Choose Your Plan"
      subtitle="Unlock AI-powered coding, interview prep, and mentorship."
      maxWidthClass="max-w-6xl"
      actions={
        <NavLink to="/">
          <Button variant="secondary" size="sm">
            <ArrowLeft className="w-4 h-4 mr-1.5" />
            Back to Home
          </Button>
        </NavLink>
      }
    >
      <div className="space-y-8">
        {user?.isPremium && (
          <Card variant="sky" className="max-w-2xl mx-auto p-6 sm:p-8 text-center">
            <Badge variant="lime" className="mb-3">
              Active Premium Member
            </Badge>
            <h2 className="text-2xl font-bold text-[var(--cx-text-primary)] mb-2">
              You are a Premium User!
            </h2>
            <p className="text-sm text-[var(--cx-text-secondary)] mb-6">
              You can now purchase more tokens to continue using our AI
              features.
            </p>
            <Button
              variant="primary"
              size="lg"
              onClick={handleBuyTokens}
              disabled={isLoading === "buy_tokens" || !razorpayLoaded}
              className="w-full"
            >
              {isLoading === "buy_tokens" ? (
                <>
                  <div className="w-4 h-4 border-2 border-current/30 border-t-current rounded-full animate-spin mr-2" />
                  Processing...
                </>
              ) : (
                <>
                  Buy More Tokens
                  <ArrowRight className="w-4 h-4 ml-2" />
                </>
              )}
            </Button>
          </Card>
        )}

        <div className="grid md:grid-cols-3 gap-6">
          {plans.map((plan, index) => {
            const tone = planSurfaceByIndex[index % planSurfaceByIndex.length];
            const isHovered = hoveredPlan === plan.id;
            return (
              <div
                key={plan.id}
                className="relative"
                onMouseEnter={() => setHoveredPlan(plan.id)}
                onMouseLeave={() => setHoveredPlan(null)}
              >
                {plan.popular && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 z-10">
                    <Badge variant="lime" className="inline-flex items-center gap-1.5 shadow-sm">
                      <Star className="w-3.5 h-3.5" />
                      Most Popular
                    </Badge>
                  </div>
                )}
                <Card
                  className={`p-6 sm:p-8 h-full flex flex-col justify-between transition-all duration-200 ${
                    plan.popular
                      ? "border-[var(--cx-border-strong)] bg-[var(--cx-bg-canvas)] shadow-[var(--cx-shadow-md)]"
                      : ""
                  } ${
                    isHovered ? "-translate-y-0.5 shadow-[var(--cx-shadow-md)]" : ""
                  }`}
                >
                  <div>
                    <div
                      className={`inline-flex items-center justify-center w-12 h-12 rounded-[14px] ${tone.iconBg} mb-5`}
                    >
                      {plan.icon}
                    </div>
                    <h3 className="text-xl font-bold text-[var(--cx-text-primary)] mb-2">
                      {plan.name}
                    </h3>
                    <div className="mb-6">
                      <div className="flex items-end gap-1.5 mb-2">
                        <span className="text-3xl sm:text-4xl font-bold text-[var(--cx-text-primary)] tabular-nums">
                          ₹{plan.price}
                        </span>
                        <span className="text-[var(--cx-text-muted)] text-sm pb-1">
                          /month
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm text-[var(--cx-text-muted)] line-through tabular-nums">
                          ₹{plan.originalPrice}
                        </span>
                        <Badge variant={tone.badgeVariant}>
                          Save{" "}
                          {Math.round(
                            (1 - plan.price / plan.originalPrice) * 100,
                          )}
                          %
                        </Badge>
                      </div>
                    </div>
                    <ul className="space-y-2.5 mb-8">
                      {plan.features.map((feature, idx) => (
                        <li key={idx} className="flex items-start gap-2.5 text-sm">
                          <Check className="w-4 h-4 text-[var(--cx-status-success)] mt-0.5 flex-shrink-0" />
                          <span className="text-[var(--cx-text-secondary)]">
                            {feature}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <Button
                    variant={plan.popular ? "primary" : "secondary"}
                    size="lg"
                    onClick={() => handlePlanSelect(plan.id)}
                    disabled={isLoading === plan.id || !razorpayLoaded}
                    className="w-full"
                  >
                    {isLoading === plan.id ? (
                      <>
                        <div className="w-4 h-4 border-2 border-current/30 border-t-current rounded-full animate-spin mr-2" />
                        Processing...
                      </>
                    ) : (
                      <>
                        Choose {plan.name}
                        <ArrowRight className="w-4 h-4 ml-2" />
                      </>
                    )}
                  </Button>
                </Card>
              </div>
            );
          })}
        </div>
      </div>
    </AppShell>
  );
};

export default Premium;
