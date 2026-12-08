import React from "react";
import { Clock, CheckCircle2, ArrowRight, ShieldCheck, FileCheck } from "lucide-react";
import Typography from "../../../components/ui/Typography";
import { getBusinessTypeName } from "../models/providerOnboardingModel";

/**
 * Trạng thái hiển thị sau khi hoàn tất gửi hồ sơ (Bước 3: Chờ xác nhận)
 * Hiển thị tóm tắt hồ sơ bao gồm Tên đơn vị, Người đại diện và tệp giấy phép đã đính kèm.
 */
export default function OnboardingSuccessState({
  formData,
  businessTypes = [],
  submissionInfo,
  onBackToAuth,
}) {
  const referenceCode = submissionInfo?.referenceCode || "STB-PRV-202688";
  const submittedAt = submissionInfo?.submittedAt || "Hôm nay";
  const businessTypeName = getBusinessTypeName(formData.business_type_id, businessTypes);

  const getAttachmentLabel = () => {
    const rawVal = formData.business_license_url;
    let list = [];

    if (Array.isArray(rawVal)) {
      list = rawVal.filter(Boolean);
    } else if (typeof rawVal === "string" && rawVal.trim().length > 0) {
      const trimmed = rawVal.trim();
      if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
        try {
          const parsed = JSON.parse(trimmed);
          list = Array.isArray(parsed) ? parsed.filter(Boolean) : [trimmed];
        } catch {
          list = [trimmed];
        }
      } else {
        list = [trimmed];
      }
    }

    if (list.length === 0) {
      if (Array.isArray(formData.license_files) && formData.license_files.length > 0) {
        const count = formData.license_files.length;
        const isPdf = formData.license_files.some(
          (f) => f?.type === "application/pdf" || f?.name?.endsWith(".pdf"),
        );
        return isPdf
          ? "Đã đính kèm 1 tài liệu PDF giấy phép kinh doanh"
          : `Đã đính kèm ${count} ảnh giấy phép kinh doanh`;
      }
      return "Đã đính kèm hồ sơ giấy phép kinh doanh";
    }

    const hasPdf = list.some(
      (item) =>
        typeof item === "string" &&
        (item.toLowerCase().includes(".pdf") || item.includes("data:application/pdf")),
    );

    if (hasPdf) {
      return "Đã đính kèm 1 tài liệu PDF giấy phép kinh doanh";
    }

    return `Đã đính kèm ${list.length} ảnh giấy phép kinh doanh`;
  };

  return (
    <div className="w-full max-w-xl mx-auto text-center py-4">
      {/* Icon trạng thái chờ duyệt */}
      <div className="relative inline-flex items-center justify-center mb-6">
        <div className="w-20 h-20 rounded-full bg-brand-light/70 text-brand-primary flex items-center justify-center shadow-lg shadow-brand-primary/10">
          <Clock className="w-10 h-10 animate-pulse" />
        </div>
        <div className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-emerald-500 text-white flex items-center justify-center border-2 border-surface-elevated">
          <CheckCircle2 className="w-4 h-4" />
        </div>
      </div>

      {/* Tiêu đề & Thông điệp */}
      <Typography variant="h1" className="text-2xl sm:text-3xl font-bold mb-3 text-ink-primary">
        Hồ sơ đã được gửi thành công!
      </Typography>
      <p className="text-base text-ink-subtle max-w-lg mx-auto leading-relaxed mb-8">
        Hệ thống đã ghi nhận hồ sơ khởi tạo đối tác của bạn. Đội ngũ kiểm duyệt Social Travel
        Booking sẽ thẩm định thông tin và gửi thông báo kích hoạt qua email trong vòng{" "}
        <strong className="text-ink-primary font-semibold">24 giờ làm việc</strong>.
      </p>

      {/* Khối tóm tắt thông tin hồ sơ đã nộp */}
      <div className="bg-surface-muted/50 rounded-xl border border-border-subtle p-6 text-left mb-8 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-border-subtle">
          <span className="text-xs uppercase tracking-wider text-ink-subtle font-semibold">
            Mã hồ sơ thẩm định
          </span>
          <span className="font-mono text-xs font-bold text-brand-primary bg-brand-light px-2.5 py-1 rounded">
            {referenceCode}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3 text-sm">
          <div>
            <span className="text-xs text-ink-subtle block mb-0.5">Tên cơ sở / Doanh nghiệp:</span>
            <span className="font-semibold text-ink-primary truncate block">
              {formData.business_name || "Chưa cập nhật"}
            </span>
          </div>

          <div>
            <span className="text-xs text-ink-subtle block mb-0.5">Người đại diện / Quản lý:</span>
            <span className="font-semibold text-ink-primary truncate block">
              {formData.representative_name || "Chưa cập nhật"}
            </span>
          </div>

          <div>
            <span className="text-xs text-ink-subtle block mb-0.5">Loại hình kinh doanh:</span>
            <span className="font-semibold text-ink-primary truncate block">
              {businessTypeName}
            </span>
          </div>

          <div>
            <span className="text-xs text-ink-subtle block mb-0.5">Hotline CSKH:</span>
            <span className="font-semibold text-ink-primary truncate block">
              {formData.phone || "Chưa cập nhật"}
            </span>
          </div>

          <div>
            <span className="text-xs text-ink-subtle block mb-0.5">Thời gian gửi:</span>
            <span className="font-semibold text-ink-primary block">{submittedAt}</span>
          </div>

          {formData.address && (
            <div className="col-span-2">
              <span className="text-xs text-ink-subtle block mb-0.5">Địa chỉ cơ sở:</span>
              <span className="text-ink-primary block text-xs sm:text-sm">{formData.address}</span>
            </div>
          )}

          {((Array.isArray(formData.business_license_url) &&
            formData.business_license_url.length > 0) ||
            (Array.isArray(formData.license_files) && formData.license_files.length > 0) ||
            (typeof formData.business_license_url === "string" &&
              formData.business_license_url.trim().length > 0)) && (
            <div className="col-span-2 pt-1">
              <span className="text-xs text-ink-subtle block mb-1">
                Hồ sơ giấy phép kinh doanh:
              </span>
              <div className="flex items-center gap-2 text-xs text-emerald-700 bg-emerald-50 px-2.5 py-1.5 rounded-lg border border-emerald-200 w-fit">
                <FileCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="font-medium">{getAttachmentLabel()}</span>
              </div>
            </div>
          )}
        </div>

        <div className="pt-3 border-t border-border-subtle flex items-center gap-2 text-xs text-amber-700 bg-amber-50/80 p-2.5 rounded-lg border border-amber-200">
          <ShieldCheck className="w-4 h-4 shrink-0 text-amber-600" />
          <span>
            Trạng thái: <strong>Đang chờ phê duyệt từ Ban quản trị</strong>
          </span>
        </div>
      </div>

      {/* Hành động tiếp theo */}
      <div className="space-y-3">
        <button
          type="button"
          onClick={onBackToAuth}
          className="w-full py-3.5 px-6 rounded-lg bg-brand-primary hover:bg-brand-hover text-white text-base font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-sm"
        >
          <span>Quay về trang đăng nhập</span>
          <ArrowRight className="w-4 h-4" />
        </button>

        <p className="text-xs text-ink-subtle pt-2">
          Cần hỗ trợ gấp? Vui lòng liên hệ hotline đối tác{" "}
          <strong className="text-ink-primary">1900 8892</strong> hoặc gửi email tới{" "}
          <strong className="text-ink-primary">partner@socialtravel.vn</strong>.
        </p>
      </div>
    </div>
  );
}
