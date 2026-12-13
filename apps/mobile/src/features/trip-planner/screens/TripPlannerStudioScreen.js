import React from "react";
import { ActivityIndicator, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ArrowLeft, FolderOpen, Save, Share2 } from "lucide-react-native";
import AppText from "../../../components/common/AppText";
import FloatingToast from "../../../components/common/FloatingToast";
import { colors, radius, spacing } from "../../../theme/tokens";
import { useTripPlannerStudio } from "../hooks/useTripPlannerStudio";
import PoiSearchSheet from "../components/PoiSearchSheet";
import TripAiPromptPanel from "../components/TripAiPromptPanel";
import TripMapCanvas from "../components/TripMapCanvas";
import {
  AlternativesModal,
  CustomPinModal,
  EditStopModal,
  SavedTripsModal,
  ShareTripModal,
} from "../components/TripPlannerModals";
import TripSummaryStrip from "../components/TripSummaryStrip";
import TripTimelineList from "../components/TripTimelineList";

export default function TripPlannerStudioScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isWide = width >= 900;
  const s = useTripPlannerStudio(navigation);

  const handleBookService = (serviceId) => {
    if (!serviceId) return;
    navigation.navigate("Detail", { serviceId });
  };

  const studioPanel = (
    <View style={isWide ? styles.sidePanel : styles.bottomPanel}>
      <TripSummaryStrip
        draft={s.draft}
        totals={s.totals}
        selectedDay={s.selectedDay}
        onSelectDay={s.setSelectedDay}
        onAddDay={() => {
          const next = Math.min(7, Number(s.draft.days_count || 1) + 1);
          s.setDraft((prev) => ({ ...prev, days_count: next }));
          s.setSelectedDay(next);
          s.setIsDirty(true);
        }}
        isRouting={s.isRouting}
      />

      <View style={styles.tabBar}>
        {[
          { key: "timeline", label: `Lịch trình (${s.draft.items?.length || 0})` },
          { key: "ai", label: "AI Tạo nhanh" },
          { key: "search", label: "Tìm địa điểm" },
        ].map((tab) => {
          const active = s.activeTab === tab.key;
          return (
            <Pressable
              key={tab.key}
              onPress={() => s.setActiveTab(tab.key)}
              style={[styles.tabBtn, active && styles.tabBtnActive]}
            >
              <AppText style={[styles.tabText, active && styles.tabTextActive]}>
                {tab.label}
              </AppText>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.tabBody}>
        {s.activeTab === "timeline" ? (
          <TripTimelineList
            items={s.visibleItems}
            selectedDay={s.selectedDay}
            selectedStopKey={s.selectedStopKey}
            onSelectStop={(it) => s.setSelectedStopKey(it._localKey)}
            onMoveStop={s.handleMoveStop}
            onEditStop={s.setEditingStop}
            onSuggestAlternatives={s.handleOpenAlternatives}
            onRemoveStop={s.handleRemoveStop}
            onBookService={handleBookService}
            onSwitchToAi={() => s.setActiveTab("ai")}
            onSwitchToSearch={() => s.setActiveTab("search")}
          />
        ) : s.activeTab === "ai" ? (
          <TripAiPromptPanel
            meta={s.meta}
            aiPrompt={s.aiPrompt}
            onChangePrompt={s.setAiPrompt}
            aiForm={s.aiForm}
            onChangeForm={s.setAiForm}
            isGenerating={s.isGenerating}
            aiLatencyMs={s.aiLatencyMs}
            onGenerate={s.handleAiGenerate}
          />
        ) : (
          <PoiSearchSheet
            searchQuery={s.searchQuery}
            onChangeQuery={s.setSearchQuery}
            searchCategory={s.searchCategory}
            onChangeCategory={s.setSearchCategory}
            searchProvince={s.searchProvince}
            onChangeProvince={s.setSearchProvince}
            searchUseViewport={s.searchUseViewport}
            onToggleViewport={() => s.setSearchUseViewport((v) => !v)}
            results={s.searchResults}
            isLoading={s.isSearchingPois}
            targetDay={s.selectedDay > 0 ? s.selectedDay : 1}
            pinModeActive={s.pinModeActive}
            onTogglePinMode={() => s.setPinModeActive((v) => !v)}
            onAddPoi={s.handleAddPoiToTrip}
            onBookService={handleBookService}
          />
        )}
      </View>
    </View>
  );

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <View style={styles.topBar}>
        <Pressable
          onPress={() => navigation.goBack()}
          style={styles.iconBtn}
          accessibilityLabel="Quay lại"
        >
          <ArrowLeft size={20} color={colors.inkPrimary} />
        </Pressable>
        <View style={styles.titleWrap}>
          <AppText style={styles.screenTitle} numberOfLines={1}>
            {s.draft.title}
          </AppText>
          <AppText style={styles.screenSub} numberOfLines={1}>
            {s.draft.province_name} ·{" "}
            {s.draft.origin_mode === "ai_generated" ? "AI đề xuất" : "Tự thiết kế"}
          </AppText>
        </View>
        <Pressable
          onPress={s.handleOpenSavedTrips}
          style={styles.iconBtn}
          accessibilityLabel="Lịch trình đã lưu"
        >
          <FolderOpen size={19} color={colors.inkPrimary} />
        </Pressable>
        <Pressable onPress={s.handleSaveItinerary} disabled={s.isSaving} style={styles.saveBtn}>
          {s.isSaving ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Save size={16} color="#FFFFFF" />
          )}
          <AppText style={styles.saveBtnText}>
            {s.isDirty || !s.draft.id ? "Lưu" : "Đã lưu"}
          </AppText>
        </Pressable>
        <Pressable
          onPress={() => s.setShareModalVisible(true)}
          style={styles.iconBtn}
          accessibilityLabel="Chia sẻ lên MXH"
        >
          <Share2 size={19} color={colors.brandPrimary} />
        </Pressable>
      </View>

      <View style={[styles.workspace, isWide && styles.workspaceWide]}>
        {isWide ? studioPanel : null}
        <View
          style={
            isWide
              ? styles.mapPaneWide
              : s.mapExpanded
                ? styles.mapPaneExpanded
                : styles.mapPaneMobile
          }
        >
          <TripMapCanvas
            styleUrl={s.mapStyleUrl}
            attributions={s.attributions}
            provinceSlug={s.draft.province_slug}
            items={s.visibleItems}
            selectedStopKey={s.selectedStopKey}
            pinModeActive={s.pinModeActive}
            expanded={s.mapExpanded}
            onToggleExpand={!isWide ? () => s.setMapExpanded((v) => !v) : undefined}
            onTogglePinMode={() => s.setPinModeActive((v) => !v)}
            onSelectStop={(it) => {
              s.setSelectedStopKey(it._localKey);
              s.setActiveTab("timeline");
            }}
            onMapPickCoord={(coord) => s.setPendingPinCoord(coord)}
            onBoundsChange={s.setMapBounds}
          />
        </View>
        {!isWide ? studioPanel : null}
      </View>

      <EditStopModal
        stop={s.editingStop}
        daysCount={s.draft.days_count}
        onClose={() => s.setEditingStop(null)}
        onSave={s.handleSaveStopEdit}
      />
      <CustomPinModal
        coord={s.pendingPinCoord}
        onClose={() => {
          s.setPendingPinCoord(null);
          s.setPinModeActive(false);
        }}
        onConfirm={s.handleConfirmCustomPin}
      />
      <AlternativesModal
        targetStop={s.altTargetStop}
        alternatives={s.alternatives}
        isLoading={s.isLoadingAlts}
        onClose={() => s.setAltTargetStop(null)}
        onSelect={s.handleApplyAlternative}
      />
      <SavedTripsModal
        visible={s.savedTripsVisible}
        trips={s.savedTrips}
        isLoading={s.isLoadingSavedTrips}
        onClose={() => s.setSavedTripsVisible(false)}
        onSelect={s.handleSelectSavedTrip}
        onDelete={s.handleDeleteSavedTrip}
        onCreateNew={s.handleCreateNewBlankTrip}
      />
      <ShareTripModal
        visible={s.shareModalVisible}
        draft={s.draft}
        isSharing={s.isSharing}
        onClose={() => s.setShareModalVisible(false)}
        onConfirmShare={s.handleShareToSocial}
      />

      <FloatingToast
        visible={Boolean(s.toast)}
        tone={s.toast?.type || "info"}
        message={s.toast?.message || ""}
        onClose={() => s.setToast(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surfaceBase },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: spacing.sm,
    minHeight: 54,
    backgroundColor: colors.surfaceElevated,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
  },
  iconBtn: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.full,
  },
  titleWrap: { flex: 1, minWidth: 0 },
  screenTitle: { fontSize: 15, fontWeight: "700", color: colors.inkPrimary },
  screenSub: { fontSize: 11.5, color: colors.inkSubtle },
  saveBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: colors.brandPrimary,
    paddingHorizontal: 12,
    minHeight: 34,
    borderRadius: radius.full,
  },
  saveBtnText: { color: "#FFFFFF", fontSize: 12.5, fontWeight: "700" },
  workspace: { flex: 1, flexDirection: "column" },
  workspaceWide: { flexDirection: "row" },
  mapPaneMobile: { height: "42%", minHeight: 240 },
  mapPaneExpanded: { height: "68%", minHeight: 360 },
  mapPaneWide: { flex: 1 },
  bottomPanel: { flex: 1, backgroundColor: colors.surfaceBase },
  sidePanel: {
    width: 430,
    borderRightWidth: 1,
    borderRightColor: colors.borderSubtle,
    backgroundColor: colors.surfaceBase,
  },
  tabBar: {
    flexDirection: "row",
    backgroundColor: colors.surfaceElevated,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    gap: 6,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
  },
  tabBtn: {
    flex: 1,
    minHeight: 36,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surfaceMuted,
  },
  tabBtnActive: { backgroundColor: colors.inkPrimary },
  tabText: { fontSize: 12.5, fontWeight: "600", color: colors.inkBody },
  tabTextActive: { color: "#FFFFFF" },
  tabBody: { flex: 1 },
});
