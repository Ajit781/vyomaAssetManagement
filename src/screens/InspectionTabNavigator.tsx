// src/screens/InspectionTabNavigator.tsx
import React, { useEffect } from 'react';
import { Platform, StyleSheet, View, TouchableOpacity } from 'react-native'; // <-- Added View, TouchableOpacity
import { createBottomTabNavigator, BottomTabBarButtonProps } from '@react-navigation/bottom-tabs';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as NavigationBar from 'expo-navigation-bar';
import { useTheme } from 'react-native-paper';
import { useNavigation } from '@react-navigation/native'; // <-- Import useNavigation

// Import screens for the tabs (Type 50 user)
import InspectionDashboardScreen from './InspectionDashboardScreen';
import ProfileScreen from './ProfileScreen';
// import SettingsScreen from './SettingsScreen'; // Example

// --- IMPORTANT: Import the actual ScanScreen to navigate TO, ---
// --- but DO NOT include it as a Tab.Screen component here ---
// import ScanScreen from './ScanScreen'; // We navigate to it, not make it a tab

// Import navigation types
import { RootStackParamList } from '../types/navigation';
import { StackNavigationProp } from '@react-navigation/stack'; // Import for typing useNavigation

// Type for the main stack navigator used within the QR button
type RootStackNavigationProp = StackNavigationProp<RootStackParamList>;


// Tab Bar Heights & QR Button Dimensions (Adjust as needed)
const TAB_BAR_HEIGHT_IOS = 80;
const TAB_BAR_HEIGHT_ANDROID = 65;
const TAB_BAR_HEIGHT = Platform.OS === 'ios' ? TAB_BAR_HEIGHT_IOS : TAB_BAR_HEIGHT_ANDROID;
const QR_BUTTON_SIZE = 65; // Slightly smaller maybe?
const QR_BUTTON_OFFSET = QR_BUTTON_SIZE / 2 + 5; // Adjust offset from bottom edge

// Create the Tab Navigator
const Tab = createBottomTabNavigator<RootStackParamList>();

// --- Custom QR Button Component ---
// It now uses useNavigation to access the ROOT stack navigator
const QRTabButton: React.FC<BottomTabBarButtonProps> = ({ children, onPress: defaultOnPress }) => {
    const theme = useTheme();
    const navigation = useNavigation<RootStackNavigationProp>(); // <-- Use root navigation

    const handlePress = () => {
        console.log("QR Tab Button Pressed - Navigating to ScanScreen");
        // Navigate to the *actual* ScanScreen defined in the RootStack (App.tsx)
        navigation.navigate('Scan'); // <-- Ensure 'Scan' is the correct name in RootStackParamList
    };

    // Define styles inside or get from props/theme
    const qrButtonStyles = StyleSheet.create({
        qrButtonContainer: {
          position: 'absolute',
          alignSelf: 'center',
          bottom: TAB_BAR_HEIGHT - QR_BUTTON_OFFSET,
          width: QR_BUTTON_SIZE + 10,
          height: QR_BUTTON_SIZE + 10,
          justifyContent: 'center',
          alignItems: 'center',
        },
        qrButton: {
          width: QR_BUTTON_SIZE,
          height: QR_BUTTON_SIZE,
          borderRadius: QR_BUTTON_SIZE / 2,
          backgroundColor: theme.colors.background, // Use theme background (or primary/accent)
          justifyContent: 'center',
          alignItems: 'center',
          shadowColor: '#000',
          shadowOffset: { width: 0, height: 3 },
          shadowOpacity: 0.27,
          shadowRadius: 4.65,
          elevation: 6,
        },
    });

    return (
      <TouchableOpacity
        style={qrButtonStyles.qrButtonContainer}
        activeOpacity={0.85}
        onPress={handlePress} // <-- Use custom handler to navigate to ScanScreen
      >
        <View style={qrButtonStyles.qrButton}>
          <MaterialCommunityIcons
             name="qrcode-scan"
             size={QR_BUTTON_SIZE * 0.5}
             color={theme.colors.primary} // Icon color contrast with button bg
          />
        </View>
      </TouchableOpacity>
    );
  };


const InspectionTabNavigator: React.FC = () => {
  const theme = useTheme();

  const NAV_BACKGROUND_COLOR = theme.colors.primary;
  const NAV_ACTIVE_TINT_COLOR = theme.colors.onPrimary;
  const NAV_INACTIVE_TINT_COLOR = theme.colors.onPrimary + '99';
  const NAV_BORDER_COLOR = theme.colors.outlineVariant;

  useEffect(() => {
    const setSystemNavBarColor = async () => {
      try {
        await NavigationBar.setBackgroundColorAsync(NAV_BACKGROUND_COLOR);
        if (Platform.OS === 'android') {
          const isDarkBackground = theme.dark;
          await NavigationBar.setButtonStyleAsync(isDarkBackground ? 'light' : 'dark');
        }
      } catch (error) { console.warn("InspectionTabNav: Failed Nav Bar style", error); }
    };
    setSystemNavBarColor();
  }, [NAV_BACKGROUND_COLOR, theme.dark]);

  return (
    <Tab.Navigator
      initialRouteName="InspectionDashboard"
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: NAV_ACTIVE_TINT_COLOR,
        tabBarInactiveTintColor: NAV_INACTIVE_TINT_COLOR,
        tabBarStyle: {
           backgroundColor: NAV_BACKGROUND_COLOR,
           borderTopColor: NAV_BORDER_COLOR,
           borderTopWidth: StyleSheet.hairlineWidth,
           height: TAB_BAR_HEIGHT,
           paddingBottom: Platform.OS === 'ios' ? 15 : 5,
           paddingTop: 5,
           position: 'absolute',
           left: 0,
           right: 0,
           bottom: 0,
           elevation: 8,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          marginBottom: Platform.OS === 'ios' ? 0 : 5,
          fontWeight: '500',
        },
        tabBarIcon: ({ focused, color, size }) => {
          let iconName: React.ComponentProps<typeof MaterialCommunityIcons>['name'];

          // --- Define Icons for Tabs ---
          if (route.name === 'InspectionDashboard') {
            iconName = focused ? 'clipboard-list' : 'clipboard-list-outline';
          } else if (route.name === 'Profile') {
            iconName = focused ? 'account-circle' : 'account-circle-outline';
          }
          // --- Don't render icon for the placeholder ---
          else if (route.name === 'ScanPlaceholder') { // <-- Name for the placeholder
             return null;
          }
          // Example: Settings tab icon
          // else if (route.name === 'Settings') {
          //   iconName = focused ? 'cog' : 'cog-outline';
          // }
          else { iconName = 'help-circle-outline'; } // Fallback

          return <MaterialCommunityIcons name={iconName} size={focused ? size + 2 : size} color={color} />;
        },
      })}
    >
      {/* --- Define Tabs (Order matters for middle button) --- */}
      <Tab.Screen
        name="InspectionDashboard"
        component={InspectionDashboardScreen}
        options={{ tabBarLabel: 'Inspections' }}
      />

      {/* --- QR Placeholder Tab --- */}
      <Tab.Screen
        name="ScanPlaceholder" // Placeholder name (MUST be in RootStackParamList)
        component={() => null} // Empty component, never shown
        options={{
          tabBarLabel: () => null, // No label
          tabBarButton: (props) => <QRTabButton {...props} />, // Use custom button
        }}
      />

      {/* Example: If you need exactly 5 tabs for centering */}
      {/* <Tab.Screen name="AnotherTab1" component={SomeScreen1} options={{ tabBarLabel: 'Tab 4' }} /> */}

      <Tab.Screen
        name="Profile"
        component={ProfileScreen}
        options={{ tabBarLabel: 'Profile' }}
      />

       {/* Example: If you need exactly 5 tabs for centering */}
       {/* <Tab.Screen name="AnotherTab2" component={SomeScreen2} options={{ tabBarLabel: 'Tab 5' }} /> */}

    </Tab.Navigator>
  );
};

export default InspectionTabNavigator;