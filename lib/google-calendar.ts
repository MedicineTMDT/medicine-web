const GOOGLE_SCRIPT_URL = "https://accounts.google.com/gsi/client";
const CALENDAR_SCOPE = "https://www.googleapis.com/auth/calendar.events";

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (options: {
            client_id: string;
            scope: string;
            callback: (response: { access_token?: string; error?: string; error_description?: string }) => void;
            error_callback: (error: { type: string; message?: string }) => void;
          }) => { requestAccessToken: () => void };
        };
      };
    };
  }
}

export function loadGoogleIdentity(): Promise<void> {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${GOOGLE_SCRIPT_URL}"]`);
    if (existing) {
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener("error", () => reject(new Error("Không tải được Google OAuth.")), { once: true });
      if (window.google?.accounts?.oauth2) resolve();
      return;
    }
    const script = document.createElement("script");
    script.src = GOOGLE_SCRIPT_URL;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Không tải được Google OAuth."));
    document.head.appendChild(script);
  });
}

export async function requestCalendarAccessToken(): Promise<string> {
  const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
  if (!clientId) throw new Error("Thiếu NEXT_PUBLIC_GOOGLE_CLIENT_ID trong cấu hình frontend.");
  if (!window.google?.accounts?.oauth2) await loadGoogleIdentity();
  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2) throw new Error("Google OAuth chưa sẵn sàng. Vui lòng thử lại.");

  return new Promise((resolve, reject) => {
    let settled = false;
    const timeout = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(new Error("Đăng nhập Google quá thời gian chờ. Vui lòng thử lại."));
    }, 60_000);
    const finish = (result: string | Error) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeout);
      if (result instanceof Error) reject(result);
      else resolve(result);
    };
    const client = oauth2.initTokenClient({
      client_id: clientId,
      scope: CALENDAR_SCOPE,
      callback: (response) => {
        if (response.access_token) finish(response.access_token);
        else finish(new Error(response.error_description || response.error || "Không nhận được quyền truy cập Google Calendar."));
      },
      error_callback: (error) => {
        const message = error.type === "popup_closed"
          ? "Bạn đã đóng cửa sổ đăng nhập Google. Hãy nhấn nút để thử lại."
          : error.message || "Không thể hoàn tất đăng nhập Google. Hãy thử lại.";
        finish(new Error(message));
      },
    });
    try {
      client.requestAccessToken();
    } catch (error) {
      finish(error instanceof Error ? error : new Error("Không thể mở cửa sổ đăng nhập Google."));
    }
  });
}

export async function createCalendarEvent(
  accessToken: string,
  event: { summary: string; description: string; start: Date; end: Date },
): Promise<void> {
  const response = await fetch("https://www.googleapis.com/calendar/v3/calendars/primary/events", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      summary: event.summary,
      description: event.description,
      start: { dateTime: event.start.toISOString() },
      end: { dateTime: event.end.toISOString() },
    }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new Error(data?.error?.message || `Google Calendar trả về lỗi (${response.status}).`);
  }
}
