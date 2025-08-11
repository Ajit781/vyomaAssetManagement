// src/types/navigation.ts

import type { NavigatorScreenParams } from '@react-navigation/native';

/**
 * Parameter list for the Root Stack Navigator defined in App.tsx.
 * This stack manages the overall app flow, including authentication
 * and presenting modal/detail screens on top of the main app.
 */
export type RootStackParamList = {
  Dashboard: undefined;
  Login: undefined;

  // Navigators for different user types (containing their respective tabs)
  MainApp: NavigatorScreenParams<MainAppTabParamList>; // Type 30 Tab Navigator
  InspectionTabNavigator: NavigatorScreenParams<InspectionTabParamList>; // <-- ADDED: Type 50 Tab Navigator

  // Screens pushed ON TOP of either MainApp or InspectionTabNavigator
  WorkOrderDetail: {
    projectId: number;
    updateSuccess?: boolean; // Optional: For snackbar on return
  };

  AddFieldUpdate: {
    projectId: number;
    projectName: string | null;
    projectDescription: string | null;
    projectStep: number | string | null;
  };

  Scan: undefined; // <-- ADDED: The screen for QR code scanning (not a tab itself)

  Camera: {
    onPhotoCapture: (
        uri: string | null,
        location: { latitude: number; longitude: number } | null
    ) => void;
  };

  Map?: { // Optional Map screen
      latitude: number;
      longitude: number;
      title?: string;
      markers?: Array<{ latitude: number; longitude: number; title?: string; description?: string }>;
  };
};


/**
 * Parameter list for the Bottom Tab Navigator defined within MainAppScreen.tsx.
 * Manages primary screens for User Type 30.
 */
export type MainAppTabParamList = {
  Dashboard: undefined; // Dashboard screen for type 30
  ScanPlaceholder: undefined; // Placeholder screen for the central QR button in type 30 tabs
  Profile: undefined; // Shared or specific Profile screen
  // Add other type 30 specific tabs here if needed
};


/**
 * Parameter list for the Bottom Tab Navigator defined within InspectionTabNavigator.tsx.
 * Manages primary screens for User Type 50.
 */
export type InspectionTabParamList = {
  InspectionDashboard: undefined; // Main dashboard for type 50
  ScanPlaceholder: undefined; // Placeholder screen for the central QR button in type 50 tabs
  Profile: undefined; // Shared or specific Profile screen
  // Add other type 50 specific tabs here if needed
  // Settings: undefined;
};

// --- Notes ---
// - RootStackParamList now includes InspectionTabNavigator.
// - Removed the top-level InspectionDashboard from RootStackParamList as it's nested.
// - Added Scan screen to RootStackParamList as it's pushed onto the stack.
// - Added separate TabParamLists for MainApp (Type 30) and InspectionTabNavigator (Type 50).
// - Added ScanPlaceholder to both TabParamLists for the QR button host.
// - Profile is assumed to be potentially shared; adjust if it's specific to each tab navigator.