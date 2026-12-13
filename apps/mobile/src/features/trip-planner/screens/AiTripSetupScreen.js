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
import { ArrowLeft, Minus, Plus, Search, Sparkles } from "lucide-react-native";
import AppText from "../../../components/common/AppText";
import FloatingToast from "../../../components/common/FloatingToast";
import { useAuth } from "../../../hooks/useAuth";
import { colors, radius, spacing } from "../../../theme/tokens";
import {
  addDaysIso,
  formatVndShort,
  GROUP_TYPE_OPTIONS,
  POPULAR_PROVINCE_CENTERS,
  QUICK_AI_PROMPTS,
  toIsoDate,
} from "../models/tripPlannerModel";
import tripPlannerApi from "../services/tripPlannerApi";

/**
 * Màn hình 2B: Tạo lịch trình bằng AI
 * - Chế độ 1 (Mặc định): Tùy chỉnh chi tiết (Form tách nhãn sẵn -> gửi thẳng sang bộ ghép lịch trình chính xác 100%).
 * - Chế độ 2: Nhập mô tả nhanh bằng ngôn ngữ tự nhiên (1 câu tiếng Việt).
 * - Hoàn toàn sử dụng ngôn ngữ thân thiện khách hàng (0 thuật ngữ kỹ thuật).
 */
export default function AiTripSetupScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { isAuthenticated } = useAuth();

  const [mode, setMode] = useState("form"); // form | prompt
  const [meta, setMeta] = useState(null);
  const [provSearch, setProvSearch] = useState("");
  const [provinceSlug, setProvinceSlug] = useState("lam-dong");
  const [daysCount, setDaysCount] = useState(3);
  const [startDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 2);
    return toIsoDate(d);
  });
  const [groupType, setGroupType] = useState("friends");
  const [travelers, setTravelers] = useState(4);
  const [budgetStr, setBudgetStr] = useState("8000000");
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
        if (res?.data) setMeta(res.data);
      })
      .catch(() => {});
  }, []);

  const filteredProvinces = useMemo(() => {
    const list =
      meta?.provinces?.length > 0
        ? meta.provinces
        : Object.entries(POPULAR_PROVINCE_CENTERS).map(([slug, info]) => ({
            slug,
            name: info.name,
          }));
    const q = provSearch.trim().toLowerCase();
    if (!q) return list.slice(0, 12);
    return list.filter(
      (p) =>
        String(p.name || "")
          .toLowerCase()
          .includes(q) ||
        String(p.slug || "").includes(q) ||
        (Array.isArray(p.aliases) && p.aliases.some((a) => String(a).toLowerCase().includes(q))),
    );
  }, [meta, provSearch]);

  const toggleTag = (list, setList, key) => {
    setList(list.includes(key) ? list.filter((x) => x !== key) : [...list, key]);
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
      const endDate = addDaysIso(startDate, Math.max(0, daysCount - 1));
      const payload =
        mode === "form"
          ? {
              mode: "form",
              province_slug: provinceSlug,
              hub_slug: POPULAR_PROVINCE_CENTERS[provinceSlug]?.hub || null,
              start_date: startDate,
              end_date: endDate,
              days_count: daysCount,
              travelers_count: travelers,
              group_type: groupType,
              budget_vnd: Math.max(
                500000,
                Number(String(budgetStr).replace(/[^\d]/g, "")) || 5000000,
              ),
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

      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        {mode === "form" ? (
          <>
            <View style={styles.field}>
              <AppText style={styles.label}>Điểm đến của bạn</AppText>
              <View style={styles.searchBox}>
                <Search size={16} color={colors.inkSubtle} />
                <TextInput
                  value={provSearch}
                  onChangeText={setProvSearch}
                  placeholder="Tìm tỉnh / thành phố..."
                  placeholderTextColor={colors.inkSubtle}
                  style={styles.searchInput}
                />
              </View>
              <View style={styles.chipWrap}>
                {filteredProvinces.map((p) => {
                  const active = provinceSlug === p.slug;
                  return (
                    <Pressable
                      key={p.slug}
                      onPress={() => setProvinceSlug(p.slug)}
                      style={[styles.chip, active && styles.chipActive]}
                    >
                      <AppText style={[styles.chipText, active && styles.chipTextActive]}>
                        {p.name.replace(/^(Thành phố |Tỉnh )/, "")}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={styles.row2}>
              <View style={[styles.field, { flex: 1 }]}>
                <AppText style={styles.label}>Số ngày</AppText>
                <View style={styles.stepper}>
                  <Pressable
                    onPress={() => setDaysCount((d) => Math.max(1, d - 1))}
                    style={styles.stepBtn}
                  >
                    <Minus size={15} color={colors.inkPrimary} />
                  </Pressable>
                  <AppText style={styles.stepVal}>{daysCount} ngày</AppText>
                  <Pressable
                    onPress={() => setDaysCount((d) => Math.min(7, d + 1))}
                    style={styles.stepBtn}
                  >
                    <Plus size={15} color={colors.inkPrimary} />
                  </Pressable>
                </View>
              </View>

              <View style={[styles.field, { flex: 1 }]}>
                <AppText style={styles.label}>Số người</AppText>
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
            </View>

            <View style={styles.field}>
              <AppText style={styles.label}>Bạn đi cùng ai?</AppText>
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
            </View>

            <View style={styles.field}>
              <AppText style={styles.label}>Chi phí dự tính cho cả chuyến (VND)</AppText>
              <TextInput
                value={budgetStr}
                onChangeText={setBudgetStr}
                keyboardType="numeric"
                style={styles.input}
              />
              <View style={styles.chipWrap}>
                {[3000000, 5000000, 10000000, 15000000, 25000000].map((amt) => (
                  <Pressable
                    key={amt}
                    onPress={() => setBudgetStr(String(amt))}
                    style={[styles.chip, Number(budgetStr) === amt && styles.chipActive]}
                  >
                    <AppText
                      style={[styles.chipText, Number(budgetStr) === amt && styles.chipTextActive]}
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
                Hãy kể ngắn gọn bạn muốn đi đâu, mấy ngày, ngân sách bao nhiêu và thích hoạt động gì
                — hệ thống sẽ sắp xếp trọn bộ lộ trình để bạn tùy chỉnh thêm.
              </AppText>
              <TextInput
                value={promptText}
                onChangeText={setPromptText}
                placeholder="Ví dụ: Đi Đà Lạt 3 ngày 2 đêm 5 triệu cho 2 người, thích săn mây, cà phê view đẹp và ăn đồ nướng..."
                placeholderTextColor={colors.inkSubtle}
                multiline
                numberOfLines={4}
                style={[styles.input, { minHeight: 112, textAlignVertical: "top", paddingTop: 12 }]}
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
  field: { gap: 8 },
  label: { fontSize: 14, fontWeight: "700", color: colors.inkPrimary },
  helper: { fontSize: 13, lineHeight: 19, color: colors.inkSubtle },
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
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    minHeight: 44,
  },
  searchInput: { flex: 1, fontSize: 14, color: colors.inkPrimary },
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
  row2: { flexDirection: "row", gap: 12 },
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
