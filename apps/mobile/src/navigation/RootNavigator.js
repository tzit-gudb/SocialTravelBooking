import React from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { useAuth } from "../hooks/useAuth";
import AuthScreen from "../features/auth/screens/AuthScreen";
import PlatformUnsupportedScreen from "../features/auth/screens/PlatformUnsupportedScreen";
import TouristTabsNavigator from "./TouristTabsNavigator";
import ServiceSearchScreen from "../features/explore/screens/ServiceSearchScreen";
import AllLocationsScreen from "../features/explore/screens/AllLocationsScreen";
import HolidayCampaignsScreen from "../features/explore/screens/HolidayCampaignsScreen";
import RoomTypeDetailScreen from "../features/explore/screens/RoomTypeDetailScreen";
import BookingCheckoutScreen from "../features/booking/screens/BookingCheckoutScreen";
import BookingDetailScreen from "../features/booking/screens/BookingDetailScreen";
import WriteReviewScreen from "../features/booking/screens/WriteReviewScreen";
import SepayPaymentScreen from "../features/booking/screens/SepayPaymentScreen";
import PaymentSuccessScreen from "../features/booking/screens/PaymentSuccessScreen";
import ProfileScreen from "../features/tourist/screens/ProfileScreen";
import SocialAppScreen from "../features/social/screens/SocialAppScreen";
import SocialUserProfileScreen from "../features/social/screens/SocialUserProfileScreen";
import SystemNotificationsScreen from "../features/notifications/screens/SystemNotificationsScreen";
import ChatListScreen from "../features/chat/screens/ChatListScreen";
import ChatConversationScreen from "../features/chat/screens/ChatConversationScreen";
import TripPlannerHubScreen from "../features/trip-planner/screens/TripPlannerHubScreen";
import CreateTripFormScreen from "../features/trip-planner/screens/CreateTripFormScreen";
import AiTripSetupScreen from "../features/trip-planner/screens/AiTripSetupScreen";
import TripDetailScreen from "../features/trip-planner/screens/TripDetailScreen";
import ToursScreen from "../features/tour/screens/ToursScreen";
import DetailScreen from "../features/tour/screens/DetailScreen";

const Stack = createNativeStackNavigator();

/**
 * Điều hướng gốc ứng dụng Mobile:
 * - Mặc định mở thẳng Trang chủ (TouristTabsNavigator — Tab Tìm kiếm) cho cả Khách vãng lai (Guest) và Du khách (tourist).
 * - Khách vãng lai có thể chủ động bấm Đăng nhập / Đăng ký bất cứ lúc nào (stack Auth).
 * - Quản trị viên (admin) hoặc Nhà cung cấp (provider) sau khi đăng nhập sẽ chuyển sang PlatformUnsupportedScreen.
 */
export default function RootNavigator() {
  const { isAuthenticated, role } = useAuth();

  if (isAuthenticated && role !== "tourist") {
    return (
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        <Stack.Screen name="PlatformUnsupported" component={PlatformUnsupportedScreen} />
      </Stack.Navigator>
    );
  }

  return (
    <Stack.Navigator
      initialRouteName="TouristMainTabs"
      screenOptions={{
        headerShown: false,
      }}
    >
      <Stack.Screen name="TouristMainTabs" component={TouristTabsNavigator} />
      <Stack.Screen name="ServiceSearch" component={ServiceSearchScreen} />
      <Stack.Screen name="AllLocations" component={AllLocationsScreen} />
      <Stack.Screen name="HolidayCampaigns" component={HolidayCampaignsScreen} />
      <Stack.Screen
        name="Tours"
        component={ToursScreen}
        options={{ headerShown: true, title: "Danh sách Tour" }}
      />
      <Stack.Screen name="Detail" component={DetailScreen} options={{ headerShown: false }} />
      <Stack.Screen
        name="RoomTypeDetail"
        component={RoomTypeDetailScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="BookingCheckout"
        component={BookingCheckoutScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="BookingDetail"
        component={BookingDetailScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="WriteReview"
        component={WriteReviewScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="SepayPayment"
        component={SepayPaymentScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="PaymentSuccess"
        component={PaymentSuccessScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen name="Profile" component={ProfileScreen} options={{ headerShown: false }} />
      <Stack.Screen
        name="SocialApp"
        component={SocialAppScreen}
        options={{ headerShown: false, animation: "slide_from_right" }}
      />
      <Stack.Screen
        name="SocialUserProfile"
        component={SocialUserProfileScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="SystemNotifications"
        component={SystemNotificationsScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen name="ChatList" component={ChatListScreen} options={{ headerShown: false }} />
      <Stack.Screen
        name="ChatConversation"
        component={ChatConversationScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="AiTripPlanner"
        component={TripPlannerHubScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="CreateTripForm"
        component={CreateTripFormScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="AiTripSetup"
        component={AiTripSetupScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="TripDetail"
        component={TripDetailScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen name="Auth" component={AuthScreen} />
    </Stack.Navigator>
  );
}
