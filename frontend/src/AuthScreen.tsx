import { useState, type FormEvent } from "react";
import { request } from "./api";
import { Brand } from "./components";

type Mode = "login" | "register" | "verify" | "recover" | "reset";

export function AuthScreen({
  error: initialError = "",
  onAuthenticated = () => window.location.reload(),
}: {
  error?: string;
  onAuthenticated?: () => void;
}) {
  const [mode, setMode] = useState<Mode>("login");
  const [verifyType, setVerifyType] = useState<"signup" | "recovery">("signup");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialError);
  const [message, setMessage] = useState("");

  function changeMode(next: Mode) {
    setMode(next);
    setError("");
    setMessage("");
    setPassword("");
    setConfirm("");
    setCode("");
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError("");
    setMessage("");
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail && mode !== "reset") {
      setError("Введи адрес почты.");
      return;
    }
    if (mode === "register" || mode === "reset") {
      if (password.length < 12 || password.length > 128) {
        setError("Придумай пароль от 12 до 128 символов.");
        return;
      }
      if (password !== confirm) {
        setError("Пароли не совпадают. Введи одинаковый пароль в оба поля.");
        return;
      }
    }
    setBusy(true);
    try {
      if (mode === "login") {
        await request("/api/auth/login", { method: "POST", body: { email: cleanEmail, password } });
        onAuthenticated();
      } else if (mode === "register") {
        const result = await request<{ verify?: string; message?: string }>("/api/auth/register", {
          method: "POST",
          body: { email: cleanEmail, password },
        });
        if (result?.verify === "signup") {
          setVerifyType("signup");
          setMode("verify");
          setMessage(result.message || "Подтверди почту кодом из письма.");
        } else {
          onAuthenticated();
        }
      } else if (mode === "verify") {
        await request("/api/auth/verify", {
          method: "POST",
          body: { email: cleanEmail, code: code.trim(), type: verifyType },
        });
        if (verifyType === "recovery") {
          setMode("reset");
          setPassword("");
          setConfirm("");
          setCode("");
          setMessage("Код принят. Придумай новый пароль.");
        } else {
          onAuthenticated();
        }
      } else if (mode === "recover") {
        const result = await request<{ verify?: string; message?: string }>("/api/auth/recover", {
          method: "POST",
          body: { email: cleanEmail },
        });
        setVerifyType("recovery");
        setMode("verify");
        setMessage(result?.message || "Если аккаунт существует, придёт письмо с кодом.");
      } else if (mode === "reset") {
        const result = await request<{ message?: string }>("/api/auth/password", {
          method: "POST",
          body: { password },
        });
        setMode("login");
        setPassword("");
        setConfirm("");
        setMessage(result?.message || "Пароль изменён. Войди с новым паролем.");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось выполнить действие. Попробуй ещё раз.");
    } finally {
      setBusy(false);
    }
  }
  async function resend() {
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      const result = await request<{ message?: string }>("/api/auth/resend", {
        method: "POST",
        body: { email: email.trim().toLowerCase() },
      });
      setMessage(result?.message || "Проверь почту.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось отправить письмо. Попробуй позже.");
    } finally {
      setBusy(false);
    }
  }

  const heading =
    mode === "register"
      ? "Создать аккаунт"
      : mode === "verify"
        ? "Проверить почту"
        : mode === "recover"
          ? "Восстановить доступ"
          : mode === "reset"
            ? "Новый пароль"
            : "Войти в Bora";
  const lead =
    mode === "register"
      ? "Аккаунт сохраняет уроки, словарь и прогресс на всех устройствах."
      : mode === "verify"
        ? verifyType === "recovery"
          ? "Введи код из письма для восстановления доступа."
          : "Введи код из письма, чтобы подтвердить почту и начать заниматься."
        : mode === "recover"
          ? "Укажи почту — пришлём код для нового пароля."
          : mode === "reset"
            ? "Придумай новый пароль от 12 символов."
            : "Продолжим учиться? Войди, чтобы открыть занятия и сохранить прогресс.";

  return (
    <main className="auth-shell">
      <section className="auth-visual" aria-label="Bora — португальский для жизни в Бразилии">
        <div className="auth-visual-copy">
          <span className="eyebrow">Bora · Português do Brasil</span>
          <h1>Uma viagem<br />que fica.</h1>
          <p>Португальский для жизни в Бразилии: уроки, словарь, речь и культура в одном месте.</p>
        </div>
      </section>
      <section className="auth-panel">
        <div className="auth-brand"><Brand /></div>
        <div className="auth-card">
          {mode !== "verify" && mode !== "recover" && mode !== "reset" && (
            <div className="auth-switch" role="tablist" aria-label="Вход или регистрация">
              <button type="button" role="tab" aria-selected={mode === "login"} onClick={() => changeMode("login")}>Вход</button>
              <button type="button" role="tab" aria-selected={mode === "register"} onClick={() => changeMode("register")}>Регистрация</button>
            </div>
          )}
          <h1>{heading}</h1>
          <p className="auth-lead">{lead}</p>
          <form className="auth-form" onSubmit={submit} noValidate>
            {mode !== "reset" && (
              <label>
                Электронная почта
                <input
                  type="email"
                  name="email"
                  autoComplete="email"
                  inputMode="email"
                  autoCapitalize="none"
                  spellCheck={false}
                  maxLength={254}
                  required
                  placeholder="name@example.ru"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </label>
            )}
            {(mode === "login" || mode === "register" || mode === "reset") && (
              <label>
                {mode === "reset" ? "Новый пароль" : "Пароль"}
                <input
                  type="password"
                  name="password"
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  minLength={mode === "login" ? 1 : 12}
                  maxLength={128}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                {(mode === "register" || mode === "reset") && <small>От 12 до 128 символов. Сохрани пароль у себя.</small>}
              </label>
            )}
            {(mode === "register" || mode === "reset") && (
              <label>
                Повтори пароль
                <input
                  type="password"
                  name="password-confirm"
                  autoComplete="new-password"
                  minLength={12}
                  maxLength={128}
                  required
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                />
              </label>
            )}
            {mode === "verify" && (
              <label>
                Код из письма
                <input
                  type="text"
                  name="code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={12}
                  required
                  placeholder="000000"
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                />
              </label>
            )}
            {message && <p className="auth-message" role="status">{message}</p>}
            {error && <p className="auth-error" role="alert">{error}</p>}
            <button className="button auth-submit" type="submit" disabled={busy}>
              {busy
                ? "Подожди…"
                : mode === "login"
                  ? "Войти"
                  : mode === "register"
                    ? "Создать аккаунт"
                    : mode === "verify"
                      ? "Подтвердить"
                      : mode === "recover"
                        ? "Отправить код"
                        : "Сохранить пароль"}
            </button>
          </form>
          {mode === "login" && (
            <>
              <div className="auth-or"><span>или</span></div>
              <form className="google-signin-form" aria-label="Войти через Google">
                <button className="button button-secondary auth-google" type="submit">Продолжить с Google</button>
              </form>
              <button className="auth-link" type="button" onClick={() => changeMode("recover")}>Забыл пароль</button>
            </>
          )}
          {mode === "register" && (
            <p className="auth-note">Уже есть аккаунт? <button className="auth-link" type="button" onClick={() => changeMode("login")}>Войти</button></p>
          )}
          {mode === "verify" && (
            <div className="auth-links-row">
              <button className="auth-link" type="button" onClick={resend} disabled={busy}>Отправить код ещё раз</button>
              <button className="auth-link" type="button" onClick={() => changeMode(verifyType === "recovery" ? "recover" : "login")}>Назад</button>
            </div>
          )}
          {mode === "recover" && (
            <p className="auth-note"><button className="auth-link" type="button" onClick={() => changeMode("login")}>Вернуться ко входу</button></p>
          )}
          {mode === "reset" && (
            <p className="auth-note">После смены пароля войди с новыми данными.</p>
          )}
        </div>
        <p className="auth-footnote">© Bora · Português do Brasil</p>
      </section>
    </main>
  );
}
