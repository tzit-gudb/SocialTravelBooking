import React, { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { MapPin, Search, X } from "lucide-react-native";
import AppText from "../../../components/common/AppText";
import { colors, radius, spacing } from "../../../theme/tokens";
import { FALLBACK_DESTINATIONS, stripVnAccents } from "../models/tripPlannerModel";

/**
 * Ô tìm kiếm địa điểm du lịch kiểu Google Autocomplete:
 * - Gõ từ khóa không dấu lọc toàn bộ 63 địa điểm du lịch & tỉnh/thành trên cả nước.
 * - Hiển thị rõ mỗi địa điểm du lịch thuộc tỉnh/thành nào (vd: "Đà Lạt · Thuộc Tỉnh Lâm Đồng").
 * - Khi chọn 1 dòng trong danh sách sẽ tự điền nội dung vào ô tìm kiếm và đóng gợi ý.
 */
export default function DestinationAutocompleteInput({
  destinations = [],
  value = null,
  placeholder = "Tìm thành phố, điểm du lịch (Đà Lạt, Hội An, Phú Quốc, Huế...)",
  onSelect,
}) {
  const list = destinations.length > 0 ? destinations : FALLBACK_DESTINATIONS;
  const formatDisplay = (item) => {
    if (!item) return "";
    if (item.type === "hub" && item.province_name) {
      const cleanProv = String(item.province_name).replace(/^(Thành phố |Tỉnh )/, "");
      return `${item.name} (${cleanProv})`;
    }
    return item.name || "";
  };

  const [query, setQuery] = useState(() => formatDisplay(value));
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (value) {
      setQuery(formatDisplay(value));
    }
  }, [value?.slug, value?.province_slug, value?.name]);

  const filtered = useMemo(() => {
    const q = stripVnAccents(query.trim());
    if (!q) return list.slice(0, 14);
    return list
      .filter((d) => {
        const hay = [
          d.name,
          d.province_name,
          d.subtitle,
          d.slug,
          d.province_slug,
          ...(Array.isArray(d.aliases) ? d.aliases : []),
        ]
          .map(stripVnAccents)
          .join(" ");
        return hay.includes(q);
      })
      .slice(0, 18);
  }, [list, query]);

  const handlePick = (item) => {
    setQuery(formatDisplay(item));
    setOpen(false);
    onSelect?.(item);
  };

  return (
    <View style={styles.wrap}>
      <View style={[styles.inputBox, open && styles.inputBoxFocused]}>
        <Search size={16} color={open ? colors.brandPrimary : colors.inkSubtle} />
        <TextInput
          value={query}
          onFocus={() => setOpen(true)}
          onChangeText={(txt) => {
            setQuery(txt);
            setOpen(true);
          }}
          placeholder={placeholder}
          placeholderTextColor={colors.inkSubtle}
          style={styles.input}
        />
        {query.length > 0 ? (
          <Pressable
            onPress={() => {
              setQuery("");
              setOpen(true);
            }}
            hitSlop={8}
            accessibilityLabel="Xóa từ khóa"
          >
            <X size={15} color={colors.inkSubtle} />
          </Pressable>
        ) : null}
      </View>

      {open ? (
        <View style={styles.dropdown}>
          <ScrollView
            nestedScrollEnabled
            keyboardShouldPersistTaps="handled"
            style={{ maxHeight: 240 }}
          >
            {filtered.length === 0 ? (
              <AppText style={styles.emptyText}>
                Không tìm thấy địa điểm khớp "{query.trim()}".
              </AppText>
            ) : (
              filtered.map((item) => {
                const isSelected =
                  value && value.slug === item.slug && value.province_slug === item.province_slug;
                return (
                  <Pressable
                    key={`${item.type}-${item.slug}-${item.province_slug}`}
                    onPress={() => handlePick(item)}
                    style={({ pressed }) => [
                      styles.row,
                      isSelected && styles.rowSelected,
                      pressed && { backgroundColor: colors.brandSubtle },
                    ]}
                  >
                    <View style={styles.iconCircle}>
                      <MapPin size={14} color={colors.brandPrimary} />
                    </View>
                    <View style={{ flex: 1, gap: 1 }}>
                      <AppText style={styles.rowName} numberOfLines={1}>
                        {item.name}
                      </AppText>
                      <AppText style={styles.rowSub} numberOfLines={1}>
                        {item.subtitle ||
                          (item.type === "hub"
                            ? `Thuộc ${item.province_name}`
                            : "Tỉnh / Thành phố")}
                      </AppText>
                    </View>
                  </Pressable>
                );
              })
            )}
          </ScrollView>
          <Pressable onPress={() => setOpen(false)} style={styles.closeFooter}>
            <AppText style={styles.closeFooterText}>Đóng danh sách</AppText>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: "relative", zIndex: 20 },
  inputBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    minHeight: 46,
  },
  inputBoxFocused: {
    borderColor: colors.brandPrimary,
    borderWidth: 1.5,
  },
  input: { flex: 1, fontSize: 14, color: colors.inkPrimary },
  dropdown: {
    marginTop: 6,
    backgroundColor: colors.surfaceElevated,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    overflow: "hidden",
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 14,
    elevation: 6,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
  },
  rowSelected: { backgroundColor: colors.brandSubtle },
  iconCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.brandLight,
    alignItems: "center",
    justifyContent: "center",
  },
  rowName: { fontSize: 14, fontWeight: "700", color: colors.inkPrimary },
  rowSub: { fontSize: 12, color: colors.inkSubtle },
  emptyText: { fontSize: 13, color: colors.inkSubtle, textAlign: "center", padding: spacing.base },
  closeFooter: {
    alignItems: "center",
    paddingVertical: 8,
    backgroundColor: colors.surfaceBase,
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
  },
  closeFooterText: { fontSize: 12.5, fontWeight: "700", color: colors.brandPrimary },
});
