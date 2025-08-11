// src/screens/MainAppScreen.tsx

import React, { useEffect } from 'react';
import { Platform, StyleSheet, View, TouchableOpacity } from 'react-native'; // <-- Import View, TouchableOpacity
import { createBottomTabNavigator, BottomTabBarButtonProps } from '@react-navigation/bottom-tabs'; // <-- Import BottomTabBarButtonProps
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as NavigationBar from 'expo-navigation-bar';

// Import screens for the tabs
import DashboardScreen from './DashboardScreen';
import ProfileScreen from './ProfileScreen';
// --- Import your QR/Scan screen ---
// Assuming you have a screen like this:
import ScanScreen from './ScanScreen'; // <--- CREATE OR IMPORT THIS SCREEN

// Import navigation types
import { RootStackParamList } from '../types/navigation';

// --- Define Colors Directly ---
const NAV_BACKGROUND_COLOR = '#0C0950';
const NAV_ACTIVE_TINT_COLOR = '#FFFFFF';
const NAV_INACTIVE_TINT_COLOR = '#FFFFFF80';
const NAV_BORDER_COLOR = '#0C0950';
const QR_BUTTON_BACKGROUND = '#FFFFFF'; // White background for the QR button
const QR_BUTTON_ICON_COLOR = NAV_BACKGROUND_COLOR; // Dark blue icon for contrast

// --- Define Tab Bar Heights ---
const TAB_BAR_HEIGHT_IOS = 90;
const TAB_BAR_HEIGHT_ANDROID = 60;
const TAB_BAR_HEIGHT = Platform.OS === 'ios' ? TAB_BAR_HEIGHT_IOS : TAB_BAR_HEIGHT_ANDROID;

// --- Define QR Button Size and Offset ---
const QR_BUTTON_SIZE = 70;
const QR_BUTTON_OFFSET = QR_BUTTON_SIZE / 2 +10; // How much the button sticks out (adjust as needed)

// Adjust ParamList if ScanScreen isn't already there
// type MainAppTabParamList = RootStackParamList & {
//   Scan: undefined; // Add this if 'Scan' is not in RootStackParamList
// };
// const Tab = createBottomTabNavigator<MainAppTabParamList>();
// OR if Scan is already in RootStackParamList:
const Tab = createBottomTabNavigator<RootStackParamList>();


// --- Custom QR Button Component ---
const QRTabButton: React.FC<BottomTabBarButtonProps> = ({ children, onPress }) => (
  <TouchableOpacity
    style={styles.qrButtonContainer}
    activeOpacity={0.8} // Slightly less feedback than default
    onPress={onPress}
  >
    <View style={styles.qrButton}>
      {/* Use qrcode-scan or similar */}
      <MaterialCommunityIcons name="qrcode-scan" size={QR_BUTTON_SIZE * 0.5} color={QR_BUTTON_ICON_COLOR} />
    </View>
  </TouchableOpacity>
);


// This component sets up the Tab Navigator
const MainAppScreen: React.FC = () => {

  // --- Effect to set System Navigation Bar Color ---
  useEffect(() => {
    const setSystemNavBarColor = async () => {
      await NavigationBar.setBackgroundColorAsync(NAV_BACKGROUND_COLOR);
      if (Platform.OS === 'android') {
        await NavigationBar.setButtonStyleAsync('light');
      }
    };
    setSystemNavBarColor();
  }, []);

  return (
    <Tab.Navigator
      initialRouteName="Dashboard"
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: NAV_ACTIVE_TINT_COLOR,
        tabBarInactiveTintColor: NAV_INACTIVE_TINT_COLOR,
        tabBarStyle: {
           backgroundColor: NAV_BACKGROUND_COLOR,
           borderTopColor: NAV_BORDER_COLOR,
           borderTopWidth: Platform.OS === 'android' ? 1 : 0.5,
           // Height needs to account for the button potentially pushing content down if not absolutely positioned
           height: TAB_BAR_HEIGHT,
           paddingBottom: Platform.OS === 'ios' ? 5 : 0, // Keep existing padding
           paddingTop: Platform.OS === 'ios' ? 5 : 0,    // Keep existing padding
           elevation: 5,
           // Important: Make space for the button visually if needed, or ensure button is positioned absolutely
           position: 'absolute', // Often needed for overlapping elements with tab bar
           left: 0,
           right: 0,
           bottom: 0,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          // Adjusted margin to give space below icon AND above potential QR button overlap visually
          marginBottom: Platform.OS === 'ios' ? -2 : 5,
          fontWeight: '500',
        },
        tabBarIcon: ({ focused, color, size }) => {
          let iconName: React.ComponentProps<typeof MaterialCommunityIcons>['name'];

          if (route.name === 'Dashboard') {
            iconName = focused ? 'view-dashboard' : 'view-dashboard-outline';
          } else if (route.name === 'Profile') {
            iconName = focused ? 'account-circle' : 'account-circle-outline';
          }
          // --- IMPORTANT: Don't render an icon for the placeholder route ---
          else if (route.name === 'Scan') { // Match the name of your QR route
             return null; // No default icon needed here
          }
          else {
            iconName = 'help-circle-outline';
          }

          // Return the icon component
          return <MaterialCommunityIcons name={iconName} size={focused ? size + 2 : size} color={color} />;
        },
      })}
    >
      {/* --- Define Tabs (Order matters for middle position) --- */}
      <Tab.Screen
        name="Dashboard"
        component={DashboardScreen}
        options={{
          tabBarLabel: 'Dashboard',
        }}
      />

      {/* --- QR Scanner Tab (Placeholder + Custom Button) --- */}
      <Tab.Screen
        name="Scan" // Use a relevant name like 'Scan', 'QR', etc. MAKE SURE IT MATCHES RootStackParamList IF NEEDED
        component={ScanScreen} // Assign the actual screen component
        options={{
          // Hide the default label for this tab
          tabBarLabel: () => null,
          // Use the custom button component
          tabBarButton: (props) => <QRTabButton {...props} />,
        }}
      />

      <Tab.Screen
        name="Profile"
        component={ProfileScreen}
        options={{
          tabBarLabel: 'Profile',
        }}
      />
      {/* Add other screens as tabs here (e.g., one more to keep QR centered if you have 4 total) */}
      {/* Example:
      <Tab.Screen
        name="Settings"
        component={SettingsScreen} // Assuming you have a SettingsScreen
        options={{
          tabBarLabel: 'Settings',
          tabBarIcon: ({ focused, color, size }) => ( // Define its icon like the others
            <MaterialCommunityIcons
              name={focused ? 'cog' : 'cog-outline'}
              size={focused ? size + 2 : size}
              color={color}
            />
          ),
        }}
      />
      */}
    </Tab.Navigator>
  );
};

// --- Add Styles for the Custom Button ---
const styles = StyleSheet.create({
  qrButtonContainer: {
    // Positioning the container relative to the tab bar bottom
    position: 'absolute',
    alignSelf: 'center', // Center horizontally
    bottom: TAB_BAR_HEIGHT - QR_BUTTON_OFFSET, // Position it so half is above, half below (adjust offset)
    // Ensure it can receive touches even when slightly outside the bar bounds
    width: QR_BUTTON_SIZE + 10, // Make touch area slightly larger
    height: QR_BUTTON_SIZE + 10,
    justifyContent: 'center',
    alignItems: 'center',
    // backgroundColor: 'rgba(255,0,0,0.3)', // uncomment for debugging touch area
  },
  qrButton: {
    width: QR_BUTTON_SIZE,
    height: QR_BUTTON_SIZE,
    borderRadius: QR_BUTTON_SIZE / 2, // Make it perfectly round
    backgroundColor: QR_BUTTON_BACKGROUND, // Button background color
    justifyContent: 'center',
    alignItems: 'center',
    // Add shadow for depth (optional)
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
    elevation: 5, // Elevation for Android shadow
  },
  // No specific qrIcon style needed if handled by MaterialCommunityIcons props
});

export default MainAppScreen;