/**
 * Web / iOS Safari PWA implementation:
 * 1) Prefers Web Share API with File (lets iOS PWA users tap "Save Image" directly to Photos).
 * 2) Falls back to Blob <a download> on desktop/Android browsers.
 * 3) Falls back to opening the QR image in a new tab if CORS blocks fetch().
 */
export async function downloadQrImage(qrUrl, fileName) {
  if (typeof window !== "undefined") {
    try {
      const response = await fetch(qrUrl);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const blob = await response.blob();
      const mimeType = blob.type || "image/png";

      if (
        typeof File !== "undefined" &&
        typeof navigator !== "undefined" &&
        typeof navigator.share === "function"
      ) {
        const file = new File([blob], fileName, { type: mimeType });
        if (typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
          await navigator.share({
            files: [file],
            title: "Mã VietQR thanh toán",
          });
          return {
            saved: true,
            permissionDenied: false,
            title: "Đã mở bảng lưu ảnh QR",
            message: 'Chọn "Lưu hình ảnh" để lưu mã VietQR vào thư viện ảnh.',
          };
        }
      }

      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(objectUrl);
    } catch (err) {
      if (err?.name === "AbortError") {
        return {
          saved: false,
          permissionDenied: false,
          title: "Đã hủy lưu ảnh",
          message: "Bạn có thể bấm tải lại mã VietQR bất cứ lúc nào.",
        };
      }
      window.open(qrUrl, "_blank", "noopener,noreferrer");
    }
  }

  return {
    saved: true,
    permissionDenied: false,
    title: "Đã tải ảnh QR",
    message: "Mã VietQR đã được tải xuống thiết bị của bạn.",
  };
}
