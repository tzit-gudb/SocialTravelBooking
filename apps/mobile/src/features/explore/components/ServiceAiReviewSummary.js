import React from "react";
import { StyleSheet, View } from "react-native";
import { Sparkles, Star } from "lucide-react-native";
import AppText from "../../../components/common/AppText";
import { colors, radius, spacing } from "../../../theme/tokens";
import { getRatingVerdict } from "../models/exploreModel";
import { getAspectLabel, getScoreTone } from "../../booking/models/reviewAspectConfig";

/**
 * Dedicated "Tóm tắt từ AI" card on ServiceDetailScreen:
 * - Displays overall AI service score & overview.
 * - Lists every applicable aspect for the service type with its 1.0–5.0 score bar,
 *   mention count, concise AI explanation of WHY it received that score, and top keywords.
 */
export default function ServiceAiReviewSummary({ summary = null, serviceType = "hotel" }) {
  if (!summary || !Array.isArray(summary.aspects) || summary.aspects.length === 0) {
    return null;
  }

  const overallScore = Number(summary.overall_score || 0);
  const analyzedCount = Number(summary.analyzed_reviews_count || 0);

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.titleWrap}>
          <View style={styles.sparkleBadge}>
            <Sparkles size={15} color="#0284C7" />
          </View>
          <View style={{ flex: 1 }}>
            <AppText style={styles.title}>Tóm tắt từ AI</AppText>
            <AppText style={styles.subtitle}>
              Tổng hợp từ {analyzedCount} đánh giá thực tế của du khách
            </AppText>
          </View>
        </View>

        {overallScore > 0 ? (
          <View style={styles.overallPill}>
            <Star size={13} color="#FFFFFF" fill="#FFFFFF" />
            <AppText style={styles.overallScore}>{overallScore.toFixed(1)}</AppText>
            <AppText style={styles.overallMax}>/5</AppText>
          </View>
        ) : null}
      </View>

      {summary.overall_summary ? (
        <View style={styles.overviewBox}>
          <AppText style={styles.overviewVerdict}>
            {getRatingVerdict(overallScore)} · {overallScore.toFixed(1)}/5.0
          </AppText>
          <AppText style={styles.overviewText}>{summary.overall_summary}</AppText>
        </View>
      ) : null}

      <View style={styles.aspectsWrap}>
        {summary.aspects.map((item) => {
          const score = Number(item.avg_score || 0);
          const tone = getScoreTone(score);
          const pct = Math.max(8, Math.min(100, (score / 5.0) * 100));
          const aspectLabel = item.label || getAspectLabel(item.aspect, serviceType);
          const keywords = Array.isArray(item.top_keywords) ? item.top_keywords.slice(0, 4) : [];

          return (
            <View key={item.aspect} style={styles.aspectCard}>
              <View style={styles.aspectTopRow}>
                <View style={{ flex: 1 }}>
                  <AppText style={styles.aspectName}>{aspectLabel}</AppText>
                  <AppText style={styles.aspectMeta}>
                    {item.mention_count} lượt đề cập
                    {item.positive_ratio !== undefined ? ` · ${item.positive_ratio}% tích cực` : ""}
                  </AppText>
                </View>

                <View
                  style={[
                    styles.scoreBadge,
                    { backgroundColor: tone.bg, borderColor: tone.border },
                  ]}
                >
                  <AppText style={[styles.scoreBadgeText, { color: tone.text }]}>
                    {score.toFixed(1)}/5
                  </AppText>
                </View>
              </View>

              <View style={styles.barTrack}>
                <View style={[styles.barFill, { width: `${pct}%`, backgroundColor: tone.bar }]} />
              </View>

              {item.ai_summary ? (
                <AppText style={styles.aspectSummary}>{item.ai_summary}</AppText>
              ) : null}

              {keywords.length > 0 ? (
                <View style={styles.keywordsRow}>
                  {keywords.map((kw, idx) => (
                    <View key={`${item.aspect}-${idx}`} style={styles.keywordChip}>
                      <AppText style={styles.keywordText}>{kw}</AppText>
                    </View>
                  ))}
                </View>
              ) : null}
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
    borderColor: "#BAE6FD",
    padding: spacing.md,
    gap: 12,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  titleWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
  },
  sparkleBadge: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: "#E0F2FE",
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontSize: 16,
    fontWeight: "700",
    color: colors.inkPrimary,
  },
  subtitle: {
    fontSize: 12,
    color: colors.inkSubtle,
    marginTop: 1,
  },
  overallPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    backgroundColor: colors.brandPrimary,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.md,
  },
  overallScore: {
    fontSize: 14,
    fontWeight: "800",
    color: "#FFFFFF",
  },
  overallMax: {
    fontSize: 11,
    fontWeight: "600",
    color: "#E0F2FE",
  },
  overviewBox: {
    backgroundColor: "#F0F9FF",
    borderRadius: 12,
    padding: 12,
    gap: 4,
    borderWidth: 1,
    borderColor: "#E0F2FE",
  },
  overviewVerdict: {
    fontSize: 12.5,
    fontWeight: "700",
    color: "#0369A1",
  },
  overviewText: {
    fontSize: 13,
    lineHeight: 19,
    color: colors.inkPrimary,
  },
  aspectsWrap: {
    gap: 10,
  },
  aspectCard: {
    backgroundColor: "#F8FAFC",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 12,
    gap: 8,
  },
  aspectTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  aspectName: {
    fontSize: 13.5,
    fontWeight: "700",
    color: colors.inkPrimary,
  },
  aspectMeta: {
    fontSize: 11.5,
    color: colors.inkSubtle,
    marginTop: 1,
  },
  scoreBadge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  scoreBadgeText: {
    fontSize: 12.5,
    fontWeight: "800",
  },
  barTrack: {
    height: 6,
    borderRadius: 999,
    backgroundColor: "#E2E8F0",
    overflow: "hidden",
  },
  barFill: {
    height: "100%",
    borderRadius: 999,
  },
  aspectSummary: {
    fontSize: 12.5,
    lineHeight: 18.5,
    color: colors.inkBody,
  },
  keywordsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  keywordChip: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  keywordText: {
    fontSize: 11,
    fontWeight: "600",
    color: colors.inkBody,
  },
});
