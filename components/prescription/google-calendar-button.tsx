"use client";

import { Button } from "@/components/ui/button";
import { createCalendarEvent, loadGoogleIdentity, requestCalendarAccessToken } from "@/lib/google-calendar";
import { CalendarPlus, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";

type Intake = {
  id: string;
  time: string;
  info?: Array<Record<string, unknown>>;
};

type Props = {
  prescriptionName: string;
  intakes: Intake[];
};

export function GoogleCalendarButton({ prescriptionName, intakes }: Props) {
  const [isCreating, setIsCreating] = useState(false);
  const [isGoogleReady, setIsGoogleReady] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    loadGoogleIdentity()
      .then(() => setIsGoogleReady(true))
      .catch(() => setMessage("Không tải được Google OAuth. Hãy kiểm tra kết nối mạng và thử lại."));
  }, []);

  const handleCreate = async () => {
    const upcoming = intakes.filter((intake) => Number.isFinite(new Date(intake.time).getTime()) && new Date(intake.time) >= new Date());
    if (upcoming.length === 0) {
      setMessage("Đơn thuốc không có lần uống nào từ thời điểm hiện tại trở đi.");
      return;
    }

    setIsCreating(true);
    setMessage("");
    try {
      const token = await requestCalendarAccessToken();
      let created = 0;
      for (const intake of upcoming) {
        const start = new Date(intake.time);
        const drugs = (intake.info ?? []).map((drug) => {
          const name = typeof drug.drugName === "string" ? drug.drugName : "Thuốc";
          const quantity = drug.quantity ?? drug.total;
          return `${name}${quantity != null ? ` (số lượng: ${quantity})` : ""}`;
        });
        await createCalendarEvent(token, {
          summary: `Uống thuốc: ${drugs.join(", ") || prescriptionName}`,
          description: `Đơn thuốc: ${prescriptionName}\n${drugs.length ? `Thuốc: ${drugs.join(", ")}` : ""}`,
          start,
          end: new Date(start.getTime() + 30 * 60 * 1000),
        });
        created += 1;
      }
      setMessage(`Đã tạo ${created} sự kiện trên Google Calendar.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Không thể tạo lịch Google Calendar.");
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <div className="flex flex-col items-start gap-2 sm:items-end">
      <Button type="button" variant="outline" onClick={handleCreate} disabled={isCreating || !isGoogleReady || intakes.length === 0}>
        {isCreating ? <Loader2 className="h-4 w-4 animate-spin" /> : <CalendarPlus className="h-4 w-4" />}
        {isCreating ? "Đang tạo lịch..." : "Tạo lịch trên Google Calendar"}
      </Button>
      {message && <p role="status" className="max-w-sm text-xs text-muted-foreground sm:text-right">{message}</p>}
    </div>
  );
}
