import 'react-native-gesture-handler'; // Ensure this is the first import
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { NavigationContainer } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import { Provider as PaperProvider } from 'react-native-paper';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { theme } from './src/theme'; // Assuming your theme is defined here

// --- Import Screens ---
// Login Screen
import LoginScreen from './src/screens/LoginScreen';

// Wrappers containing Bottom Tabs
import MainAppScreen from './src/screens/MainAppScreen'; // Wrapper for Type 30 user
import InspectionTabNavigator from './src/screens/InspectionTabNavigator'; // Wrapper for Type 50 user

// Screens pushed ON TOP of the main app flow
import WorkOrderDetailScreen from './src/screens/WorkOrderDetailScreen';
import AddFieldUpdateScreen from './src/screens/AddFieldUpdateScreen';
import CameraScreen from './src/screens/CameraScreen';
import ScanScreen from './src/screens/ScanScreen'; // <-- IMPORT ScanScreen

// --- Import Navigation Types ---
// Ensure RootStackParamList includes 'InspectionTabNavigator' AND 'Scan'
import { RootStackParamList } from './src/types/navigation';

// Create the Root Stack Navigator
const RootStack = createStackNavigator<RootStackParamList>();

export default function App() {
  return (
    // 1. Gesture Handler Root View
    <GestureHandlerRootView style={{ flex: 1 }}>
      {/* 2. Safe Area Provider */}
      <SafeAreaProvider>
        {/* 3. React Native Paper Provider */}
        <PaperProvider theme={theme}>
          {/* 4. Navigation Container */}
          <NavigationContainer>
            {/* 5. Status Bar: Managed per-screen */}

            {/* 6. Root Stack Navigator */}
            <RootStack.Navigator
              initialRouteName="Login" // Start with Login
              screenOptions={{
                headerShown: false, // Screens provide their own Appbar
                cardStyle: { backgroundColor: theme.colors.background },
              }}
            >
              {/* --- Screens Managed by the Root Stack --- */}

              {/* Login Screen */}
              <RootStack.Screen name="Login" component={LoginScreen} />

              {/* Main App (Type 30 Tabs) */}
              <RootStack.Screen name="MainApp" component={MainAppScreen} />

              {/* Inspection Tabs (Type 50 Tabs) */}
              <RootStack.Screen name="InspectionTabNavigator" component={InspectionTabNavigator} />

              {/* --- Screens Pushed ON TOP (Accessible from either Tab Navigator) --- */}

              {/* Work Order Detail Screen */}
              <RootStack.Screen
                name="WorkOrderDetail"
                component={WorkOrderDetailScreen}
                options={{ animationEnabled: true, gestureEnabled: true }}
              />

              {/* Add Field Update Screen */}
              <RootStack.Screen
                name="AddFieldUpdate"
                component={AddFieldUpdateScreen}
                options={{ animationEnabled: true, gestureEnabled: true }}
              />

              {/* Camera Screen (Modal) */}
              <RootStack.Screen
                name="Camera"
                component={CameraScreen}
                options={{ animationEnabled: true, presentation: 'modal', gestureEnabled: true }}
              />

              {/* --- ADD ScanScreen HERE --- */}
              {/* This screen can be navigated to from the custom QR button */}
              <RootStack.Screen
                name="Scan" // The route name used in the QR button's navigation.navigate call
                component={ScanScreen}
                options={{
                    animationEnabled: true,
                    gestureEnabled: true, // Allow swipe back if not replacing screen
                    // presentation: 'modal' // Alternatively, open ScanScreen as a modal
                }}
              />
              {/* --- End ScanScreen --- */}

              {/* Removed direct InspectionDashboardScreen route */}

            </RootStack.Navigator>
          </NavigationContainer>
        </PaperProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}