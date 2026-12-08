import * as FileSystem from "expo-file-system/legacy";
import * as MediaLibrary from "expo-media-library";

/**
 * Native (iOS / Android) implementation: downloads VietQR image and saves to photo gallery.
 */
export async function downloadQrImage(qrUrl, fileName) {
  const permission = await MediaLibrary.requestPermissionsAsync();
  if (!permission.granted) {
    return {
      saved: false,
      permissionDenied: true,
      title: "Cần quyền truy cập ảnh",
      message: "Vui lòng cấp quyền lưu ảnh để tải mã VietQR về thư viện.",
    };
  }

  const targetUri = `${FileSystem.cacheDirectory}${fileName}`;
  const downloaded = await FileSystem.downloadAsync(qrUrl, targetUri);
  await MediaLibrary.saveToLibraryAsync(downloaded.uri);

  return {
    saved: true,
    permissionDenied: false,
    title: "Đã lưu ảnh QR",
    message: "Mã VietQR đã được lưu vào thư viện ảnh trên thiết bị.",
  };
}
