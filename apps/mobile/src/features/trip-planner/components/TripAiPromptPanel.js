import React from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { Sparkles } from "lucide-react-native";
import AppText from "../../../components/common/AppText";
import { colors, radius, spacing } from "../../../theme/tokens";
import { POPULAR_PROVINCE_CENTERS, QUICK_AI_PROMPTS } from "../models/tripPlannerModel";

export default function TripAiPromptPanel({
  meta,
  aiPrompt,
  onChangePrompt,
  aiForm,
  onChangeForm,
  isGenerating,
  aiLatencyMs,
  onGenerate,
}) {
  const vibes = meta?.vibe_tags || [];
  const avoids = meta?.avoid_tags || [];

  const toggleTag = (field, key) => {
    const curr = aiForm[field] || [];
    const next = curr.includes(key) ? curr.filter((x) => x !== key) : [...curr, key];
    onChangeForm({ ...aiForm, [field]: next });
  };

  return (
    <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
      <View style={styles.heroBox}>
        <AppText style={styles.title}>Nhờ AI tự huấn luyện dựng lịch trình</AppText>
        <AppText style={styles.subtitle}>
          Nhập yêu cầu tự nhiên bằng tiếng Việt — AI #1 (NLU), AI #2 (CatBoost) và AI #3 (TOPTW-B)
          sẽ chọn địa điểm thật, tối ưu tuyến đường và giữ đúng ngân sách để bạn tự do chỉnh sửa.
        </AppText>

        <TextInput
          value={aiPrompt}
          onChangeText={onChangePrompt}
          placeholder="Ví dụ: Đi Đà Lạt 3 ngày 2 đêm 5 triệu 2 người, thích săn mây cafe chill, mỗi ngày tối đa 4 điểm, tránh đông đúc..."
          placeholderTextColor={colors.inkSubtle}
          multiline
          numberOfLines={3}
          style={styles.promptInput}
        />

        <Pressable
          onPress={onGenerate}
          disabled={isGenerating}
          style={({ pressed }) => [
            styles.generateBtn,
            isGenerating && { opacity: 0.7 },
            pressed && { opacity: 0.9 },
          ]}
          accessibilityRole="button"
        >
          {isGenerating ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Sparkles size={17} color="#FFFFFF" />
          )}
          <AppText style={styles.generateBtnText}>
            {isGenerating ? "AI đang tối ưu lịch trình..." : "Tạo lịch trình lên bản đồ"}
          </AppText>
        </Pressable>

        {aiLatencyMs ? (
          <AppText style={styles.latencyNote}>
            Lần tạo gần nhất: {aiLatencyMs} ms (Self-Hosted AI)
          </AppText>
        ) : null}
      </View>

      <View style={styles.section}>
        <AppText style={styles.sectionTitle}>Gợi ý mẫu 1 chạm</AppText>
        <View style={styles.promptChips}>
          {QUICK_AI_PROMPTS.map((sample) => (
            <Pressable
              key={sample}
              onPress={() => onChangePrompt(sample)}
              style={({ pressed }) => [styles.sampleCard, pressed && { opacity: 0.8 }]}
            >
              <AppText style={styles.sampleText}>{sample}</AppText>
            </Pressable>
          ))}
        </View>
      </View>

      <View style={styles.section}>
        <AppText style={styles.sectionTitle}>Hoặc chọn nhanh tham số (tùy chọn)</AppText>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRow}
        >
          {Object.entries(POPULAR_PROVINCE_CENTERS).map(([slug, info]) => {
            const active = aiForm.province_slug === slug;
            return (
              <Pressable
                key={slug}
                onPress={() => onChangeForm({ ...aiForm, province_slug: active ? "" : slug })}
                style={[styles.chip, active && styles.chipActive]}
              >
                <AppText style={[styles.chipText, active && styles.chipTextActive]}>
                  {info.name.replace(/^(Thành phố |Tỉnh )/, "")}
                </AppText>
              </Pressable>
            );
          })}
        </ScrollView>

        <View style={styles.numericRow}>
          <View style={styles.numField}>
            <AppText style={styles.numLabel}>Số ngày</AppText>
            <View style={styles.stepper}>
              {[1, 2, 3, 4, 5].map((d) => (
                <Pressable
                  key={d}
                  onPress={() => onChangeForm({ ...aiForm, days_count: d })}
                  style={[styles.stepBtn, aiForm.days_count === d && styles.stepBtnActive]}
                >
                  <AppText
                    style={[styles.stepText, aiForm.days_count === d && styles.stepTextActive]}
                  >
                    {d}N
                  </AppText>
                </Pressable>
              ))}
            </View>
          </View>

          <View style={styles.numField}>
            <AppText style={styles.numLabel}>Điểm/ngày</AppText>
            <View style={styles.stepper}>
              {[3, 4, 5, 6].map((k) => (
                <Pressable
                  key={k}
                  onPress={() => onChangeForm({ ...aiForm, max_pois_per_day: k })}
                  style={[styles.stepBtn, aiForm.max_pois_per_day === k && styles.stepBtnActive]}
                >
                  <AppText
                    style={[
                      styles.stepText,
                      aiForm.max_pois_per_day === k && styles.stepTextActive,
                    ]}
                  >
                    {k}
                  </AppText>
                </Pressable>
              ))}
            </View>
          </View>
        </View>

        {vibes.length > 0 ? (
          <View style={styles.tagBlock}>
            <AppText style={styles.numLabel}>Phong cách mong muốn</AppText>
            <View style={styles.wrapRow}>
              {vibes.map((v) => {
                const active = (aiForm.vibe_tags || []).includes(v.key);
                return (
                  <Pressable
                    key={v.key}
                    onPress={() => toggleTag("vibe_tags", v.key)}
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

        {avoids.length > 0 ? (
          <View style={styles.tagBlock}>
            <AppText style={styles.numLabel}>Điều muốn tránh</AppText>
            <View style={styles.wrapRow}>
              {avoids.map((a) => {
                const active = (aiForm.avoid_tags || []).includes(a.key);
                return (
                  <Pressable
                    key={a.key}
                    onPress={() => toggleTag("avoid_tags", a.key)}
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
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: spacing.base,
    gap: spacing.lg,
    paddingBottom: 40,
  },
  heroBox: {
    backgroundColor: colors.brandSubtle,
    borderWidth: 1,
    borderColor: colors.brandLight,
    borderRadius: radius.xl,
    padding: spacing.base,
    gap: spacing.md,
  },
  title: {
    fontSize: 16.5,
    fontWeight: "700",
    color: colors.inkPrimary,
  },
  subtitle: {
    fontSize: 13,
    lineHeight: 19,
    color: colors.inkBody,
  },
  promptInput: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.lg,
    padding: spacing.md,
    minHeight: 84,
    textAlignVertical: "top",
    fontSize: 14,
    color: colors.inkPrimary,
  },
  generateBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: colors.brandPrimary,
    minHeight: 48,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.base,
  },
  generateBtnText: {
    color: "#FFFFFF",
    fontSize: 14.5,
    fontWeight: "700",
  },
  latencyNote: {
    fontSize: 11.5,
    color: colors.inkSubtle,
    textAlign: "center",
  },
  section: {
    gap: spacing.sm,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.inkPrimary,
  },
  promptChips: {
    gap: spacing.sm,
  },
  sampleCard: {
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  sampleText: {
    fontSize: 13,
    lineHeight: 18,
    color: colors.inkBody,
  },
  chipRow: {
    gap: spacing.sm,
    paddingVertical: 2,
  },
  wrapRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  chipActive: {
    backgroundColor: colors.brandPrimary,
    borderColor: colors.brandPrimary,
  },
  chipAvoidActive: {
    backgroundColor: colors.statusDanger,
    borderColor: colors.statusDanger,
  },
  chipText: {
    fontSize: 12.5,
    fontWeight: "600",
    color: colors.inkBody,
  },
  chipTextActive: {
    color: "#FFFFFF",
  },
  numericRow: {
    flexDirection: "row",
    gap: spacing.md,
    marginTop: 4,
  },
  numField: {
    flex: 1,
    gap: 6,
  },
  numLabel: {
    fontSize: 12.5,
    fontWeight: "600",
    color: colors.inkSubtle,
  },
  stepper: {
    flexDirection: "row",
    gap: 6,
  },
  stepBtn: {
    flex: 1,
    minHeight: 36,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  stepBtnActive: {
    backgroundColor: colors.inkPrimary,
    borderColor: colors.inkPrimary,
  },
  stepText: {
    fontSize: 12.5,
    fontWeight: "600",
    color: colors.inkBody,
  },
  stepTextActive: {
    color: "#FFFFFF",
  },
  tagBlock: {
    gap: 6,
    marginTop: 4,
  },
});
