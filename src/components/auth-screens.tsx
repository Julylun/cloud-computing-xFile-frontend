"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useSyncExternalStore, type ClipboardEvent, type FormEvent, type KeyboardEvent } from "react";
import { Badge, Button, Field, Panel } from "@/components/ui";
import { useApp } from "./app-provider";
import { apiRequest, ApiError, type UserProfile } from "@/lib/api";
import "@/styles/auth.css";

const CONTACT_KEY = "xfile-auth-contact";
const FLOW_KEY = "xfile-auth-flow";
const RESET_OTP_KEY = "xfile-reset-otp";
function authAsset(node: string, name: string) {
  return `/assets/auth/${node}/${name}.svg`;
}

function isValidPassword(value: string) {
  return value.length >= 8 && /[a-zA-Z]/.test(value) && /\d/.test(value);
}

function maskedContact(value: string) {
  if (value.includes("@")) {
    const [name, domain] = value.split("@");
    return `${name[0]}•••••@${domain}`;
  }
  return `••••••${value.replace(/\D/g, "").slice(-4)}`;
}

function subscribeContact(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

function getContactSnapshot() {
  return maskedContact(sessionStorage.getItem(CONTACT_KEY) || "alex@example.com");
}

function AuthIntro({ register = false }: { register?: boolean }) {
  return (
    <section className="auth-story" aria-label="Sharing with xFile">
      <Badge>xFile / PRISM</Badge>
      <h1>Share with ease.<br />Stay connected.</h1>
      <p className="auth-story-description">One space for the files that matter and the people you want to share them with.</p>
      <Panel className="auth-promise">
        <span className="auth-promise-icon">
          <img className="theme-icon theme-icon-cyan" src={authAsset(register ? "5-5" : "5-4", "imgIconLock")} alt="" />
        </span>
        <h2>You control who has access</h2>
        <p>Choose recipients. Set an expiration. Share with confidence.</p>
      </Panel>
    </section>
  );
}

type PasswordFieldProps = {
  label: string;
  name: string;
  placeholder?: string;
  assetNode?: string;
  autoComplete?: string;
  autoFocus?: boolean;
};

function PasswordField({ label, name, placeholder = "••••••••••••", assetNode = "5-4", autoComplete = "current-password", autoFocus = false }: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="auth-password-field">
      <Field label={label} name={name} type={visible ? "text" : "password"} placeholder={placeholder} autoComplete={autoComplete} required minLength={8} autoFocus={autoFocus} className="auth-input auth-password-input" />
      <button type="button" className="auth-password-toggle" aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`} aria-pressed={visible} onClick={() => setVisible(!visible)}>
        <img className="theme-icon" src={authAsset(assetNode, "imgIconEye")} alt="" />
      </button>
    </div>
  );
}

function FormError({ message }: { message: string }) {
  return message ? <p className="auth-error" role="alert">{message}</p> : null;
}

export function LoginScreen() {
  const router = useRouter();
  const { signIn, toast } = useApp();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const contact = String(data.get("contact") || "").trim();
    const password = String(data.get("password") || "");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact)) return setError("Sign in requires an email address.");
    if (password.length < 1) return setError("Please enter your password.");
    setError("");
    setPending(true);
    try {
      const result = await apiRequest<{ access_token: string; user: Pick<UserProfile, "id" | "email" | "username" | "display_name"> }>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: contact, password }),
      });
      signIn(result.user, result.access_token);
      toast("Signed in successfully. Welcome to xFile!");
      const next = new URLSearchParams(window.location.search).get("next");
      router.push(next?.startsWith("/") && !next.startsWith("//") ? next : "/dashboard");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to sign in.");
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="auth-layout" data-node-id="5:4">
      <AuthIntro />
      <Panel className="auth-card auth-login-card">
        <p className="auth-eyebrow">WELCOME BACK</p>
        <h2>Sign in</h2>
        <p className="auth-description">Continue sharing and managing your files.</p>
        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          <Field label="Email" name="contact" type="email" autoComplete="username" required className="auth-input" />
          <PasswordField label="Password" name="password" />
          <Link className="auth-text-link" href="/forgot-password">Forgot password?</Link>
          <FormError message={error} />
          <Button type="submit" disabled={pending}>{pending ? "Signing in…" : "Sign in"}</Button>
        </form>
        <div className="auth-divider" />
        <Button href="/register" variant="ghost">I don&apos;t have an account</Button>
        <Link className="auth-home-link" href="/">← Back to home</Link>
      </Panel>
    </main>
  );
}

export function RegisterScreen() {
  const router = useRouter();
  const { toast } = useApp();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const contact = String(data.get("contact") || "").trim();
    const username = String(data.get("username") || "").trim();
    const password = String(data.get("password") || "");
    const confirm = String(data.get("confirm") || "");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact)) return setError("Please enter a valid email address.");
    if (!/^[a-zA-Z0-9_]{3,30}$/.test(username)) return setError("Username must be 3–30 characters and contain only letters, numbers, and underscores.");
    if (!isValidPassword(password)) return setError("Password must be at least 8 characters and include a letter and a number.");
    if (password !== confirm) return setError("The passwords do not match.");
    setError("");
    setPending(true);
    try {
      await apiRequest<UserProfile>("/auth/register", {
        method: "POST",
        body: JSON.stringify({ email: contact, username, display_name: username, password }),
      });
      sessionStorage.setItem(CONTACT_KEY, contact);
      sessionStorage.setItem(FLOW_KEY, "register");
      toast("Your account has been created. Enter the OTP sent to your email to verify it.");
      router.push("/verify-otp");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to create your account.");
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="auth-layout" data-node-id="5:5">
      <AuthIntro register />
      <Panel className="auth-card auth-register-card">
        <p className="auth-eyebrow">GET STARTED WITH xFile</p>
        <h2>Create an account</h2>
        <p className="auth-description">Share files up to 100 MB each and manage all your links.</p>
        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          <Field label="Email" name="contact" type="email" placeholder="name@example.com" autoComplete="username" required className="auth-input" />
          <Field label="Username" name="username" placeholder="alexmorgan" autoComplete="nickname" required minLength={3} maxLength={30} className="auth-input" />
          <PasswordField label="Password" name="password" placeholder="Create a password" assetNode="5-5" autoComplete="new-password" />
          <PasswordField label="Confirm password" name="confirm" placeholder="Confirm your password" assetNode="5-5" autoComplete="new-password" />
          <p className="auth-terms-consent">By registering, you agree to xFile&apos;s <Link href="/terms">Terms of Service</Link>.</p>
          <FormError message={error} />
          <Button type="submit" disabled={pending}>{pending ? "Creating account…" : "Register"}</Button>
        </form>
        <Button href="/login" variant="ghost">I already have an account</Button>
      </Panel>
    </main>
  );
}

export function ForgotPasswordScreen() {
  const router = useRouter();
  const { toast } = useApp();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const email = String(data.get("email") || "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError("Please enter a valid email address.");
      return;
    }

    setError("");
    setPending(true);
    try {
      await apiRequest<{ message: string; email: string }>("/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify({ email }),
      });
      sessionStorage.setItem(CONTACT_KEY, email);
      sessionStorage.setItem(FLOW_KEY, "reset");
      sessionStorage.removeItem(RESET_OTP_KEY);
      toast("A password reset code has been sent to your email.");
      router.push("/verify-otp");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to send the password reset code.");
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="auth-recovery-layout" data-node-id="5:6">
      <Panel className="auth-card auth-recovery-card">
        <Badge>ACCOUNT RECOVERY</Badge>
        <h1>Forgot your password?</h1>
        <p className="auth-description">Enter your account email to receive a password reset code.</p>
        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          <Field label="Email" name="email" type="email" autoComplete="email" required className="auth-input" />
          <FormError message={error} />
          <Button type="submit" disabled={pending}>{pending ? "Sending code…" : "Send OTP"}</Button>
        </form>
        <Button href="/login">Back to sign in</Button>
      </Panel>
    </main>
  );
}

export function VerifyOtpScreen() {
  const router = useRouter();
  const { toast } = useApp();
  const [digits, setDigits] = useState(["", "", "", "", "", ""]);
  const contact = useSyncExternalStore(subscribeContact, getContactSnapshot, () => "m•••••@example.com");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const inputs = useRef<(HTMLInputElement | null)[]>([]);

  function updateDigit(index: number, value: string) {
    const numbers = value.replace(/\D/g, "");
    setError("");
    if (numbers.length > 1) {
      const updated = [...digits];
      numbers.slice(0, 6 - index).split("").forEach((digit, offset) => { updated[index + offset] = digit; });
      setDigits(updated);
      inputs.current[Math.min(index + numbers.length, 5)]?.focus();
      return;
    }
    setDigits(previous => previous.map((digit, position) => position === index ? numbers : digit));
    if (numbers && index < 5) inputs.current[index + 1]?.focus();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>, index: number) {
    if (event.key === "Backspace" && !digits[index] && index > 0) {
      event.preventDefault();
      setDigits(previous => previous.map((digit, position) => position === index - 1 ? "" : digit));
      inputs.current[index - 1]?.focus();
    }
    if (event.key === "ArrowLeft" && index > 0) inputs.current[index - 1]?.focus();
    if (event.key === "ArrowRight" && index < 5) inputs.current[index + 1]?.focus();
  }

  function handlePaste(event: ClipboardEvent<HTMLInputElement>, index: number) {
    event.preventDefault();
    const pasted = event.clipboardData.getData("text").replace(/\D/g, "");
    updateDigit(pasted.length === 6 ? 0 : index, pasted);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (digits.join("").length < 6) return setError("Enter all 6 digits.");
    setError("");
    const flow = sessionStorage.getItem(FLOW_KEY);
    const email = sessionStorage.getItem(CONTACT_KEY);
    if (flow !== "register" && flow !== "reset") {
      setError("Your verification session has expired. Please start again.");
      return;
    }
    if (!email) {
      setError("Verification email is missing. Please start again.");
      return;
    }
    setPending(true);
    try {
      if (flow === "reset") {
        await apiRequest<{ valid: boolean }>("/auth/verify-reset-otp", {
          method: "POST",
          body: JSON.stringify({ email, otp: digits.join("") }),
        });
        sessionStorage.setItem(RESET_OTP_KEY, digits.join(""));
        sessionStorage.setItem(FLOW_KEY, "reset-verified");
        toast("OTP verified. Create a new password.");
        router.push("/reset-password");
      } else {
        await apiRequest("/auth/verify-otp", {
          method: "POST",
          body: JSON.stringify({ email, otp: digits.join("") }),
        });
        sessionStorage.removeItem(FLOW_KEY);
        toast("Email verified. Sign in to continue.");
        router.push("/login");
      }
    } catch (requestError) {
      setError(requestError instanceof ApiError ? requestError.message : "Unable to verify the OTP.");
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="auth-recovery-layout" data-node-id="5:7">
      <Panel className="auth-card auth-recovery-card">
        <Badge>STEP 2 / 3</Badge>
        <h1>Check your inbox</h1>
        <p className="auth-description">A verification code was sent to {contact}.</p>
        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          <p className="auth-otp-label" id="otp-label">Enter the 6-digit OTP</p>
          <div className="auth-otp-inputs" role="group" aria-labelledby="otp-label">
            {digits.map((digit, index) => (
              <input key={index} ref={element => { inputs.current[index] = element; }} aria-label={`Digit ${index + 1}`} className={digit ? "auth-otp-filled" : ""} type="text" inputMode="numeric" pattern="[0-9]*" autoComplete={index === 0 ? "one-time-code" : "off"} value={digit} placeholder="—" onChange={event => updateDigit(index, event.target.value)} onKeyDown={event => handleKeyDown(event, index)} onPaste={event => handlePaste(event, index)} onFocus={event => event.target.select()} />
            ))}
          </div>
          <p className="auth-resend">If you don&apos;t see the code, check your spam folder.</p>
          <FormError message={error} />
          <Button type="submit" disabled={pending}>{pending ? "Verifying…" : "Verify"}</Button>
        </form>
        <Button href="/forgot-password" variant="ghost">← Change email or phone number</Button>
      </Panel>
    </main>
  );
}

export function ResetPasswordScreen() {
  const router = useRouter();
  const { toast } = useApp();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const password = String(data.get("password") || "");
    const confirm = String(data.get("confirm") || "");
    const email = sessionStorage.getItem(CONTACT_KEY);
    const otp = sessionStorage.getItem(RESET_OTP_KEY);
    if (sessionStorage.getItem(FLOW_KEY) !== "reset-verified" || !email || !otp) {
      setError("Your password reset session has expired. Please request a new OTP.");
      return;
    }
    if (!isValidPassword(password)) {
      setError("Password must be at least 8 characters and include a letter and a number.");
      return;
    }
    if (password !== confirm) {
      setError("The passwords do not match.");
      return;
    }

    setError("");
    setPending(true);
    try {
      await apiRequest<{ message: string }>("/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({
          email,
          otp,
          new_password: password,
          confirm_password: confirm,
        }),
      });
      sessionStorage.removeItem(CONTACT_KEY);
      sessionStorage.removeItem(FLOW_KEY);
      sessionStorage.removeItem(RESET_OTP_KEY);
      toast("Password reset successfully. Sign in with your new password.");
      router.push("/login");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to reset your password.");
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="auth-recovery-layout" data-node-id="5:8">
      <Panel className="auth-card auth-recovery-card auth-reset-card">
        <Badge>FINAL STEP</Badge>
        <h1>Create a new password</h1>
        <p className="auth-description">Create a new password to continue signing in.</p>
        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          <PasswordField label="New password" name="password" placeholder="Create a new password" autoComplete="new-password" />
          <PasswordField label="Confirm new password" name="confirm" placeholder="Re-enter your new password" autoComplete="new-password" />
          <FormError message={error} />
          <Button type="submit" disabled={pending}>{pending ? "Updating…" : "Reset password"}</Button>
        </form>
        <Button href="/forgot-password" variant="ghost">Request a new OTP</Button>
      </Panel>
    </main>
  );
}

const terms = [
  { id: "service-use", title: "Using the Service", content: "xFile lets you upload and share files through links. Only share content that you have the right to use." },
  { id: "account-responsibilities", title: "Account Responsibilities", content: "You are responsible for your sign-in details and account access. Do not share your password with others." },
  { id: "file-access", title: "Files and Access", content: "Check recipients, expiration dates, and access limits before sharing a link. You can manage your links from the Dashboard." },
  { id: "privacy", title: "Privacy", content: "Before uploading, consider whether your files contain personal or sensitive information." },
];

export function TermsScreen() {
  const [active, setActive] = useState(terms[0].id);
  return (
    <main className="terms-page" data-node-id="5:9">
      <header className="terms-heading">
        <p className="auth-eyebrow">xFile / TERMS</p>
        <h1>Clarity before sharing</h1>
        <p>Terms of Service · Illustrative design content</p>
      </header>
      <div className="terms-layout">
        <Panel className="terms-contents">
          <nav aria-label="Terms of Service contents">
            {terms.map((section, index) => <a key={section.id} href={`#${section.id}`} onClick={() => setActive(section.id)} aria-current={active === section.id ? "location" : undefined}><span>{String(index + 1).padStart(2, "0")}</span>{section.title}</a>)}
          </nav>
          <Button href="/register" variant="secondary">← Back to registration</Button>
        </Panel>
        <Panel className="terms-body">
          {terms.map((section, index) => (
            <section key={section.id} id={section.id}>
              <h2>{index + 1}. {section.title}</h2>
              <p>{section.content}</p>
            </section>
          ))}
          <p className="terms-note">The official policy will be published before release.</p>
        </Panel>
      </div>
    </main>
  );
}
