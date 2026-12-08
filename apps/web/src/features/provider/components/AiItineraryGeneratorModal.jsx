import React, { useEffect, useRef, useState } from "react";
import { Check, CheckCircle2, Clock, Loader2, RefreshCw, Sparkles, X } from "lucide-react";
import Typography from "../../../components/ui/Typography";
import { useAuth } from "../../../hooks/useAuth";
import { echo } from "../../../lib/echo";
import providerServiceApi from "../services/providerServiceApi";

const AUDIENCE_OPTIONS = [
  "Gia đình & Trẻ nhỏ",
  "Cặp đôi nghỉ dưỡng",
  "Nhóm bạn trẻ khám phá",
  "Khách ưa mạo hiểm / Trekking",
  "Đoàn công ty / Team building",
];

const PACE_OPTIONS = [
  { id: "relaxed", label: "Nhẹ nhàng" },
  { id: "balanced", label: "Cân bằng" },
  { id: "packed", label: "Dày đặc" },
];

export default function AiItineraryGeneratorModal({
  isOpen,
  onClose,
  initialTourName = "",
  initialLocationName = "",
  existingDaysCount = 0,
  onApplySchedules,
}) {
  const { user } = useAuth();
  const activeRequestIdRef = useRef(null);

  const [days, setDays] = useState(Math.max(1, Math.min(14, existingDaysCount || 2)));
  const [tourName, setTourName] = useState(initialTourName);
  const [locationName, setLocationName] = useState(initialLocationName);
  const [departurePoint, setDeparturePoint] = useState("");
  const [desiredStops, setDesiredStops] = useState("");
  const [targetAudience, setTargetAudience] = useState(AUDIENCE_OPTIONS[2]);
  const [pace, setPace] = useState("balanced");
  const [notes, setNotes] = useState("");

  const [isGenerating, setIsGenerating] = useState(false);
  const [liveSteps, setLiveSteps] = useState([]);
  const [errorMessage, setErrorMessage] = useState("");
  const [generatedResult, setGeneratedResult] = useState(null);

  useEffect(() => {
    if (!isOpen || !user?.id) return undefined;

    const channel = echo.private(`user.${user.id}`);
    const handleAiProgress = (payload) => {
      if (payload?.feature !== "tour_itinerary") return;
      if (activeRequestIdRef.current && payload?.request_id !== activeRequestIdRef.current) {
        return;
      }

      setLiveSteps((prev) => {
        const nextEntry = {
          step: payload.step || prev.length + 1,
          stage: payload.stage || "composing",
          label: payload.label || "Đang thiết kế lịch trình...",
          detail: payload.detail || null,
        };
        if (prev.length > 0 && prev[prev.length - 1].label === nextEntry.label) {
          return prev;
        }
        return [...prev.slice(-5), nextEntry];
      });
    };

    channel.listen(".ai.progress.updated", handleAiProgress);

    return () => {
      channel.stopListening(".ai.progress.updated", handleAiProgress);
    };
  }, [isOpen, user?.id]);

  if (!isOpen) return null;

  const handleGenerate = async (forceRefresh = false) => {
    const cleanLocation = locationName.trim();
    if (!cleanLocation) {
      setErrorMessage("Vui lòng nhập điểm đến chính trước khi tạo lịch trình.");
      return;
    }

    const requestId = `ti-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    activeRequestIdRef.current = requestId;
    setErrorMessage("");
    setLiveSteps([
      {
        step: 0,
        stage: "analyzing",
        label: "Đang kết nối trợ lý thiết kế lịch trình AI...",
        detail: null,
      },
    ]);
    setIsGenerating(true);

    try {
      const res = await providerServiceApi.generateTourItinerary({
        days: Number(days),
        tour_name: tourName.trim() || undefined,
        location_name: cleanLocation,
        departure_point: departurePoint.trim() || undefined,
        desired_stops: desiredStops.trim() || undefined,
        target_audience: targetAudience,
        pace,
        notes: notes.trim() || undefined,
        force_refresh: forceRefresh,
        request_id: requestId,
      });

      setGeneratedResult(res?.data || null);
    } catch (err) {
      setErrorMessage(err?.message || "Không thể tạo lịch trình lúc này. Vui lòng thử lại.");
    } finally {
      activeRequestIdRef.current = null;
      setLiveSteps([]);
      setIsGenerating(false);
    }
  };

  const handleApply = () => {
    const schedules = generatedResult?.schedules;
    if (!Array.isArray(schedules) || schedules.length === 0) return;

    const normalized = schedules.map((item, idx) => ({
      day_number: idx + 1,
      title: item.title || `Ngày ${idx + 1}`,
      description: item.description || "",
      activities: Array.isArray(item.activities) ? item.activities : [],
    }));

    onApplySchedules?.(normalized);
    onClose?.();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4">
      <div className="w-full max-w-3xl max-h-[90vh] bg-surface-elevated rounded-2xl border border-border-subtle shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-border-subtle flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-brand-subtle text-brand-primary flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <Typography variant="h3" className="text-base font-bold text-ink-primary">
                AI Lập lịch trình Tour tự động
              </Typography>
              <Typography variant="caption" className="text-xs text-ink-subtle">
                Điền ý tưởng sơ bộ — AI đề xuất lịch trình từng ngày để bạn xem trước và chỉnh sửa.
              </Typography>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-ink-subtle hover:text-ink-primary hover:bg-surface-muted transition-colors cursor-pointer"
            aria-label="Đóng"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {errorMessage && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-status-danger text-sm font-medium">
              {errorMessage}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-ink-primary mb-1.5">
                Điểm đến chính <span className="text-status-danger">*</span>
              </label>
              <input
                type="text"
                value={locationName}
                onChange={(e) => setLocationName(e.target.value)}
                placeholder="VD: Đà Lạt, Đà Nẵng - Hội An, Phú Quốc..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-border-subtle bg-surface-base text-sm focus:outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/20"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink-primary mb-1.5">
                Số ngày hành trình <span className="text-status-danger">*</span>
              </label>
              <input
                type="number"
                min={1}
                max={14}
                value={days}
                onChange={(e) => setDays(Math.max(1, Math.min(14, Number(e.target.value) || 1)))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-border-subtle bg-surface-base text-sm focus:outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/20"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink-primary mb-1.5">
                Tên tour dự kiến
              </label>
              <input
                type="text"
                value={tourName}
                onChange={(e) => setTourName(e.target.value)}
                placeholder="VD: Tour Săn Mây & Cà Phê Đà Lạt 3N2Đ"
                className="w-full px-3.5 py-2.5 rounded-xl border border-border-subtle bg-surface-base text-sm focus:outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/20"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink-primary mb-1.5">
                Điểm khởi hành / Đón khách
              </label>
              <input
                type="text"
                value={departurePoint}
                onChange={(e) => setDeparturePoint(e.target.value)}
                placeholder="VD: Sân bay Đà Nẵng / Trung tâm TP"
                className="w-full px-3.5 py-2.5 rounded-xl border border-border-subtle bg-surface-base text-sm focus:outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/20"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink-primary mb-1.5">
                Đối tượng khách mục tiêu
              </label>
              <select
                value={targetAudience}
                onChange={(e) => setTargetAudience(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-border-subtle bg-surface-base text-sm focus:outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/20 cursor-pointer"
              >
                {AUDIENCE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink-primary mb-1.5">
                Nhịp độ lịch trình
              </label>
              <div className="grid grid-cols-3 gap-2">
                {PACE_OPTIONS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setPace(item.id)}
                    className={`py-2.5 px-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                      pace === item.id
                        ? "bg-brand-primary text-white border-brand-primary"
                        : "bg-surface-base text-ink-body border-border-subtle hover:border-brand-primary/40"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-ink-primary mb-1.5">
                Các điểm dừng chân mong muốn (tùy chọn)
              </label>
              <input
                type="text"
                value={desiredStops}
                onChange={(e) => setDesiredStops(e.target.value)}
                placeholder="VD: Đồi chè Cầu Đất, Thác Datanla, Chợ đêm Đà Lạt..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-border-subtle bg-surface-base text-sm focus:outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/20"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-ink-primary mb-1.5">
                Ghi chú thêm (ẩm thực, trải nghiệm đặc thù...)
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="VD: Bao gồm bữa trưa đặc sản địa phương, tối ngày 2 tự do khám phá..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-border-subtle bg-surface-base text-sm focus:outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/20 resize-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5">
            {generatedResult && (
              <button
                type="button"
                disabled={isGenerating}
                onClick={() => handleGenerate(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-border-subtle bg-surface-base hover:bg-surface-muted text-xs font-semibold text-ink-primary transition-colors cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isGenerating ? "animate-spin" : ""}`} />
                Tạo phương án khác
              </button>
            )}
            <button
              type="button"
              disabled={isGenerating}
              onClick={() => handleGenerate(false)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-primary hover:bg-brand-hover text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Đang thiết kế lịch trình...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  {generatedResult ? "Tạo lại theo thông số mới" : "Tạo lịch trình bằng AI"}
                </>
              )}
            </button>
          </div>

          {/* Realtime Live Progress Steps via Laravel Reverb */}
          {isGenerating && liveSteps.length > 0 && (
            <div className="p-4 rounded-xl bg-surface-base border border-border-subtle space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-ink-primary pb-2 border-b border-border-subtle">
                <Sparkles className="w-3.5 h-3.5 text-brand-primary" />
                <span>Tiến trình thiết kế trực tiếp</span>
              </div>
              <ul className="space-y-2">
                {liveSteps.map((entry, idx) => {
                  const isCurrent = idx === liveSteps.length - 1;
                  return (
                    <li key={`${entry.step}-${idx}`} className="flex items-start gap-2.5 text-xs">
                      {isCurrent ? (
                        <Loader2 className="w-4 h-4 text-brand-primary animate-spin shrink-0 mt-0.5" />
                      ) : (
                        <CheckCircle2 className="w-4 h-4 text-status-success shrink-0 mt-0.5" />
                      )}
                      <div>
                        <p
                          className={
                            isCurrent
                              ? "font-semibold text-ink-primary"
                              : "font-medium text-ink-subtle"
                          }
                        >
                          {entry.label}
                        </p>
                        {entry.detail && (
                          <p className="text-[11px] text-brand-primary mt-0.5">{entry.detail}</p>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {/* Preview Generated Schedules */}
          {Array.isArray(generatedResult?.schedules) && generatedResult.schedules.length > 0 && (
            <div className="pt-4 border-t border-border-subtle space-y-3.5">
              <div className="flex items-center justify-between">
                <Typography variant="body-sm" className="font-bold text-ink-primary">
                  Bản xem trước ({generatedResult.schedules.length} ngày)
                </Typography>
                {generatedResult.telemetry && (
                  <span className="text-[11px] text-ink-subtle tabular-nums">
                    {generatedResult.from_cache
                      ? "Tải từ bộ nhớ đệm"
                      : `${generatedResult.telemetry.total_tokens} tokens · ${(
                          generatedResult.telemetry.latency_ms / 1000
                        ).toFixed(1)}s`}
                  </span>
                )}
              </div>

              <div className="space-y-3">
                {generatedResult.schedules.map((day) => (
                  <div
                    key={day.day_number}
                    className="p-4 rounded-xl bg-surface-base border border-border-subtle space-y-2.5"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="px-2.5 py-0.5 rounded-full bg-brand-primary text-white text-xs font-bold shrink-0">
                        Ngày {day.day_number}
                      </span>
                      <span className="text-sm font-bold text-ink-primary">{day.title}</span>
                    </div>
                    {day.description && (
                      <p className="text-xs text-ink-subtle leading-relaxed">{day.description}</p>
                    )}

                    {Array.isArray(day.activities_structured) &&
                      day.activities_structured.length > 0 && (
                        <ul className="space-y-1.5 pt-1">
                          {day.activities_structured.map((act, idx) => (
                            <li
                              key={`${day.day_number}-${idx}`}
                              className="flex items-start gap-2.5 text-xs text-ink-body"
                            >
                              {act.time && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-brand-subtle text-brand-primary font-semibold shrink-0 tabular-nums">
                                  <Clock className="w-3 h-3" />
                                  {act.time}
                                </span>
                              )}
                              <span>
                                <strong className="text-ink-primary">{act.stop_name}</strong>
                                {act.description ? ` — ${act.description}` : ""}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-border-subtle bg-surface-base flex items-center justify-between gap-3">
          <span className="text-xs text-ink-subtle">
            Sau khi áp dụng, bạn vẫn có thể chỉnh sửa từng mốc giờ và hoạt động trước khi lưu.
          </span>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-border-subtle bg-surface-elevated text-xs font-semibold text-ink-body hover:text-ink-primary cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="button"
              disabled={!generatedResult?.schedules?.length}
              onClick={handleApply}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Check className="w-4 h-4" />
              Áp dụng vào biểu mẫu
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
