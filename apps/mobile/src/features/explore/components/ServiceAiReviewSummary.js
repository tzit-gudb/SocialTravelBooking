import React from "react";
import { StyleSheet, View } from "react-native";
import { Sparkles } from "lucide-react-native";
import AppText from "../../../components/common/AppText";
import { colors, radius, spacing } from "../../../theme/tokens";
import { getRatingVerdict } from "../models/exploreModel";
import { getAspectLabel, getScoreTone } from "../../booking/models/reviewAspectConfig";

/**
 * Thẻ hiển thị điểm đánh giá theo từng khía cạnh do AI ABSA tự động chấm (chuẩn Booking.com / Agoda):
 * - Gọn gàng, trực quan, quét nhanh trong 2 giây: Điểm tổng + Thanh điểm từng khía cạnh.
 * - Không hiển thị văn bản rườm rà hay từ khóa thô khó hiểu.
 */
export default function ServiceAiReviewSummary({ summary = null, serviceType = "hotel" }) {
  const aspects = Array.isArray(summary?.aspects) ? summary.aspects : [];
  if (!summary || aspects.length === 0) {
    return null;
  }

  const overallScore = Number(summary.overall_score || 0);
  const analyzedCount = Number(summary.analyzed_reviews_count || 0);

  // Nếu đã có các khía cạnh cụ thể (Phục vụ, Vị trí, Giá cả...), đưa GENERAL xuống cuối hoặc chỉ hiện các khía cạnh rõ ràng
  const specificAspects = aspects.filter((a) => a.aspect !== "GENERAL");
  const displayAspects = specificAspects.length > 0 ? specificAspects : aspects;

  return (
    <View style={styles.card}>
      {/* Điểm tổng quan + Nhãn đánh giá */}
      <View style={styles.heroRow}>
        <View style={styles.scoreSquare}>
          <AppText style={styles.scoreValue}>
            {overallScore > 0 ? overallScore.toFixed(1) : "--"}
          </AppText>
          <AppText style={styles.scoreMax}>/ 5</AppText>
        </View>

        <View style={styles.heroInfo}>
          <View style={styles.verdictLine}>
            <AppText style={styles.verdictTitle}>{getRatingVerdict(overallScore)}</AppText>
            <View style={styles.aiTag}>
              <Sparkles size={11} color="#0284C7" />
              <AppText style={styles.aiTagText}>AI chấm điểm</AppText>
            </View>
          </View>
          <AppText style={styles.countSubtitle}>
            Tổng hợp từ {analyzedCount} đánh giá sau chuyến đi
          </AppText>
        </View>
      </View>

      <View style={styles.divider} />

      {/* Bảng thanh điểm từng khía cạnh gọn gàng */}
      <View style={styles.barsList}>
        {displayAspects.map((item) => {
          const score = Number(item.avg_score || 0);
          const tone = getScoreTone(score);
          const pct = Math.max(8, Math.min(100, (score / 5.0) * 100));
          const aspectLabel = item.label || getAspectLabel(item.aspect, serviceType);

          return (
            <View key={item.aspect} style={styles.barItem}>
              <View style={styles.barLabelRow}>
                <AppText style={styles.aspectLabel} numberOfLines={1}>
                  {aspectLabel}
                </AppText>
                <AppText style={[styles.aspectScore, { color: tone.text }]}>
                  {score.toFixed(1)}
                </AppText>
              </View>
              <View style={styles.barTrack}>
                <View style={[styles.barFill, { width: `${pct}%`, backgroundColor: tone.bar }]} />
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: spacing.md,
    gap: 14,
  },
  heroRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  scoreSquare: {
    width: 58,
    height: 54,
    borderRadius: 14,
    backgroundColor: colors.brandPrimary,
    alignItems: "center",
    justifyContent: "center",
  },
  scoreValue: {
    fontSize: 20,
    fontWeight: "800",
    color: "#FFFFFF",
    lineHeight: 23,
  },
  scoreMax: {
    fontSize: 10.5,
    fontWeight: "600",
    color: "#BAE6FD",
    marginTop: 1,
  },
  heroInfo: {
    flex: 1,
    gap: 4,
  },
  verdictLine: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexWrap: "wrap",
  },
  verdictTitle: {
    fontSize: 16.5,
    fontWeight: "800",
    color: colors.inkPrimary,
    letterSpacing: -0.2,
  },
  aiTag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#F0F9FF",
    borderWidth: 1,
    borderColor: "#BAE6FD",
    borderRadius: radius.full,
    paddingHorizontal: 8,
    paddingVertical: 2.5,
  },
  aiTagText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#0369A1",
  },
  countSubtitle: {
    fontSize: 12.5,
    color: colors.inkSubtle,
  },
  divider: {
    height: 1,
    backgroundColor: "#F1F5F9",
  },
  barsList: {
    gap: 12,
  },
  barItem: {
    gap: 6,
  },
  barLabelRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  aspectLabel: {
    fontSize: 13.5,
    fontWeight: "600",
    color: "#1E293B",
    flex: 1,
  },
  aspectScore: {
    fontSize: 13.5,
    fontWeight: "800",
  },
  barTrack: {
    height: 6,
    borderRadius: 999,
    backgroundColor: "#F1F5F9",
    overflow: "hidden",
  },
  barFill: {
    height: "100%",
    borderRadius: 999,
  },
});
