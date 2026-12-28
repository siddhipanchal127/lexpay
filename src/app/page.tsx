
"use client";

import { FormEvent, useEffect, useState } from "react";

type Customer = {
  id: number;
  full_name: string;
  email: string;
};

type Tab = "Overview" | "Invoices" | "Payment History" | "Support";

type Payment = {
  payment_record_id: number;
  razorpay_payment_id: string | null;
  payment_status: string;
  amount_paise: number | string;
  payment_date: string;
  razorpay_order_id: string | null;
  order_status: string;
  invoice_number: string;
  invoice_description: string;
  currency: string;
};

type PaymentHistoryResponse = {
  payments: Payment[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};

type Invoice = {
  invoice_id: number;
  invoice_number: string;
  description: string;
  amount_paise: number | string;
  currency: string;
  status: string;
  created_at: string;
};

type InvoiceResponse = {
  status: string;
  invoices: Invoice[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};
type SupportTicket = {
  id: number;
  subject: string;
  message: string;
  status: "open" | "in_progress" | "resolved" | "closed";
  created_at: string;
  updated_at: string;
};

type SupportResponse = {
  status: string;
  tickets: SupportTicket[];
};
export default function Home() {
  const [customer, setCustomer] = useState<Customer | null>(null);

  const [authState, setAuthState] = useState<
    "checking" | "guest" | "authenticated"
  >("checking");

  const [activeTab, setActiveTab] = useState<Tab>("Overview");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [logoutLoading, setLogoutLoading] = useState(false);

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Payment history state
  const [payments, setPayments] = useState<Payment[]>([]);
  const [paymentPage, setPaymentPage] = useState(1);
  const [paymentTotalPages, setPaymentTotalPages] = useState(0);
  const [paymentTotal, setPaymentTotal] = useState(0);
  const [paymentLoading, setPaymentLoading] = useState(false);
  const [paymentError, setPaymentError] = useState("");
  const [paymentRefresh, setPaymentRefresh] = useState(0);
  // Invoice list state
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [invoicePage, setInvoicePage] = useState(1);
  const [invoiceTotalPages, setInvoiceTotalPages] = useState(0);
  const [invoiceTotal, setInvoiceTotal] = useState(0);
  const [invoiceLoading, setInvoiceLoading] = useState(false);
  const [invoiceError, setInvoiceError] = useState("");
  const [invoiceRefresh, setInvoiceRefresh] = useState(0);
  // Customer support state
  const [supportTickets, setSupportTickets] = useState<SupportTicket[]>([]);
  const [supportSubject, setSupportSubject] = useState("");
  const [supportMessage, setSupportMessage] = useState("");
  const [supportLoading, setSupportLoading] = useState(false);
  const [supportSubmitting, setSupportSubmitting] = useState(false);
  const [supportError, setSupportError] = useState("");
  const [supportNotice, setSupportNotice] = useState("");
  const [supportRefresh, setSupportRefresh] = useState(0);

  // Load support tickets belonging to the authenticated customer
  useEffect(() => {
    if (activeTab !== "Support" || authState !== "authenticated") return;

    let cancelled = false;

    async function loadSupportTickets() {
      setSupportLoading(true);
      setSupportError("");

      try {
        const response = await fetch("/api/support", {
          method: "GET",
          cache: "no-store",
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || "Unable to load support requests.");
        }

        const result = data as SupportResponse;

        if (!cancelled) {
          setSupportTickets(result.tickets ?? []);
        }
      } catch (error) {
        if (!cancelled) {
          setSupportError(
            error instanceof Error
              ? error.message
              : "Unable to load support requests."
          );
        }
      } finally {
        if (!cancelled) {
          setSupportLoading(false);
        }
      }
    }

    void loadSupportTickets();

    return () => {
      cancelled = true;
    };
  }, [activeTab, authState, supportRefresh]);

  async function handleSupportSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (supportSubmitting) return;

    setSupportSubmitting(true);
    setSupportError("");
    setSupportNotice("");

    try {
      const response = await fetch("/api/support", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subject: supportSubject,
          message: supportMessage,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to submit support request.");
      }

      setSupportSubject("");
      setSupportMessage("");
      setSupportNotice("Your support request has been submitted.");
      setSupportRefresh((value) => value + 1);
    } catch (error) {
      setSupportError(
        error instanceof Error
          ? error.message
          : "Unable to submit support request."
      );
    } finally {
      setSupportSubmitting(false);
    }
  }
  // Verify customer session
  async function loadCustomer() {
    try {
      const response = await fetch("/api/auth/me", {
        method: "GET",
        cache: "no-store",
      });

      if (!response.ok) {
        setCustomer(null);
        setAuthState("guest");
        return;
      }

      const data = await response.json();

      if (!data.customer) {
        setCustomer(null);
        setAuthState("guest");
        return;
      }

      setCustomer(data.customer);
      setAuthState("authenticated");
    } catch {
      setCustomer(null);
      setAuthState("guest");
      setError(
        "Unable to connect. Please check your connection and try again."
      );
    }
  }

  useEffect(() => {
    let active = true;

    async function checkSession() {
      try {
        const response = await fetch("/api/auth/me", {
          method: "GET",
          cache: "no-store",
        });

        if (!active) return;

        if (!response.ok) {
          setCustomer(null);
          setAuthState("guest");
          return;
        }

        const data = await response.json();

        if (!active) return;

        if (!data.customer) {
          setCustomer(null);
          setAuthState("guest");
          return;
        }

        setCustomer(data.customer);
        setAuthState("authenticated");
      } catch {
        if (!active) return;

        setCustomer(null);
        setAuthState("guest");
        setError(
          "Unable to connect. Please check your connection and try again."
        );
      }
    }

    void checkSession();

    return () => {
      active = false;
    };
  }, []);

  // Fetch real customer payment history
  useEffect(() => {
    if (authState !== "authenticated" || activeTab !== "Payment History") {
      return;
    }

    const controller = new AbortController();

    async function fetchPayments() {
      setPaymentLoading(true);
      setPaymentError("");

      try {
        const response = await fetch(
          `/api/payments/history?page=${paymentPage}&limit=10`,
          {
            method: "GET",
            cache: "no-store",
            signal: controller.signal,
          }
        );

        const data = await response.json();

        if (!response.ok) {
          throw new Error(
            data.error || "Unable to load payment history."
          );
        }

        const result = data as PaymentHistoryResponse;

        if (
          !Array.isArray(result.payments) ||
          !result.pagination
        ) {
          throw new Error("Invalid payment history response.");
        }

        setPayments(result.payments);
        setPaymentTotal(result.pagination.total);
        setPaymentTotalPages(result.pagination.totalPages);
      } catch (error) {
        if (controller.signal.aborted) return;

        setPaymentError(
          error instanceof Error
            ? error.message
            : "Something went wrong while loading payments."
        );
      } finally {
        if (!controller.signal.aborted) {
          setPaymentLoading(false);
        }
      }
    }

    void fetchPayments();

    return () => {
      controller.abort();
    };
  }, [authState, activeTab, paymentPage, paymentRefresh]);

  // Fetch invoices for the authenticated customer
  useEffect(() => {
    if (activeTab !== "Invoices") return;

    let cancelled = false;

    async function loadInvoices() {
      setInvoiceLoading(true);
      setInvoiceError("");

      try {
        const response = await fetch(
          `/api/invoices?page=${invoicePage}&limit=10`,
          { cache: "no-store" }
        );

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || "Unable to load invoices.");
        }

        const result = data as InvoiceResponse;

        if (!cancelled) {
          setInvoices(result.invoices ?? []);
          setInvoiceTotal(result.pagination?.total ?? 0);
          setInvoiceTotalPages(result.pagination?.totalPages ?? 0);
        }
      } catch (error) {
        if (!cancelled) {
          setInvoices([]);
          setInvoiceError(
            error instanceof Error
              ? error.message
              : "Unable to load invoices."
          );
        }
      } finally {
        if (!cancelled) {
          setInvoiceLoading(false);
        }
      }
    }

    void loadInvoices();

    return () => {
      cancelled = true;
    };
  }, [activeTab, invoicePage, invoiceRefresh]);
  // Customer login
  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setError("");
    setNotice("");
    setLoading(true);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: email.trim(),
          password,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        setError(
          data.error || "Login failed. Please check your credentials."
        );
        return;
      }

      await loadCustomer();
      setPassword("");
    } catch {
      setError("Unable to connect to the server. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  // Customer logout
  async function handleLogout() {
    setLogoutLoading(true);
    setError("");

    try {
      const response = await fetch("/api/auth/logout", {
        method: "POST",
      });

      if (!response.ok) {
        setError("Unable to log out. Please try again.");
        return;
      }

      setCustomer(null);
      setPassword("");
      setActiveTab("Overview");
      setAuthState("guest");

      setPayments([]);
      setPaymentPage(1);
      setPaymentTotal(0);
      setPaymentTotalPages(0);

      setNotice("You have been logged out successfully.");
    } catch {
      setError("Logout failed. Please try again.");
    } finally {
      setLogoutLoading(false);
    }
  }

  // Format currency
  function formatAmount(amountPaise: number | string, currency: string) {
    const amount = Number(amountPaise);

    if (!Number.isFinite(amount)) {
      return "Amount unavailable";
    }

    try {
      return new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: currency || "INR",
        maximumFractionDigits: 2,
      }).format(amount / 100);
    } catch {
      return `${(amount / 100).toFixed(2)} ${currency || "INR"}`;
    }
  }

  // Format transaction date
  function formatPaymentDate(date: string) {
    const parsedDate = new Date(date);

    if (Number.isNaN(parsedDate.getTime())) {
      return "Date unavailable";
    }

    return new Intl.DateTimeFormat("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(parsedDate);
  }

  // Payment status styling
  function getPaymentStyle(status: string) {
    const value = status.toLowerCase();

    if (
      value === "captured" ||
      value === "paid" ||
      value === "success" ||
      value === "processed"
    ) {
      return "border-green-200 bg-green-50 text-green-700";
    }

    if (value === "failed") {
      return "border-red-200 bg-red-50 text-red-700";
    }

    if (
      value === "refunded" ||
      value === "partially_refunded"
    ) {
      return "border-purple-200 bg-purple-50 text-purple-700";
    }

    return "border-amber-200 bg-amber-50 text-amber-700";
  }

  function getInitials(name: string) {
    return name
      .trim()
      .split(/\s+/)
      .map((part) => part[0])
      .slice(0, 2)
      .join("")
      .toUpperCase();
  }

  const navigation: Tab[] = [
    "Overview",
    "Invoices",
    "Payment History",
    "Support",
  ];

  // Session verification screen
  if (authState === "checking") {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#f6f5f1]">
        <div className="text-center">
          <div className="mx-auto mb-5 h-10 w-10 animate-spin rounded-full border-4 border-[#e5dfd1] border-t-[#b18c45]" />

          <p className="text-sm font-medium text-[#536168]">
            Verifying your secure session...
          </p>

          <p className="mt-2 text-xs text-gray-400">
            LexPay Client Portal
          </p>
        </div>
      </main>
    );
  }

  // Login screen
  if (authState === "guest") {
    return (
      <main className="flex min-h-screen bg-[#f6f5f1] text-[#18252b]">
        <section className="relative hidden w-1/2 flex-col justify-between overflow-hidden bg-[#14242b] p-12 text-white lg:flex">
          <div className="absolute -right-32 -top-32 h-96 w-96 rounded-full border border-[#d7b978]/20" />
          <div className="absolute -bottom-40 -left-24 h-96 w-96 rounded-full border border-[#d7b978]/20" />

          <div className="relative">
            <div className="text-3xl font-semibold tracking-wide">
              Lex<span className="text-[#d7b978]">Pay.</span>
            </div>

            <p className="mt-2 text-xs tracking-[0.28em] text-gray-400">
              LEGAL PAYMENTS
            </p>
          </div>

          <div className="relative max-w-lg">
            <div className="mb-5 h-px w-16 bg-[#d7b978]" />

            <h1 className="text-5xl font-semibold leading-tight tracking-tight">
              Your legal finances,
              <span className="block text-[#d7b978]">
                under control.
              </span>
            </h1>

            <p className="mt-6 max-w-md text-base leading-7 text-gray-300">
              A secure workspace to manage your legal invoices,
              payments and client account in one place.
            </p>
          </div>

          <div className="relative flex items-center justify-between border-t border-white/10 pt-6 text-xs text-gray-400">
            <span>© 2026 LexPay</span>
            <span>Secure Corporate Legal Payments</span>
          </div>
        </section>

        <section className="flex min-h-screen flex-1 items-center justify-center px-6 py-12">
          <div className="w-full max-w-md">
            <div className="mb-12 lg:hidden">
              <div className="text-3xl font-semibold">
                Lex<span className="text-[#b18c45]">Pay.</span>
              </div>

              <p className="mt-1 text-xs tracking-[0.2em] text-gray-500">
                LEGAL PAYMENTS
              </p>
            </div>

            <div className="mb-9">
              <p className="text-xs font-semibold tracking-[0.2em] text-[#a17d3d]">
                CLIENT PORTAL
              </p>

              <h2 className="mt-3 text-3xl font-semibold tracking-tight">
                Welcome back.
              </h2>

              <p className="mt-3 text-sm leading-6 text-gray-500">
                Sign in to access your secure legal payments workspace.
              </p>
            </div>

            {notice && (
              <div className="mb-5 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800">
                {notice}
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="mb-5 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-5">
              <div>
                <label
                  htmlFor="email"
                  className="mb-2 block text-sm font-medium"
                >
                  Email address
                </label>

                <input
                  id="email"
                  type="email"
                  autoComplete="username"
                  required
                  maxLength={255}
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@company.com"
                  className="w-full rounded-lg border border-[#dedbd2] bg-white px-4 py-3.5 text-sm outline-none transition placeholder:text-gray-400 focus:border-[#b18c45] focus:ring-2 focus:ring-[#b18c45]/15"
                />
              </div>

              <div>
                <label
                  htmlFor="password"
                  className="mb-2 block text-sm font-medium"
                >
                  Password
                </label>

                <div className="relative">
                  <input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="Enter your password"
                    className="w-full rounded-lg border border-[#dedbd2] bg-white px-4 py-3.5 pr-20 text-sm outline-none transition placeholder:text-gray-400 focus:border-[#b18c45] focus:ring-2 focus:ring-[#b18c45]/15"
                  />

                  <button
                    type="button"
                    onClick={() => setShowPassword((value) => !value)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-[#987338] hover:underline"
                  >
                    {showPassword ? "Hide" : "Show"}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center rounded-lg bg-[#14242b] px-5 py-4 text-sm font-semibold text-white transition hover:bg-[#263b43] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading ? "Signing in..." : "Sign in to LexPay"}
              </button>
            </form>

            <div className="mt-8 border-t border-[#e8e5dc] pt-6">
              <p className="text-center text-xs leading-6 text-gray-500">
                Protected client access · Secure session authentication
              </p>
            </div>
          </div>
        </section>
      </main>
    );
  }

  // Authenticated customer workspace
  return (
    <main className="min-h-screen bg-[#f6f5f1] text-[#18252b]">
      <aside className="fixed left-0 top-0 z-20 hidden h-screen w-64 flex-col bg-[#14242b] p-7 text-white md:flex">
        <div className="mb-14">
          <div className="text-2xl font-semibold tracking-wide">
            Lex<span className="text-[#d7b978]">Pay.</span>
          </div>

          <p className="mt-1 text-xs tracking-[0.2em] text-gray-400">
            LEGAL PAYMENTS
          </p>
        </div>

        <p className="mb-4 text-xs uppercase tracking-widest text-gray-500">
          Workspace
        </p>

        <nav aria-label="Main navigation" className="space-y-2">
          {navigation.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => {
                setActiveTab(item);
                setError("");
              }}
              aria-current={activeTab === item ? "page" : undefined}
              className={`w-full rounded-lg px-4 py-3 text-left text-sm transition ${
                activeTab === item
                  ? "bg-[#d7b978] font-semibold text-[#14242b]"
                  : "text-gray-300 hover:bg-white/10"
              }`}
            >
              {item}
            </button>
          ))}
        </nav>

        <div className="mt-auto border-t border-white/10 pt-6">
          <div className="text-sm font-medium">Client Account</div>

          <div className="mt-1 break-all text-xs text-gray-400">
            {customer?.email}
          </div>

          <button
            type="button"
            disabled={logoutLoading}
            onClick={handleLogout}
            className="mt-5 w-full rounded-lg border border-white/15 px-4 py-2.5 text-left text-sm text-gray-300 transition hover:bg-white/10 disabled:opacity-50"
          >
            {logoutLoading ? "Signing out..." : "Sign out"}
          </button>
        </div>
      </aside>

      <section className="md:ml-64">
        <header className="flex items-center justify-between border-b border-[#e8e5dc] bg-white px-5 py-5 md:px-10">
          <div>
            <div className="text-xl font-semibold tracking-tight">
              Lex<span className="text-[#b18c45]">Pay.</span>
            </div>

            <p className="text-xs text-gray-500 md:hidden">
              Client Portal
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-medium">
                {customer?.full_name}
              </p>

              <p className="text-xs text-gray-500">
                Client Workspace
              </p>
            </div>

            <div
              aria-label={`Account for ${customer?.full_name || "customer"}`}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-[#e9e1d0] text-sm font-semibold text-[#5d4825]"
            >
              {customer?.full_name
                ? getInitials(customer.full_name)
                : "CL"}
            </div>
          </div>
        </header>

        <div className="border-b border-[#e8e5dc] bg-white px-4 py-3 md:hidden">
          <nav
            className="flex gap-2 overflow-x-auto"
            aria-label="Mobile navigation"
          >
            {navigation.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => {
                  setActiveTab(item);
                  setError("");
                }}
                aria-current={activeTab === item ? "page" : undefined}
                className={`shrink-0 rounded-lg px-3 py-2 text-xs font-medium ${
                  activeTab === item
                    ? "bg-[#14242b] text-white"
                    : "bg-[#f4f2ed] text-gray-600"
                }`}
              >
                {item}
              </button>
            ))}

            <button
              type="button"
              disabled={logoutLoading}
              onClick={handleLogout}
              className="shrink-0 rounded-lg border border-[#e8e5dc] px-3 py-2 text-xs font-medium text-red-700 disabled:opacity-50"
            >
              {logoutLoading ? "Signing out..." : "Sign out"}
            </button>
          </nav>
        </div>

        <div className="px-5 py-8 md:px-10 md:py-9">
          <div className="mb-8">
            <p className="text-sm font-medium text-[#a17d3d]">
              CLIENT WORKSPACE / {activeTab.toUpperCase()}
            </p>

            <h1 className="mt-2 text-3xl font-semibold tracking-tight md:text-4xl">
              {activeTab === "Overview"
                ? `Welcome, ${customer?.full_name}.`
                : activeTab}
            </h1>

            <p className="mt-2 text-sm text-gray-500">
              Manage your legal account securely.
            </p>
          </div>

          {activeTab === "Overview" && (
            <div className="space-y-6">
              <div className="rounded-xl bg-[#14242b] p-7 text-white shadow-sm md:p-9">
                <p className="text-xs font-semibold tracking-[0.18em] text-[#d7b978]">
                  YOUR CLIENT WORKSPACE
                </p>

                <h2 className="mt-4 text-2xl font-semibold">
                  {customer?.full_name}
                </h2>

                <p className="mt-2 text-sm text-gray-300">
                  {customer?.email}
                </p>

                <p className="mt-6 text-sm leading-6 text-gray-300">
                  Your account is authenticated. Access your billing,
                  payment activity and customer support from this workspace.
                </p>
              </div>

              <div className="grid gap-5 md:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setActiveTab("Invoices")}
                  className="rounded-xl border border-[#e8e5dc] bg-white p-6 text-left transition hover:border-[#b18c45] hover:shadow-md"
                >
                  <p className="text-xs font-semibold tracking-wider text-[#a17d3d]">
                    BILLING
                  </p>

                  <h3 className="mt-3 text-lg font-semibold">
                    Your invoices
                  </h3>

                  <p className="mt-2 text-sm text-gray-500">
                    Access your legal billing workspace.
                  </p>

                  <span className="mt-5 inline-block text-sm font-semibold text-[#987338]">
                    Open invoices →
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("Payment History")}
                  className="rounded-xl border border-[#e8e5dc] bg-white p-6 text-left transition hover:border-[#b18c45] hover:shadow-md"
                >
                  <p className="text-xs font-semibold tracking-wider text-[#a17d3d]">
                    TRANSACTIONS
                  </p>

                  <h3 className="mt-3 text-lg font-semibold">
                    Payment history
                  </h3>

                  <p className="mt-2 text-sm text-gray-500">
                    Review your recorded payment activity.
                  </p>

                  <span className="mt-5 inline-block text-sm font-semibold text-[#987338]">
                    View payments →
                  </span>
                </button>
              </div>
            </div>
          )}

          {activeTab === "Invoices" && (
            <section className="rounded-xl border border-[#e8e5dc] bg-white p-6 sm:p-7">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold">Your invoices</h2>
                  <p className="mt-1 text-sm text-gray-500">
                    View invoices linked to your account.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setInvoiceRefresh((value) => value + 1)}
                  disabled={invoiceLoading}
                  className="rounded-lg border border-[#e8e5dc] px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                >
                  {invoiceLoading ? "Refreshing..." : "Refresh"}
                </button>
              </div>

              <div className="mt-5 rounded-lg bg-[#f6f5f1] p-4">
                <p className="text-sm text-gray-500">Total invoices</p>
                <p className="mt-1 text-2xl font-semibold">{invoiceTotal}</p>
              </div>

              {invoiceLoading && (
                <p className="mt-6 text-sm text-gray-500">
                  Loading your invoices...
                </p>
              )}

              {!invoiceLoading && invoiceError && (
                <div className="mt-6 rounded-lg border border-red-200 bg-red-50 p-4">
                  <p className="text-sm text-red-700">{invoiceError}</p>
                  <button
                    type="button"
                    onClick={() => setInvoiceRefresh((value) => value + 1)}
                    className="mt-3 text-sm font-semibold text-red-700 underline"
                  >
                    Try again
                  </button>
                </div>
              )}

              {!invoiceLoading && !invoiceError && invoices.length === 0 && (
                <div className="mt-6 rounded-lg border border-dashed border-[#e8e5dc] p-8 text-center">
                  <h3 className="font-medium text-gray-800">
                    No invoices yet
                  </h3>
                  <p className="mt-2 text-sm text-gray-500">
                    Your invoices will appear here when they are created.
                  </p>
                </div>
              )}

              {!invoiceLoading && !invoiceError && invoices.length > 0 && (
                <div className="mt-6 space-y-3">
                  {invoices.map((invoice) => (
                    <article
                      key={invoice.invoice_id}
                      className="rounded-lg border border-[#e8e5dc] p-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="font-semibold text-gray-900">
                            {invoice.invoice_number}
                          </h3>
                          <p className="mt-1 break-words text-sm text-gray-500">
                            {invoice.description}
                          </p>
                        </div>

                        <span className="rounded-full bg-[#f6f5f1] px-3 py-1 text-xs font-medium capitalize text-gray-700">
                          {invoice.status.replaceAll("_", " ")}
                        </span>
                      </div>

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#eeeae2] pt-3">
                        <p className="text-sm text-gray-500">
                          {new Date(invoice.created_at).toLocaleDateString(
                            "en-IN",
                            {
                              day: "2-digit",
                              month: "short",
                              year: "numeric",
                            }
                          )}
                        </p>

                        <p className="font-semibold text-gray-900">
                          {new Intl.NumberFormat("en-IN", {
                            style: "currency",
                            currency: invoice.currency || "INR",
                          }).format(Number(invoice.amount_paise) / 100)}
                        </p>
                      </div>
                    </article>
                  ))}
                </div>
              )}

              {!invoiceLoading && !invoiceError && invoiceTotalPages > 1 && (
                <div className="mt-6 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    disabled={invoicePage <= 1}
                    onClick={() => setInvoicePage((page) => Math.max(1, page - 1))}
                    className="rounded-lg border border-[#e8e5dc] px-4 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Previous
                  </button>

                  <p className="text-sm text-gray-500">
                    Page {invoicePage} of {invoiceTotalPages}
                  </p>

                  <button
                    type="button"
                    disabled={invoicePage >= invoiceTotalPages}
                    onClick={() =>
                      setInvoicePage((page) =>
                        Math.min(invoiceTotalPages, page + 1)
                      )
                    }
                    className="rounded-lg border border-[#e8e5dc] px-4 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              )}
            </section>
          )}

          {activeTab === "Payment History" && (
            <section className="space-y-6">
              <div className="rounded-2xl bg-[#14242b] p-7 text-white shadow-sm md:p-9">
                <p className="text-xs font-semibold tracking-[0.2em] text-[#d7b978]">
                  FINANCIAL ACTIVITY
                </p>

                <h2 className="mt-3 text-2xl font-semibold">
                  Payment history
                </h2>

                <p className="mt-2 max-w-xl text-sm leading-6 text-gray-300">
                  Review your legal service payments and transaction
                  records securely in one place.
                </p>

                <div className="mt-7 border-t border-white/10 pt-5">
                  <p className="text-xs text-gray-400">
                    Total transactions
                  </p>

                  <p className="mt-1 text-3xl font-semibold">
                    {paymentLoading ? "..." : paymentTotal}
                  </p>
                </div>
              </div>

              <div className="overflow-hidden rounded-2xl border border-[#e8e5dc] bg-white shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#eeeae2] p-6">
                  <div>
                    <h3 className="text-lg font-semibold">
                      Transaction records
                    </h3>

                    <p className="mt-1 text-sm text-gray-500">
                      Your account payment activity
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      setPaymentRefresh((value) => value + 1)
                    }
                    disabled={paymentLoading}
                    className="rounded-lg border border-[#e5dfd1] px-4 py-2 text-xs font-semibold text-[#765b2d] transition hover:bg-[#f6f5f1] disabled:opacity-50"
                  >
                    Refresh
                  </button>
                </div>

                {paymentLoading && (
                  <div
                    className="space-y-4 p-6"
                    aria-label="Loading payments"
                    aria-busy="true"
                  >
                    {[1, 2, 3].map((item) => (
                      <div
                        key={item}
                        className="h-20 animate-pulse rounded-xl bg-[#f3f1ec]"
                      />
                    ))}

                    <p className="text-center text-xs text-gray-500">
                      Loading secure transaction records...
                    </p>
                  </div>
                )}

                {!paymentLoading && paymentError && (
                  <div className="p-8 text-center">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-xl text-red-600">
                      !
                    </div>

                    <h4 className="mt-4 font-semibold">
                      Unable to load transactions
                    </h4>

                    <p
                      role="alert"
                      className="mt-2 text-sm text-gray-500"
                    >
                      {paymentError}
                    </p>

                    <button
                      type="button"
                      onClick={() =>
                        setPaymentRefresh((value) => value + 1)
                      }
                      className="mt-5 rounded-lg bg-[#14242b] px-5 py-3 text-sm font-semibold text-white hover:bg-[#263b43]"
                    >
                      Try again
                    </button>
                  </div>
                )}

                {!paymentLoading &&
                  !paymentError &&
                  payments.length === 0 && (
                    <div className="px-6 py-14 text-center">
                      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#f3f0e8] text-2xl text-[#987338]">
                        Ã¢â€šÂ¹
                      </div>

                      <h4 className="mt-5 text-lg font-semibold">
                        No transactions yet
                      </h4>

                      <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-gray-500">
                        Your payment records will appear here once a
                        payment has been successfully recorded.
                      </p>
                    </div>
                  )}

                {!paymentLoading &&
                  !paymentError &&
                  payments.length > 0 && (
                    <>
                      <div className="hidden overflow-x-auto md:block">
                        <table className="w-full text-left text-sm">
                          <thead className="bg-[#f8f7f3] text-xs uppercase tracking-wider text-gray-500">
                            <tr>
                              <th className="px-6 py-4 font-semibold">
                                Invoice
                              </th>
                              <th className="px-6 py-4 font-semibold">
                                Date
                              </th>
                              <th className="px-6 py-4 font-semibold">
                                Amount
                              </th>
                              <th className="px-6 py-4 font-semibold">
                                Status
                              </th>
                              <th className="px-6 py-4 font-semibold">
                                Transaction ID
                              </th>
                            </tr>
                          </thead>

                          <tbody className="divide-y divide-[#eeeae2]">
                            {payments.map((payment) => (
                              <tr
                                key={payment.payment_record_id}
                                className="transition hover:bg-[#fcfbf8]"
                              >
                                <td className="px-6 py-5">
                                  <p className="font-semibold text-[#18252b]">
                                    {payment.invoice_number}
                                  </p>

                                  <p className="mt-1 max-w-48 truncate text-xs text-gray-500">
                                    {payment.invoice_description}
                                  </p>
                                </td>

                                <td className="whitespace-nowrap px-6 py-5 text-gray-600">
                                  {formatPaymentDate(payment.payment_date)}
                                </td>

                                <td className="whitespace-nowrap px-6 py-5 font-semibold">
                                  {formatAmount(
                                    payment.amount_paise,
                                    payment.currency
                                  )}
                                </td>

                                <td className="px-6 py-5">
                                  <span
                                    className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold ${getPaymentStyle(payment.payment_status)}`}
                                  >
                                    {payment.payment_status.replaceAll(
                                      "_",
                                      " "
                                    )}
                                  </span>
                                </td>

                                <td className="px-6 py-5">
                                  <span
                                    className="block max-w-36 truncate font-mono text-xs text-gray-500"
                                    title={
                                      payment.razorpay_payment_id ||
                                      "Not available"
                                    }
                                  >
                                    {payment.razorpay_payment_id ||
                                      "Not available"}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      <div className="divide-y divide-[#eeeae2] md:hidden">
                        {payments.map((payment) => (
                          <article
                            key={payment.payment_record_id}
                            className="space-y-3 p-5"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div>
                                <p className="font-semibold">
                                  {payment.invoice_number}
                                </p>

                                <p className="mt-1 text-xs text-gray-500">
                                  {payment.invoice_description}
                                </p>
                              </div>

                              <span
                                className={`shrink-0 rounded-full border px-2 py-1 text-xs font-semibold ${getPaymentStyle(payment.payment_status)}`}
                              >
                                {payment.payment_status.replaceAll(
                                  "_",
                                  " "
                                )}
                              </span>
                            </div>

                            <p className="text-xl font-semibold">
                              {formatAmount(
                                payment.amount_paise,
                                payment.currency
                              )}
                            </p>

                            <p className="text-xs text-gray-500">
                              {formatPaymentDate(payment.payment_date)}
                            </p>

                            <p className="break-all font-mono text-xs text-gray-500">
                              Transaction:{" "}
                              {payment.razorpay_payment_id ||
                                "Not available"}
                            </p>
                          </article>
                        ))}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#eeeae2] p-5">
                        <p className="text-xs text-gray-500">
                          Page {paymentPage} of {paymentTotalPages} ·{" "}
                          {paymentTotal} records
                        </p>

                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={
                              paymentPage <= 1 || paymentLoading
                            }
                            onClick={() =>
                              setPaymentPage((page) => page - 1)
                            }
                            className="rounded-lg border border-[#e5dfd1] px-4 py-2 text-sm font-medium transition hover:bg-[#f6f5f1] disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            Previous
                          </button>

                          <button
                            type="button"
                            disabled={
                              paymentPage >= paymentTotalPages ||
                              paymentLoading
                            }
                            onClick={() =>
                              setPaymentPage((page) => page + 1)
                            }
                            className="rounded-lg bg-[#14242b] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#263b43] disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            Next
                          </button>
                        </div>
                      </div>
                    </>
                  )}
              </div>
            </section>
          )}

          {activeTab === "Support" && (
            <section className="space-y-6">
              <div className="rounded-xl border border-[#e8e5dc] bg-white p-6 sm:p-7">
                <h2 className="text-lg font-semibold">Contact customer support</h2>
                <p className="mt-2 text-sm text-gray-500">
                  Describe your payment or invoice question. Our team can review your request.
                </p>

                <form onSubmit={handleSupportSubmit} className="mt-6 space-y-4">
                  <div>
                    <label htmlFor="support-subject" className="mb-2 block text-sm font-medium text-gray-700">
                      Subject
                    </label>
                    <input
                      id="support-subject"
                      type="text"
                      required
                      minLength={3}
                      maxLength={150}
                      value={supportSubject}
                      onChange={(event) => setSupportSubject(event.target.value)}
                      placeholder="e.g. Question about an invoice"
                      className="w-full rounded-lg border border-[#e8e5dc] px-4 py-3 text-sm outline-none focus:border-[#a17d3d]"
                    />
                  </div>

                  <div>
                    <label htmlFor="support-message" className="mb-2 block text-sm font-medium text-gray-700">
                      Message
                    </label>
                    <textarea
                      id="support-message"
                      required
                      minLength={10}
                      maxLength={5000}
                      rows={5}
                      value={supportMessage}
                      onChange={(event) => setSupportMessage(event.target.value)}
                      placeholder="Explain how we can help..."
                      className="w-full resize-y rounded-lg border border-[#e8e5dc] px-4 py-3 text-sm outline-none focus:border-[#a17d3d]"
                    />
                    <p className="mt-1 text-right text-xs text-gray-400">
                      {supportMessage.length}/5000
                    </p>
                  </div>

                  {supportError && (
                    <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
                      {supportError}
                    </p>
                  )}

                  {supportNotice && (
                    <p role="status" className="rounded-lg bg-green-50 p-3 text-sm text-green-700">
                      {supportNotice}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={supportSubmitting}
                    className="rounded-lg bg-[#14242b] px-5 py-3 text-sm font-semibold text-white hover:bg-[#243b45] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {supportSubmitting ? "Submitting..." : "Submit support request"}
                  </button>
                </form>
              </div>

              <div className="rounded-xl border border-[#e8e5dc] bg-white p-6 sm:p-7">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-semibold">My support requests</h2>
                    <p className="mt-1 text-sm text-gray-500">
                      Your latest support requests and their current status.
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={supportLoading}
                    onClick={() => setSupportRefresh((value) => value + 1)}
                    className="rounded-lg border border-[#e8e5dc] px-4 py-2 text-sm font-medium disabled:opacity-50"
                  >
                    {supportLoading ? "Refreshing..." : "Refresh"}
                  </button>
                </div>

                {supportLoading && (
                  <p className="mt-5 text-sm text-gray-500">Loading support requests...</p>
                )}

                {!supportLoading && supportError && (
                  <p role="alert" className="mt-5 rounded-lg bg-red-50 p-4 text-sm text-red-700">
                    {supportError}
                  </p>
                )}

                {!supportLoading && !supportError && supportTickets.length === 0 && (
                  <div className="mt-5 rounded-lg border border-dashed border-[#e8e5dc] p-7 text-center">
                    <p className="font-medium text-gray-800">No support requests yet</p>
                    <p className="mt-2 text-sm text-gray-500">
                      Your submitted requests will appear here.
                    </p>
                  </div>
                )}

                {!supportLoading && !supportError && supportTickets.length > 0 && (
                  <div className="mt-5 space-y-3">
                    {supportTickets.map((ticket) => (
                      <article key={ticket.id} className="rounded-lg border border-[#e8e5dc] p-4">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <h3 className="font-semibold text-gray-900">
                              {ticket.subject}
                            </h3>
                            <p className="mt-1 text-xs text-gray-500">
                              Ticket #{ticket.id} · {new Date(ticket.created_at).toLocaleDateString("en-IN")}
                            </p>
                          </div>

                          <span className="rounded-full bg-[#f6f5f1] px-3 py-1 text-xs font-medium capitalize text-gray-700">
                            {ticket.status.replaceAll("_", " ")}
                          </span>
                        </div>

                        <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-gray-600">
                          {ticket.message}
                        </p>
                      </article>
                    ))}
                  </div>
                )}
              </div>
            </section>
          )}

          <footer className="mt-12 border-t border-[#e8e5dc] pt-6 text-xs text-gray-500">
            © 2026 LexPay · Secure Corporate Legal Payments
          </footer>
        </div>
      </section>
    </main>
  );
}
