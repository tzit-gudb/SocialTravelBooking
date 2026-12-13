import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { Trash2, X } from "lucide-react-native";
import AppText from "../../../components/common/AppText";
import Skeleton from "../../../components/common/Skeleton";
import { colors, radius, spacing } from "../../../theme/tokens";
import { CATEGORY_LABELS, formatVnd, SLOT_LABELS } from "../models/tripPlannerModel";

function SheetShell({ visible, title, onClose, children }) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.header}>
            <AppText style={styles.title} numberOfLines={1}>
              {title}
            </AppText>
            <Pressable onPress={onClose} style={styles.closeBtn} accessibilityLabel="Đóng">
              <X size={20} color={colors.inkPrimary} />
            </Pressable>
          </View>
          {children}
        </View>
      </View>
    </Modal>
  );
}

export function EditStopModal({ stop, daysCount = 3, onClose, onSave }) {
  const [name, setName] = useState("");
  const [cost, setCost] = useState("0");
  const [duration, setDuration] = useState("60");
  const [startTime, setStartTime] = useState("09:00");
  const [dayNum, setDayNum] = useState(1);
  const [slot, setSlot] = useState("morning");
  const [notes, setNotes] = useState("");

  useEffect(() => {
    if (!stop) return;
    setName(stop.custom_name || "");
    setCost(String(stop.estimated_cost_vnd || 0));
    setDuration(String(stop.duration_min || 60));
    setStartTime(stop.start_time || "09:00");
    setDayNum(Number(stop.day_number || 1));
    setSlot(stop.time_slot || "morning");
    setNotes(stop.notes || "");
  }, [stop]);

  return (
    <SheetShell visible={Boolean(stop)} title="Chỉnh sửa điểm dừng" onClose={onClose}>
      <ScrollView contentContainerStyle={styles.body}>
        <AppText style={styles.label}>Tên địa điểm</AppText>
        <TextInput value={name} onChangeText={setName} style={styles.input} />

        <View style={styles.row2}>
          <View style={{ flex: 1, gap: 4 }}>
            <AppText style={styles.label}>Chi phí dự trù (VND)</AppText>
            <TextInput
              value={cost}
              onChangeText={setCost}
              keyboardType="numeric"
              style={styles.input}
            />
          </View>
          <View style={{ flex: 1, gap: 4 }}>
            <AppText style={styles.label}>Thời lượng (phút)</AppText>
            <TextInput
              value={duration}
              onChangeText={setDuration}
              keyboardType="numeric"
              style={styles.input}
            />
          </View>
        </View>

        <AppText style={styles.label}>Ngày</AppText>
        <View style={styles.wrapRow}>
          {Array.from({ length: Math.max(daysCount, dayNum) }, (_, i) => i + 1).map((d) => (
            <Pressable
              key={d}
              onPress={() => setDayNum(d)}
              style={[styles.pill, dayNum === d && styles.pillActive]}
            >
              <AppText style={[styles.pillText, dayNum === d && styles.pillTextActive]}>
                Ngày {d}
              </AppText>
            </Pressable>
          ))}
        </View>

        <AppText style={styles.label}>Khung giờ</AppText>
        <View style={styles.wrapRow}>
          {Object.entries(SLOT_LABELS).map(([k, lbl]) => (
            <Pressable
              key={k}
              onPress={() => setSlot(k)}
              style={[styles.pill, slot === k && styles.pillActive]}
            >
              <AppText style={[styles.pillText, slot === k && styles.pillTextActive]}>
                {lbl}
              </AppText>
            </Pressable>
          ))}
        </View>

        <AppText style={styles.label}>Giờ dự kiến (HH:MM) & Ghi chú</AppText>
        <TextInput
          value={startTime}
          onChangeText={setStartTime}
          placeholder="09:00"
          style={styles.input}
        />
        <TextInput
          value={notes}
          onChangeText={setNotes}
          placeholder="Ghi chú riêng (món nên gọi, lưu ý gửi xe...)"
          multiline
          style={[styles.input, { minHeight: 68, textAlignVertical: "top" }]}
        />

        <Pressable
          onPress={() =>
            onSave?.({
              custom_name: name.trim() || stop?.custom_name,
              estimated_cost_vnd: Math.max(0, Number(cost.replace(/[^\d]/g, "")) || 0),
              duration_min: Math.max(15, Number(duration) || 60),
              start_time: startTime.trim() || "09:00",
              day_number: dayNum,
              time_slot: slot,
              notes: notes.trim() || null,
            })
          }
          style={styles.primaryBtn}
        >
          <AppText style={styles.primaryBtnText}>Lưu thay đổi</AppText>
        </Pressable>
      </ScrollView>
    </SheetShell>
  );
}

export function CustomPinModal({ coord, onClose, onConfirm }) {
  const [name, setName] = useState("");
  const [category, setCategory] = useState("attraction");
  const [cost, setCost] = useState("0");
  const [notes, setNotes] = useState("");

  useEffect(() => {
    if (coord) {
      setName("");
      setCategory("attraction");
      setCost("0");
      setNotes("");
    }
  }, [coord]);

  return (
    <SheetShell visible={Boolean(coord)} title="Ghim địa điểm tùy chỉnh" onClose={onClose}>
      <View style={styles.body}>
        {coord ? (
          <AppText style={styles.coordHint}>
            Tọa độ đã chọn: {coord.lat}, {coord.lng}
          </AppText>
        ) : null}

        <AppText style={styles.label}>Tên địa điểm *</AppText>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="Ví dụ: Quán nướng hẻm nhỏ, Điểm ngắm bình minh..."
          style={styles.input}
        />

        <AppText style={styles.label}>Loại hình</AppText>
        <View style={styles.wrapRow}>
          {Object.entries(CATEGORY_LABELS)
            .filter(([k]) => k !== "stb_service")
            .map(([k, lbl]) => (
              <Pressable
                key={k}
                onPress={() => setCategory(k)}
                style={[styles.pill, category === k && styles.pillActive]}
              >
                <AppText style={[styles.pillText, category === k && styles.pillTextActive]}>
                  {lbl}
                </AppText>
              </Pressable>
            ))}
        </View>

        <AppText style={styles.label}>Chi phí dự trù / người (VND)</AppText>
        <TextInput
          value={cost}
          onChangeText={setCost}
          keyboardType="numeric"
          style={styles.input}
        />

        <AppText style={styles.label}>Ghi chú</AppText>
        <TextInput
          value={notes}
          onChangeText={setNotes}
          placeholder="Tùy chọn"
          style={styles.input}
        />

        <Pressable
          disabled={!name.trim()}
          onPress={() =>
            onConfirm?.({
              name: name.trim(),
              poi_category: category,
              estimated_cost_vnd: Math.max(0, Number(cost.replace(/[^\d]/g, "")) || 0),
              notes: notes.trim() || null,
            })
          }
          style={[styles.primaryBtn, !name.trim() && { opacity: 0.45 }]}
        >
          <AppText style={styles.primaryBtnText}>Thêm ghim vào lịch trình</AppText>
        </Pressable>
      </View>
    </SheetShell>
  );
}

export function AlternativesModal({
  targetStop,
  alternatives = [],
  isLoading = false,
  onClose,
  onSelect,
}) {
  return (
    <SheetShell
      visible={Boolean(targetStop)}
      title={targetStop ? `Đổi điểm gần "${targetStop.custom_name}"` : "Điểm thay thế"}
      onClose={onClose}
    >
      <ScrollView contentContainerStyle={styles.body}>
        {isLoading ? (
          <View style={{ gap: 10 }}>
            {[1, 2, 3].map((k) => (
              <Skeleton key={k} width="100%" height={74} borderRadius={12} />
            ))}
          </View>
        ) : alternatives.length === 0 ? (
          <AppText style={styles.emptyText}>
            Chưa tìm được điểm thay thế phù hợp quanh tuyến đường này.
          </AppText>
        ) : (
          alternatives.map((alt) => (
            <Pressable
              key={alt.external_id || alt.name}
              onPress={() => onSelect?.(alt)}
              style={({ pressed }) => [styles.altCard, pressed && { opacity: 0.85 }]}
            >
              <View style={{ flex: 1, gap: 3 }}>
                <AppText style={styles.altName}>{alt.name}</AppText>
                <AppText style={styles.altMeta}>
                  Lệch tuyến ~{alt.detour_km} km · {formatVnd(alt.estimated_cost_vnd)}
                  {alt.cost_diff_vnd !== 0
                    ? ` (${alt.cost_diff_vnd > 0 ? "+" : ""}${Math.round(alt.cost_diff_vnd / 1000)}k)`
                    : ""}
                </AppText>
                {alt.ai_reason ? <AppText style={styles.altReason}>{alt.ai_reason}</AppText> : null}
              </View>
              <View style={styles.swapBadge}>
                <AppText style={styles.swapBadgeText}>Chọn</AppText>
              </View>
            </Pressable>
          ))
        )}
      </ScrollView>
    </SheetShell>
  );
}

export function SavedTripsModal({
  visible,
  trips = [],
  isLoading = false,
  onClose,
  onSelect,
  onDelete,
  onCreateNew,
}) {
  return (
    <SheetShell visible={visible} title="Lịch trình của tôi" onClose={onClose}>
      <ScrollView contentContainerStyle={styles.body}>
        <Pressable onPress={onCreateNew} style={styles.outlineBtn}>
          <AppText style={styles.outlineBtnText}>+ Tạo lịch trình trắng mới</AppText>
        </Pressable>

        {isLoading ? (
          <View style={{ gap: 10 }}>
            {[1, 2, 3].map((k) => (
              <Skeleton key={k} width="100%" height={68} borderRadius={12} />
            ))}
          </View>
        ) : trips.length === 0 ? (
          <AppText style={styles.emptyText}>Bạn chưa lưu lịch trình nào.</AppText>
        ) : (
          trips.map((trip) => (
            <View key={trip.id} style={styles.savedRow}>
              <Pressable onPress={() => onSelect?.(trip.id)} style={{ flex: 1, gap: 3 }}>
                <AppText style={styles.altName}>{trip.title}</AppText>
                <AppText style={styles.altMeta}>
                  {trip.province_name} · {trip.days_count} ngày · {trip.items_count} điểm ·{" "}
                  {Number(trip.total_distance_km || 0).toFixed(1)} km
                </AppText>
              </Pressable>
              <Pressable
                onPress={() => onDelete?.(trip.id)}
                style={styles.trashBtn}
                accessibilityLabel="Xóa"
              >
                <Trash2 size={16} color={colors.statusDanger} />
              </Pressable>
            </View>
          ))
        )}
      </ScrollView>
    </SheetShell>
  );
}

export function ShareTripModal({ visible, draft, isSharing = false, onClose, onConfirmShare }) {
  const [caption, setCaption] = useState("");

  useEffect(() => {
    if (visible && draft) {
      setCaption(
        `Chia sẻ lịch trình ${draft.title} mình vừa lên kế hoạch trên SocialTravelBooking!`,
      );
    }
  }, [visible, draft]);

  return (
    <SheetShell visible={visible} title="Chia sẻ lịch trình lên MXH" onClose={onClose}>
      <View style={styles.body}>
        <AppText style={styles.coordHint}>
          Bài viết sẽ tự động đính kèm tóm tắt {draft?.days_count || 1} ngày, danh sách điểm dừng,
          dự trù ngân sách và gắn liên kết dịch vụ STB (nếu có).
        </AppText>
        <AppText style={styles.label}>Lời dẫn bài viết</AppText>
        <TextInput
          value={caption}
          onChangeText={setCaption}
          multiline
          numberOfLines={4}
          style={[styles.input, { minHeight: 96, textAlignVertical: "top" }]}
        />
        <Pressable
          disabled={isSharing}
          onPress={() => onConfirmShare?.(caption)}
          style={[styles.primaryBtn, isSharing && { opacity: 0.7 }]}
        >
          {isSharing ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <AppText style={styles.primaryBtnText}>Đăng lên Mạng xã hội</AppText>
          )}
        </Pressable>
      </View>
    </SheetShell>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.55)",
    justifyContent: "center",
    alignItems: "center",
    padding: spacing.base,
  },
  card: {
    width: "100%",
    maxWidth: 460,
    maxHeight: "86%",
    backgroundColor: colors.surfaceElevated,
    borderRadius: radius.xl,
    overflow: "hidden",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
  },
  title: { fontSize: 16, fontWeight: "700", color: colors.inkPrimary, flex: 1 },
  closeBtn: { width: 38, height: 38, alignItems: "center", justifyContent: "center" },
  body: { padding: spacing.base, gap: 10 },
  label: { fontSize: 12.5, fontWeight: "600", color: colors.inkSubtle },
  coordHint: {
    fontSize: 12.5,
    color: colors.brandDark,
    backgroundColor: colors.brandSubtle,
    padding: 10,
    borderRadius: radius.md,
  },
  input: {
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    color: colors.inkPrimary,
    backgroundColor: "#FFFFFF",
  },
  row2: { flexDirection: "row", gap: 10 },
  wrapRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  pill: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  pillActive: { backgroundColor: colors.brandPrimary, borderColor: colors.brandPrimary },
  pillText: { fontSize: 12, fontWeight: "600", color: colors.inkBody },
  pillTextActive: { color: "#FFFFFF" },
  primaryBtn: {
    backgroundColor: colors.brandPrimary,
    minHeight: 46,
    borderRadius: radius.lg,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 6,
  },
  primaryBtnText: { color: "#FFFFFF", fontSize: 14, fontWeight: "700" },
  outlineBtn: {
    borderWidth: 1,
    borderColor: colors.brandPrimary,
    borderStyle: "dashed",
    minHeight: 44,
    borderRadius: radius.lg,
    alignItems: "center",
    justifyContent: "center",
  },
  outlineBtnText: { color: colors.brandPrimary, fontSize: 13.5, fontWeight: "700" },
  altCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    backgroundColor: colors.surfaceBase,
  },
  altName: { fontSize: 14, fontWeight: "700", color: colors.inkPrimary },
  altMeta: { fontSize: 12, color: colors.inkSubtle },
  altReason: { fontSize: 11.5, color: colors.brandDark },
  swapBadge: {
    backgroundColor: colors.brandPrimary,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.md,
  },
  swapBadgeText: { color: "#FFFFFF", fontSize: 12, fontWeight: "700" },
  savedRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  trashBtn: { width: 38, height: 38, alignItems: "center", justifyContent: "center" },
  emptyText: { fontSize: 13.5, color: colors.inkSubtle, textAlign: "center", paddingVertical: 16 },
});
