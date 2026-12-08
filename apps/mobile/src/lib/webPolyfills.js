import { Alert, Platform } from "react-native";

/**
 * react-native-web leaves Alert.alert as a no-op.
 * Polyfill it on Web/iOS Safari PWA so confirmation dialogs (logout, cancel booking, delete post)
 * and informational alerts work seamlessly without rewriting every screen.
 */
if (Platform.OS === "web" && typeof window !== "undefined") {
  Alert.alert = (title, message = "", buttons = []) => {
    const fullText = [title, message].filter(Boolean).join("\n\n");

    if (!Array.isArray(buttons) || buttons.length === 0) {
      window.alert(fullText);
      return;
    }

    if (buttons.length === 1) {
      window.alert(fullText);
      buttons[0]?.onPress?.();
      return;
    }

    const cancelButton = buttons.find((b) => b?.style === "cancel");
    const confirmButton =
      buttons.find((b) => b?.style === "destructive") ||
      buttons.find((b) => b !== cancelButton) ||
      buttons[buttons.length - 1];

    const accepted = window.confirm(fullText);
    if (accepted) {
      confirmButton?.onPress?.();
    } else {
      cancelButton?.onPress?.();
    }
  };
}
