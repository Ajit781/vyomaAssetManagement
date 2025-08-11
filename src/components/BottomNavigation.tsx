// src/components/BottomNavigation.tsx

import React, { useEffect } from 'react';
import { StyleSheet, View, Pressable, Platform } from 'react-native';
import { Surface } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRoute } from '@react-navigation/native';
import { StackNavigationProp } from '@react-navigation/stack';
import { BlurView } from 'expo-blur';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  interpolate,
  interpolateColor,
  Extrapolate,
} from 'react-native-reanimated';
import { RootStackParamList } from '../types/navigation';

// --- Color Palette Constants (Defined directly in this file) ---
// UPDATED: Removed alpha channel for a solid dark blue background
const COLOR_NAV_BACKGROUND = '#0C0950';    // Solid Dark Blue

// These are kept as defined previously for the active/inactive states
const COLOR_NAV_ACTIVE_BG = '#FFFFFF2A';   // Slightly opaque white for active item background (~16% opacity)
const COLOR_NAV_ACTIVE_ICON_TEXT = '#FFFFFF'; // Bright white for active icon/text
const COLOR_NAV_INACTIVE_ICON_TEXT = '#FFFFFF80'; // Dimmed white/grey for inactive icon/text (~50% opacity)
// const COLOR_WARNING = '#FFA000'; // Kept for reference, though not used directly in nav styling


// --- Type Definitions & Constants ---
interface NavItemConfig {
  name: keyof RootStackParamList;
  label: string;
  icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
}

const navItems: NavItemConfig[] = [
  { name: 'Dashboard', label: 'Dashboard', icon: 'view-dashboard' },
  { name: 'Profile', label: 'Profile', icon: 'account' },
];

interface BottomNavigationProps {
  navigation: StackNavigationProp<RootStackParamList>;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
const AnimatedText = Animated.Text;
const AnimatedIcon = Animated.createAnimatedComponent(MaterialCommunityIcons);

interface AnimatedNavItemProps {
  item: NavItemConfig;
  isCurrent: boolean;
  onNavigate: (screenName: keyof RootStackParamList) => void;
}

// --- Animated Navigation Item Component ---
// (No changes needed here as it uses the locally defined color constants)
const AnimatedNavItem: React.FC<AnimatedNavItemProps> = ({ item, isCurrent, onNavigate }) => {
  const progress = useSharedValue(isCurrent ? 1 : 0);
  const scale = useSharedValue(1);

  useEffect(() => {
    progress.value = withTiming(isCurrent ? 1 : 0, { duration: 250 });
  }, [isCurrent, progress]);

  // Styles use the locally defined constants:
  // COLOR_NAV_ACTIVE_BG, COLOR_NAV_INACTIVE_ICON_TEXT, COLOR_NAV_ACTIVE_ICON_TEXT
  const animatedContainerStyle = useAnimatedStyle(() => {
      return {
        transform: [{ scale: scale.value }],
        paddingHorizontal: interpolate(progress.value, [0, 1], [0, 12]),
        borderRadius: 20,
        backgroundColor: interpolateColor( progress.value, [0, 1], ['transparent', COLOR_NAV_ACTIVE_BG ] ) // Uses local constant
      };
  });
  const animatedIconStyle = useAnimatedStyle(() => {
     return {
        fontSize: interpolate(progress.value, [0, 1], [28, 20]),
        color: interpolateColor( progress.value, [0, 1], [COLOR_NAV_INACTIVE_ICON_TEXT, COLOR_NAV_ACTIVE_ICON_TEXT] ), // Uses local constants
        marginRight: interpolate(progress.value, [0, 1], [0, 6]),
     };
  });
  const animatedTextStyle = useAnimatedStyle(() => {
     return {
        opacity: interpolate(progress.value, [0, 0.3, 1], [0, 0, 1], Extrapolate.CLAMP),
        transform: [{ translateX: interpolate(progress.value, [0, 1], [-5, 0]) }],
        color: interpolateColor( progress.value, [0, 1], [COLOR_NAV_INACTIVE_ICON_TEXT, COLOR_NAV_ACTIVE_ICON_TEXT] ), // Uses local constants
        fontWeight: progress.value > 0.5 ? '600' : 'normal',
     };
  });

  const handlePressIn = () => { scale.value = withTiming(0.95, { duration: 100 }); };
  const handlePressOut = () => { scale.value = withTiming(1, { duration: 100 }); };

  return (
    <AnimatedPressable
      style={styles.navItemOuter}
      onPress={() => onNavigate(item.name)}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      accessibilityRole="button"
      accessibilityLabel={item.label}
      accessibilityState={{ selected: isCurrent }}
    >
      <Animated.View style={[styles.navItemInner, animatedContainerStyle]}>
        <AnimatedIcon name={item.icon} style={animatedIconStyle} />
        <AnimatedText style={[styles.navItemText, animatedTextStyle]} numberOfLines={1}>
          {item.label}
        </AnimatedText>
      </Animated.View>
    </AnimatedPressable>
  );
};


// --- Main Bottom Navigation Component ---
const BottomNavigation: React.FC<BottomNavigationProps> = ({ navigation }) => {
  const route = useRoute();

  const currentInnerRoute = navigation.getState()?.routes?.find(r => r.name === 'MainApp')?.state?.routes?.slice(-1)[0]?.name;
  const currentRouteName = currentInnerRoute || 'Dashboard';

  const navigateTo = (screenName: keyof RootStackParamList): void => {
    if (currentRouteName !== screenName) {
        console.log(`BottomNavigation: Navigating via MainApp stack to screen: ${screenName}`);
        navigation.navigate('MainApp', { screen: screenName });
    } else {
        console.log(`BottomNavigation: Already on screen: ${screenName}`);
    }
  };

  return (
    <View style={styles.positioningContainer}>
      {/* BlurView remains, tint="dark" is appropriate for dark overlay */}
      <BlurView intensity={70} tint="dark" style={styles.blurContainer}>
        {/* Surface now gets the SOLID dark blue background color */}
        <Surface
          style={[styles.containerSurface, { backgroundColor: COLOR_NAV_BACKGROUND }]} // Apply solid dark blue
          // Consider adding elevation if you want a shadow, but BlurView often looks better without it
          // elevation={5}
        >
          <View style={styles.content}>
            {navItems.map((item) => (
              <AnimatedNavItem
                key={item.name}
                item={item}
                isCurrent={currentRouteName === item.name}
                onNavigate={navigateTo}
              />
            ))}
          </View>
        </Surface>
      </BlurView>
    </View>
  );
};

// --- Styles (Defined directly in this file) ---
const styles = StyleSheet.create({
    positioningContainer: {
        position: 'absolute',
        bottom: Platform.OS === 'ios' ? 30 : 20,
        left: 20,
        right: 20,
    },
    blurContainer: {
        borderRadius: 30,
        overflow: 'hidden',
    },
    containerSurface: {
        // Surface uses the backgroundColor passed inline
        overflow: 'hidden',
        // No explicit borderRadius needed if BlurView handles clipping
        // Background color set dynamically using the constant
    },
    content: {
        flexDirection: 'row',
        height: 60,
        alignItems: 'center',
        justifyContent: 'space-around',
        paddingHorizontal: 10,
    },
    navItemOuter: {
        flex: 1,
        height: '100%',
        justifyContent: 'center',
        alignItems: 'center',
    },
    navItemInner: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 8,
    },
    navItemText: {
        fontSize: 12,
        textAlign: 'center',
        // Color is handled dynamically by AnimatedNavItem
    },
    // Note: Icon color is handled dynamically by AnimatedNavItem via its style prop
});


export default BottomNavigation;