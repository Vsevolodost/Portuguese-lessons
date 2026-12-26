import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowRight, Check } from "lucide-react";
import { PageHeading } from "./components";
import { request } from "./api";
import { useLearner } from "./store";
import {
  EXPERIENCE_OPTIONS,
  GOAL_OPTIONS,
  MINUTE_OPTIONS,
  normalizeExperience,
  normalizeGoal,
  normalizeMinutes,
} from "./profile-options";

type AvatarMeta = { avatar: { path: string; updatedAt: string; url: string } | null };

async function croppedWebp(file: File) {
  if (!file.type.startsWith("image/")) throw Error("Выбери файл изображения.");
  const bitmap = await createImageBitmap(file);
  try {
    const side = Math.min(bitmap.width, bitmap.height);
    if (side < 64) throw Error("Фото слишком маленькое. Выбери изображение побольше.");
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 512;
    const context = canvas.getContext("2d");
    if (!context) throw Error("Браузер не смог подготовить фотографию.");
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";
    context.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, 512, 512);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.86));
    if (!blob) throw Error("Не удалось подготовить фото. Попробуй другой файл.");
    if (blob.size > 2 * 1024 * 1024) throw Error("Фото слишком большое. Выбери изображение поменьше.");
    return new Uint8Array(await blob.arrayBuffer());
  } finally {
    bitmap.close();
  }
}

function toBase64(bytes: Uint8Array) {
  const chunk = 0x8000;
  let binary = "";
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
  }
  return btoa(binary);
}

export function Account() {
  const { user, update, saveBlocked } = useLearner();
  const [name, setName] = useState(user?.name || "");
  const [goal, setGoal] = useState(normalizeGoal(user?.goal || ""));
  const [minutes, setMinutes] = useState(normalizeMinutes(user?.minutes || ""));
  const [experience, setExperience] = useState(normalizeExperience(user?.experience || ""));
  const [email, setEmail] = useState("");
  const [profileNotice, setProfileNotice] = useState("");
  const [profileError, setProfileError] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarNotice, setAvatarNotice] = useState("");
  const [avatarError, setAvatarError] = useState("");
  const fileInput = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let alive = true;
    request<{ user: { email?: string } | null }>("/api/auth/session")
      .then((session) => { if (alive) setEmail(session.user?.email || ""); })
      .catch(() => {});
    fetch("/api/avatar?meta=1", { credentials: "same-origin", cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) return null;
        const data = await response.json() as AvatarMeta;
        if (alive && data.avatar?.url) setAvatarUrl(data.avatar.url);
      })
      .catch(() => {});
    return () => { alive = false; };
  }, [user?.name]);

  function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProfileNotice("");
    setProfileError("");
    if (saveBlocked) {
      setProfileError("Сохранение временно недоступно. Попробуй загрузить актуальную версию.");
      return;
    }
    const clean = name.trim().replace(/\s+/g, " ");
    if (clean.length < 2 || clean.length > 40) {
      setProfileError("Введи имя от 2 до 40 символов.");
      return;
    }
    update((draft) => {
      draft.name = clean;
      draft.goal = goal;
      draft.minutes = minutes;
      draft.experience = experience;
    });
    setName(clean);
    setProfileNotice("Профиль обновлён. Изменения сохраняются в аккаунте.");
  }

  async function uploadAvatar(file: File) {
    if (avatarBusy || saveBlocked) return;
    setAvatarBusy(true);
    setAvatarError("");
    setAvatarNotice("");
    try {
      const result = await request<AvatarMeta>("/api/avatar", {
        method: "POST",
        body: { image: toBase64(await croppedWebp(file)) },
      });
      if (!result.avatar?.url) throw Error("Не удалось сохранить фотографию.");
      setAvatarUrl(result.avatar.url);
      setAvatarNotice("Фото обновлено.");
      window.dispatchEvent(new Event("bora:avatar-changed"));
    } catch (error) {
      setAvatarError(error instanceof Error ? error.message : "Не удалось сохранить фото. Попробуй ещё раз.");
    } finally {
      setAvatarBusy(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  async function removeAvatar() {
    if (avatarBusy || saveBlocked) return;
    setAvatarBusy(true);
    setAvatarError("");
    setAvatarNotice("");
    try {
      await request("/api/avatar", { method: "DELETE" });
      setAvatarUrl("");
      setAvatarNotice("Фото удалено.");
      window.dispatchEvent(new Event("bora:avatar-changed"));
    } catch (error) {
      setAvatarError(error instanceof Error ? error.message : "Не удалось удалить фото. Попробуй ещё раз.");
    } finally {
      setAvatarBusy(false);
    }
  }

  async function signOut() {
    try { await request("/api/auth/logout", { method: "POST", body: {} }); }
    finally { window.location.reload(); }
  }

  const initial = (name.trim()[0] || "B").toUpperCase();
  const dirty = name.trim() !== (user?.name || "") || goal !== normalizeGoal(user?.goal || "") || minutes !== normalizeMinutes(user?.minutes || "") || experience !== normalizeExperience(user?.experience || "");

  return (
    <>
      <PageHeading
        title="Профиль и аккаунт"
        description="Имя, цель и фото хранятся в твоём аккаунте. Их можно менять в любой момент."
      />
      <div className="account-layout">
        <section className="account-card account-photo" aria-labelledby="account-photo-title">
          <span className="eyebrow">Sua identidade</span>
          <h2 id="account-photo-title">Твоё фото</h2>
          <p>Оно появляется в шапке Bora. Фото обрезается по центру до квадрата 512×512 и хранится в закрытом хранилище аккаунта.</p>
          <div className="account-avatar-preview">
            {avatarUrl ? <img src={avatarUrl} alt="Твоя фотография" width="144" height="144" /> : <span aria-hidden="true">{initial}</span>}
          </div>
          <input
            ref={fileInput}
            id="avatar-file"
            className="visually-hidden"
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
            onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadAvatar(file); }}
          />
          <div className="account-avatar-actions">
            <button type="button" className="button" disabled={avatarBusy || saveBlocked} onClick={() => fileInput.current?.click()}>
              {avatarBusy ? "Сохраняю…" : avatarUrl ? "Заменить фото" : "Загрузить фото"}
            </button>
            {avatarUrl && (
              <button type="button" className="button button-secondary" disabled={avatarBusy || saveBlocked} onClick={() => void removeAvatar()}>
                Удалить
              </button>
            )}
          </div>
          {avatarNotice && <p className="profile-notice" role="status"><Check size={16} aria-hidden="true" /> {avatarNotice}</p>}
          {avatarError && <p className="auth-error" role="alert">{avatarError}</p>}
        </section>

        <section className="account-card" aria-labelledby="account-profile-title">
          <span className="eyebrow">Seus dados</span>
          <h2 id="account-profile-title">Как тебе удобнее учиться</h2>
          <p>Эти настройки помогают Bora подбирать темп и темы. {email && <>Аккаунт: <b className="account-email">{email}</b>.</>}</p>
          <form className="account-form" onSubmit={saveProfile} noValidate>
            <label className="profile-field">
              Как тебя называть?
              <input name="profile-name" autoComplete="given-name" maxLength={40} value={name} onChange={(event) => setName(event.target.value)} />
            </label>
            <label className="profile-field">
              Цель обучения
              <select name="profile-goal" value={goal} onChange={(event) => setGoal(normalizeGoal(event.target.value))}>
                {GOAL_OPTIONS.map((item) => <option key={item.value} value={item.value}>{item.title}</option>)}
              </select>
            </label>
            <div className="profile-field-row">
              <label className="profile-field">
                Минут в день
                <select name="profile-minutes" value={minutes} onChange={(event) => setMinutes(normalizeMinutes(event.target.value))}>
                  {MINUTE_OPTIONS.map((item) => <option key={item.value} value={item.value}>{item.title}</option>)}
                </select>
              </label>
              <label className="profile-field">
                Опыт с португальским
                <select name="profile-experience" value={experience} onChange={(event) => setExperience(normalizeExperience(event.target.value))}>
                  {EXPERIENCE_OPTIONS.map((item) => <option key={item.value} value={item.value}>{item.title}</option>)}
                </select>
              </label>
            </div>
            {profileNotice && <p className="profile-notice" role="status"><Check size={16} aria-hidden="true" /> {profileNotice}</p>}
            {profileError && <p className="auth-error" role="alert">{profileError}</p>}
            <div className="account-form-actions">
              <button type="submit" className="button" disabled={saveBlocked || !dirty}>
                Сохранить профиль <ArrowRight size={17} aria-hidden="true" />
              </button>
              <button type="button" className="text-link" onClick={() => void signOut()}>Выйти из аккаунта</button>
            </div>
          </form>
        </section>
      </div>
    </>
  );
}
