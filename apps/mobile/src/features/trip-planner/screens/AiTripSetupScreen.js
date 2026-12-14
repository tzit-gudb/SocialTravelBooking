import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ArrowLeft, Minus, Plus, Sparkles, Trash2 } from "lucide-react-native";
import AppText from "../../../components/common/AppText";
import FloatingToast from "../../../components/common/FloatingToast";
import { useAuth } from "../../../hooks/useAuth";
import { colors, radius, spacing } from "../../../theme/tokens";
import {
  addDaysIso,
  FALLBACK_DESTINATIONS,
  formatBudgetInput,
  formatVndShort,
  formatVndWords,
  GROUP_TYPE_OPTIONS,
  parseVndDigits,
  QUICK_AI_PROMPTS,
  toIsoDate,
} from "../models/tripPlannerModel";
import tripPlannerApi from "../services/tripPlannerApi";
import DestinationAutocompleteInput from "../components/DestinationAutocompleteInput";

/**
 * Màn hình 2B: Tạo lịch trình bằng AI
 * - Chế độ 1 (Tùy chỉnh chi tiết): Autocomplete 63 địa điểm, hỗ trợ thêm nhiều chặng (đa địa điểm),
 *   nhập ngân sách định dạng VND tự động có dấu chấm & chữ đọc rõ ràng.
 * - Chế độ 2 (Mô tả nhanh): Hiểu cả câu mô tả đơn điểm lẫn đa điểm ("3 ngày Đà Nẵng và 3 ngày Huế").
 */
export default function AiTripSetupScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { isAuthenticated } = useAuth();

  const [mode, setMode] = useState("form"); // form | prompt
  const [meta, setMeta] = useState(null);
  const [destinations, setDestinations] = useState(FALLBACK_DESTINATIONS);

  // Hỗ trợ 1 hoặc nhiều chặng (đa địa điểm ngay trên Form)
  const [legs, setLegs] = useState([{ key: "leg-1", dest: FALLBACK_DESTINATIONS[0], days: 3 }]);

  const [startDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 2);
    return toIsoDate(d);
  });
  const [groupType, setGroupType] = useState("friends");
  const [travelers, setTravelers] = useState(4);
  const [budgetDigits, setBudgetDigits] = useState("8000000");
  const [maxPoisPerDay, setMaxPoisPerDay] = useState(4);
  const [vibeTags, setVibeTags] = useState(["food_local", "cafe_chill"]);
  const [avoidTags, setAvoidTags] = useState([]);
  const [promptText, setPromptText] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [toast, setToast] = useState(null);

  useEffect(() => {
    tripPlannerApi
      .getMeta()
      .then((res) => {
        if (res?.data) {
          setMeta(res.data);
          if (Array.isArray(res.data.destinations) && res.data.destinations.length > 0) {
            setDestinations(res.data.destinations);
          }
        }
      })
      .catch(() => {});
  }, []);

  const totalDays = useMemo(
    () => legs.reduce((acc, lg) => acc + Math.max(1, Number(lg.days || 1)), 0),
    [legs],
  );
  const budgetAmount = useMemo(() => parseVndDigits(budgetDigits), [budgetDigits]);

  const toggleTag = (list, setList, key) => {
    setList(list.includes(key) ? list.filter((x) => x !== key) : [...list, key]);
  };

  const handleUpdateLegDest = (legKey, destItem) => {
    setLegs((prev) => prev.map((lg) => (lg.key === legKey ? { ...lg, dest: destItem } : lg)));
  };

  const handleUpdateLegDays = (legKey, delta) => {
    setLegs((prev) =>
      prev.map((lg) => {
        if (lg.key !== legKey) return lg;
        return { ...lg, days: Math.max(1, Math.min(7, Number(lg.days || 1) + delta)) };
      }),
    );
  };

  const handleAddLeg = () => {
    if (legs.length >= 4) return;
    const usedSlugs = new Set(legs.map((l) => l.dest?.province_slug));
    const nextDest =
      destinations.find((d) => !usedSlugs.has(d.province_slug)) ||
      destinations[1] ||
      FALLBACK_DESTINATIONS[3];
    setLegs((prev) => [...prev, { key: `leg-${Date.now()}`, dest: nextDest, days: 2 }]);
  };

  const handleRemoveLeg = (legKey) => {
    if (legs.length <= 1) return;
    setLegs((prev) => prev.filter((lg) => lg.key !== legKey));
  };

  const handleGenerate = async () => {
    if (!isAuthenticated) {
      setToast({ type: "warning", message: "Vui lòng đăng nhập để tạo lịch trình bằng AI." });
      navigation.navigate("Auth");
      return;
    }

    if (mode === "prompt" && !promptText.trim()) {
      setToast({ type: "warning", message: "Hãy nhập mô tả chuyến đi bạn mong muốn." });
      return;
    }

    setIsGenerating(true);
    try {
      const endDate = addDaysIso(startDate, Math.max(0, totalDays - 1));
      const firstLeg = legs[0];
      const isMultiLeg = legs.length >= 2;
      const payload =
        mode === "form"
          ? {
              mode: "form",
              province_slug: firstLeg?.dest?.province_slug || "lam-dong",
              hub_slug: firstLeg?.dest?.hub_slug || null,
              legs: isMultiLeg
                ? legs.map((lg) => ({
                    province_slug: lg.dest?.province_slug || "da-nang",
                    hub_slug: lg.dest?.hub_slug || null,
                    days_count: Math.max(1, Math.min(7, Number(lg.days || 2))),
                  }))
                : undefined,
              start_date: startDate,
              end_date: endDate,
              days_count: Math.min(14, totalDays),
              travelers_count: travelers,
              group_type: groupType,
              budget_vnd: Math.max(500000, budgetAmount || 5000000),
              max_pois_per_day: maxPoisPerDay,
              vibe_tags: vibeTags,
              avoid_tags: avoidTags,
              save: true,
            }
          : {
              mode: "prompt",
              prompt: promptText.trim(),
              start_date: startDate,
              save: true,
            };

      const res = await tripPlannerApi.aiGenerate(payload);
      const created = res?.data?.itinerary;
      if (created?.id) {
        navigation.replace("TripDetail", { itineraryId: created.id, initialItinerary: created });
      }
    } catch (err) {
      setToast({
        type: "error",
        message: err?.message || "Không thể tạo lịch trình lúc này, vui lòng thử lại.",
      });
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <View style={styles.topBar}>
        <Pressable onPress={() => navigation.goBack()} style={styles.backBtn}>
          <ArrowLeft size={20} color={colors.inkPrimary} />
        </Pressable>
        <AppText style={styles.topTitle}>Tạo lịch trình bằng AI</AppText>
        <View style={{ width: 42 }} />
      </View>

      <View style={styles.modeSwitchWrap}>
        <View style={styles.modeSwitch}>
          <Pressable
            onPress={() => setMode("form")}
            style={[styles.modeBtn, mode === "form" && styles.modeBtnActive]}
          >
            <AppText style={[styles.modeText, mode === "form" && styles.modeTextActive]}>
              Tùy chỉnh chi tiết
            </AppText>
          </Pressable>
          <Pressable
            onPress={() => setMode("prompt")}
            style={[styles.modeBtn, mode === "prompt" && styles.modeBtnActive]}
          >
            <AppText style={[styles.modeText, mode === "prompt" && styles.modeTextActive]}>
              Mô tả nhanh
            </AppText>
          </Pressable>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.body}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {mode === "form" ? (
          <>
            <View style={{ gap: 12, zIndex: 40 }}>
              <View style={styles.sectionTitleRow}>
                <AppText style={styles.label}>Điểm đến của bạn ({totalDays} ngày)</AppText>
                {legs.length < 4 ? (
                  <Pressable onPress={handleAddLeg} style={styles.addLegBtn}>
                    <Plus size={13} color={colors.brandPrimary} />
                    <AppText style={styles.addLegText}>Thêm chặng</AppText>
                  </Pressable>
                ) : null}
              </View>

              {legs.map((lg, idx) => (
                <View key={lg.key} style={[styles.legCard, { zIndex: 40 - idx * 5 }]}>
                  <View style={styles.legHeader}>
                    <AppText style={styles.legTitle}>
                      {legs.length > 1 ? `Chặng ${idx + 1}` : "Điểm đến chính"}
                    </AppText>
                    {legs.length > 1 ? (
                      <Pressable onPress={() => handleRemoveLeg(lg.key)} hitSlop={8}>
                        <Trash2 size={15} color={colors.statusDanger} />
                      </Pressable>
                    ) : null}
                  </View>

                  <DestinationAutocompleteInput
                    destinations={destinations}
                    value={lg.dest}
                    onSelect={(item) => handleUpdateLegDest(lg.key, item)}
                  />

                  <View style={styles.legDaysRow}>
                    <AppText style={styles.helper}>Số ngày tại điểm này:</AppText>
                    <View style={styles.miniStepper}>
                      <Pressable
                        onPress={() => handleUpdateLegDays(lg.key, -1)}
                        style={styles.stepBtn}
                      >
                        <Minus size={14} color={colors.inkPrimary} />
                      </Pressable>
                      <AppText style={styles.stepVal}>{lg.days} ngày</AppText>
                      <Pressable
                        onPress={() => handleUpdateLegDays(lg.key, 1)}
                        style={styles.stepBtn}
                      >
                        <Plus size={14} color={colors.inkPrimary} />
                      </Pressable>
                    </View>
                  </View>
                </View>
              ))}
            </View>

            <View style={styles.field}>
              <AppText style={styles.label}>Bạn đi cùng ai? & Số người</AppText>
              <View style={styles.chipWrap}>
                {GROUP_TYPE_OPTIONS.map((g) => {
                  const active = groupType === g.key;
                  return (
                    <Pressable
                      key={g.key}
                      onPress={() => {
                        setGroupType(g.key);
                        setTravelers(g.defaultCount);
                      }}
                      style={[styles.chip, active && styles.chipActive]}
                    >
                      <AppText style={[styles.chipText, active && styles.chipTextActive]}>
                        {g.label}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>
              <View style={styles.stepper}>
                <Pressable
                  onPress={() => setTravelers((v) => Math.max(1, v - 1))}
                  style={styles.stepBtn}
                >
                  <Minus size={15} color={colors.inkPrimary} />
                </Pressable>
                <AppText style={styles.stepVal}>{travelers} người</AppText>
                <Pressable
                  onPress={() => setTravelers((v) => Math.min(20, v + 1))}
                  style={styles.stepBtn}
                >
                  <Plus size={15} color={colors.inkPrimary} />
                </Pressable>
              </View>
            </View>

            <View style={styles.field}>
              <AppText style={styles.label}>Chi phí dự tính cho cả chuyến (VND)</AppText>
              <TextInput
                value={formatBudgetInput(budgetDigits)}
                onChangeText={(txt) => setBudgetDigits(txt.replace(/[^\d]/g, ""))}
                keyboardType="numeric"
                placeholder="8.000.000"
                style={styles.input}
              />
              {budgetAmount > 0 ? (
                <AppText style={styles.vndHelper}>
                  = {budgetAmount.toLocaleString("vi-VN")} ₫ ({formatVndWords(budgetAmount)})
                </AppText>
              ) : null}
              <View style={styles.chipWrap}>
                {[3000000, 5000000, 10000000, 15000000, 25000000].map((amt) => (
                  <Pressable
                    key={amt}
                    onPress={() => setBudgetDigits(String(amt))}
                    style={[styles.chip, budgetAmount === amt && styles.chipActive]}
                  >
                    <AppText
                      style={[styles.chipText, budgetAmount === amt && styles.chipTextActive]}
                    >
                      {formatVndShort(amt)}
                    </AppText>
                  </Pressable>
                ))}
              </View>
            </View>

            <View style={styles.field}>
              <AppText style={styles.label}>Số địa điểm muốn đi mỗi ngày</AppText>
              <View style={styles.rowPills}>
                {[3, 4, 5, 6].map((k) => {
                  const active = maxPoisPerDay === k;
                  return (
                    <Pressable
                      key={k}
                      onPress={() => setMaxPoisPerDay(k)}
                      style={[styles.numPill, active && styles.numPillActive]}
                    >
                      <AppText style={[styles.numPillText, active && styles.numPillTextActive]}>
                        {k} điểm
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {meta?.vibe_tags?.length > 0 ? (
              <View style={styles.field}>
                <AppText style={styles.label}>Phong cách trải nghiệm yêu thích</AppText>
                <View style={styles.chipWrap}>
                  {meta.vibe_tags.map((v) => {
                    const active = vibeTags.includes(v.key);
                    return (
                      <Pressable
                        key={v.key}
                        onPress={() => toggleTag(vibeTags, setVibeTags, v.key)}
                        style={[styles.chip, active && styles.chipActive]}
                      >
                        <AppText style={[styles.chipText, active && styles.chipTextActive]}>
                          {v.label}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : null}

            {meta?.avoid_tags?.length > 0 ? (
              <View style={styles.field}>
                <AppText style={styles.label}>Điều bạn muốn tránh (tùy chọn)</AppText>
                <View style={styles.chipWrap}>
                  {meta.avoid_tags.map((a) => {
                    const active = avoidTags.includes(a.key);
                    return (
                      <Pressable
                        key={a.key}
                        onPress={() => toggleTag(avoidTags, setAvoidTags, a.key)}
                        style={[styles.chip, active && styles.chipAvoidActive]}
                      >
                        <AppText style={[styles.chipText, active && styles.chipTextActive]}>
                          {a.label}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : null}
          </>
        ) : (
          <View style={{ gap: spacing.lg }}>
            <View style={styles.field}>
              <AppText style={styles.label}>Mô tả chuyến đi mong muốn của bạn</AppText>
              <AppText style={styles.helper}>
                Bạn có thể mô tả 1 điểm đến hoặc kết hợp nhiều tỉnh/thành phố (ví dụ: 3 ngày Đà Nẵng
                và 3 ngày Huế) — hệ thống sẽ tự chia chặng, chọn chỗ ở đúng từng địa điểm và tối ưu
                ngân sách cho bạn.
              </AppText>
              <TextInput
                value={promptText}
                onChangeText={setPromptText}
                placeholder="Ví dụ: Mình muốn tạo lịch trình 1 tuần cho nhóm bạn 6 người, 3 ngày đi Đà Nẵng và 3 ngày đi Huế, tổng chi phí 10tr..."
                placeholderTextColor={colors.inkSubtle}
                multiline
                numberOfLines={4}
                style={[styles.input, { minHeight: 118, textAlignVertical: "top", paddingTop: 12 }]}
              />
            </View>

            <View style={styles.field}>
              <AppText style={styles.label}>Hoặc chọn nhanh gợi ý mẫu</AppText>
              <View style={{ gap: 8 }}>
                {QUICK_AI_PROMPTS.map((sample) => (
                  <Pressable
                    key={sample}
                    onPress={() => setPromptText(sample)}
                    style={({ pressed }) => [styles.sampleCard, pressed && { opacity: 0.85 }]}
                  >
                    <AppText style={styles.sampleText}>{sample}</AppText>
                  </Pressable>
                ))}
              </View>
            </View>
          </View>
        )}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, spacing.base) }]}>
        <Pressable
          onPress={handleGenerate}
          disabled={isGenerating}
          style={({ pressed }) => [
            styles.submitBtn,
            isGenerating && { opacity: 0.7 },
            pressed && { opacity: 0.9 },
          ]}
        >
          {isGenerating ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Sparkles size={18} color="#FFFFFF" />
          )}
          <AppText style={styles.submitText}>
            {isGenerating ? "Đang gợi ý lịch trình phù hợp..." : "Tạo lịch trình ngay"}
          </AppText>
        </Pressable>
      </View>

      <FloatingToast
        visible={Boolean(toast)}
        tone={toast?.type || "info"}
        message={toast?.message || ""}
        onClose={() => setToast(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surfaceBase },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.sm,
    minHeight: 54,
    backgroundColor: colors.surfaceElevated,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
  },
  backBtn: { width: 42, height: 42, alignItems: "center", justifyContent: "center" },
  topTitle: { fontSize: 17, fontWeight: "700", color: colors.inkPrimary },
  modeSwitchWrap: {
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surfaceElevated,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
  },
  modeSwitch: {
    flexDirection: "row",
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.lg,
    padding: 4,
    gap: 4,
  },
  modeBtn: {
    flex: 1,
    minHeight: 38,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  modeBtnActive: { backgroundColor: colors.surfaceElevated },
  modeText: { fontSize: 13.5, fontWeight: "600", color: colors.inkSubtle },
  modeTextActive: { color: colors.brandPrimary, fontWeight: "700" },
  body: { padding: spacing.base, gap: spacing.lg, paddingBottom: 32 },
  sectionTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  addLegBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: colors.brandSubtle,
    borderWidth: 1,
    borderColor: colors.brandPrimary,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.full,
  },
  addLegText: { fontSize: 12, fontWeight: "700", color: colors.brandPrimary },
  legCard: {
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: radius.xl,
    padding: spacing.md,
    gap: 10,
  },
  legHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  legTitle: { fontSize: 13, fontWeight: "700", color: colors.brandDark },
  legDaysRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  miniStepper: { flexDirection: "row", alignItems: "center", gap: 10 },
  field: { gap: 8 },
  label: { fontSize: 14, fontWeight: "700", color: colors.inkPrimary },
  helper: { fontSize: 13, lineHeight: 19, color: colors.inkSubtle },
  vndHelper: { fontSize: 12.5, fontWeight: "600", color: colors.brandDark },
  input: {
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    minHeight: 46,
    fontSize: 14.5,
    color: colors.inkPrimary,
  },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  chipActive: { backgroundColor: colors.brandPrimary, borderColor: colors.brandPrimary },
  chipAvoidActive: { backgroundColor: colors.statusDanger, borderColor: colors.statusDanger },
  chipText: { fontSize: 12.5, fontWeight: "600", color: colors.inkBody },
  chipTextActive: { color: "#FFFFFF" },
  stepper: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: radius.lg,
    padding: 6,
  },
  stepBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.surfaceMuted,
    alignItems: "center",
    justifyContent: "center",
  },
  stepVal: { fontSize: 14, fontWeight: "700", color: colors.inkPrimary },
  rowPills: { flexDirection: "row", gap: 8 },
  numPill: {
    flex: 1,
    minHeight: 40,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    alignItems: "center",
    justifyContent: "center",
  },
  numPillActive: { backgroundColor: colors.inkPrimary, borderColor: colors.inkPrimary },
  numPillText: { fontSize: 13, fontWeight: "600", color: colors.inkBody },
  numPillTextActive: { color: "#FFFFFF" },
  sampleCard: {
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  sampleText: { fontSize: 13.5, lineHeight: 19, color: colors.inkBody },
  footer: {
    padding: spacing.base,
    backgroundColor: colors.surfaceElevated,
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
  },
  submitBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: colors.brandPrimary,
    minHeight: 50,
    borderRadius: radius.lg,
  },
  submitText: { color: "#FFFFFF", fontSize: 15, fontWeight: "700" },
});
