import type React from "react";
import { useState, useRef, useEffect, useCallback } from "react";
import { CameraView, type CameraType, useCameraPermissions } from "expo-camera";
import {
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  Button,
  Alert,
  ActivityIndicator,
  ImageBackground,
  Platform,
  Linking,
  Modal, // Still using Modal for the overlay effect when permission is not granted permanently
} from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import type { RouteProp } from "@react-navigation/native";
import type { StackNavigationProp } from "@react-navigation/stack";
import type { RootStackParamList } from "../types/navigation"; // Adjust path if needed
import { StatusBar } from "expo-status-bar";
import * as Location from "expo-location";
import * as FileSystem from "expo-file-system";
import * as ExpoLinking from 'expo-linking';

// --- Types ---
type CameraScreenNavigationProp = StackNavigationProp<RootStackParamList, "Camera">;
type CameraScreenRouteProp = RouteProp<RootStackParamList, "Camera">;

interface CameraRouteParams {
    onPhotoCapture: (uri: string, location: { latitude: number; longitude: number } | null) => void;
}

interface CameraScreenProps {
  navigation: CameraScreenNavigationProp;
  route: RouteProp<RootStackParamList, 'Camera'>;
}

// --- Constants ---
const ICON_SIZE = 30;
const CAPTURE_BUTTON_SIZE = 75;
const CONTROL_ICON_BUTTON_SIZE = 50;

// --- Helper Function ---
function formatBytes(bytes: number, decimals = 2): string {
  if (!+bytes || bytes < 0) return "0 Bytes";
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ["Bytes", "KB", "MB", "GB", "TB", "PB", "EB", "ZB", "YB"];
  if (bytes < k) return `${bytes} Bytes`;
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  const unitIndex = Math.min(i, sizes.length - 1);
  return `${Number.parseFloat((bytes / Math.pow(k, unitIndex)).toFixed(dm))} ${sizes[unitIndex]}`;
}


// --- Component ---
const CameraScreen: React.FC<CameraScreenProps> = ({ navigation, route }) => {
  const { onPhotoCapture = () => console.warn("CameraScreen: onPhotoCapture callback missing!") } = route.params ?? {};
  const insets = useSafeAreaInsets();

  const [facing, setFacing] = useState<CameraType>("back");
  // useCameraPermissions provides the permission status and request function.
  // It automatically checks/requests on mount if undetermined.
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();

  const [locationPermissionStatus, setLocationPermissionStatus] = useState<Location.PermissionStatus | null>(null);
  const [isTakingPicture, setIsTakingPicture] = useState(false);
  const [capturedPhotoUri, setCapturedPhotoUri] = useState<string | null>(null);
  const [capturedPhotoSize, setCapturedPhotoSize] = useState<string | null>(null);
  const [currentLocation, setCurrentLocation] = useState<{ latitude: number; longitude: number } | null>(null);
  const cameraRef = useRef<CameraView>(null);

  // --- Permission Logic ---

  // Effect for Location Permission - runs once on mount
  // We'll keep this separate as it's less critical to block the camera UI entirely
  useEffect(() => {
    (async () => {
      console.log("CameraScreen: Checking/Requesting location permission...");
      let { status } = await Location.getForegroundPermissionsAsync();
      setLocationPermissionStatus(status);

      if (status !== Location.PermissionStatus.GRANTED) {
        console.log("CameraScreen: Location permission not granted, requesting...");
        const { status: newStatus } = await Location.requestForegroundPermissionsAsync();
        setLocationPermissionStatus(newStatus);
        status = newStatus; // Use the potentially updated status
      }

      if (status === Location.PermissionStatus.GRANTED) {
        console.log("CameraScreen: Location permission granted.");
        // Attempt to get an initial location fix
        try {
          console.log("CameraScreen: Attempting to get initial location...");
          let location = await Location.getLastKnownPositionAsync();
          if (!location) {
             console.log("CameraScreen: No last known location, getting current position...");
             location = await Location.getCurrentPositionAsync({
                accuracy: Location.Accuracy.High
             });
          }
          if (location) {
            setCurrentLocation({
                latitude: location.coords.latitude,
                longitude: location.coords.longitude,
            });
            console.log("CameraScreen: Initial location obtained:", location.coords.latitude, location.coords.longitude);
          } else {
            console.warn("CameraScreen: Could not obtain initial location fix.");
            setCurrentLocation(null); // Explicitly set to null if fix fails
          }
        } catch (error: any) {
          console.error("CameraScreen: Error getting initial location:", error.message);
          setCurrentLocation(null); // Explicitly set to null on error
        }
      } else {
        console.log("CameraScreen: Location permission denied or undetermined. Location will not be available.");
        if (status === Location.PermissionStatus.DENIED) {
            console.warn("CameraScreen: Location explicitly denied. Photos won't include location.");
        }
        setCurrentLocation(null); // Ensure state reflects this
      }
    })();
    // Depend on the location hook functions/status if they were to change,
    // but typically this check runs once on mount for initial status.
  }, []); // Empty dependency array means this runs once on mount


  // --- Handlers for Permission UI (Modal or inline view) ---

  // This function is called when the user taps the "Grant Permission" button in our custom UI.
  // It re-attempts the native OS permission request.
  const handleGrantCameraPermission = useCallback(async () => {
    console.log("CameraScreen: Tapped 'Grant Camera Permission' button in custom UI.");
    // This call will trigger the native OS prompt again IF canAskAgain is true.
    // The component will re-render automatically when the permission state changes.
    const permissionResult = await requestCameraPermission();
    console.log("CameraScreen: Camera permission request result from custom UI:", permissionResult.status);
     // No need to manage a separate modal state, render logic handles showing/hiding the UI
  }, [requestCameraPermission]);


  // This function is called when the user taps the "Open Settings" button.
  const handleOpenSettings = useCallback(() => {
    console.log("CameraScreen: Tapped 'Open Settings' button.");
    // Use ExpoLinking for robust cross-platform settings opening
    ExpoLinking.openSettings().catch(err => {
      console.error("CameraScreen: Failed to open settings:", err);
      Alert.alert("Error", "Could not open settings. Please open your device settings manually.");
    });
    // Note: We don't navigate back here automatically. The user is expected
    // to go to settings and then return to the app.
  }, []);

  // This function is called when the user taps the "Go Back" or closes the custom UI.
  const handleClosePermissionUI = useCallback(() => {
    console.log("CameraScreen: Tapped 'Go Back' button on permission screen.");
    navigation.goBack(); // Exit the screen
  }, [navigation]);


  // --- Conditional Rendering Based on Camera Permission Status ---

  // State 1: Camera Permission hook still initializing.
  // This is the initial state before useCameraPermissions has determined anything.
  if (cameraPermission === null) {
     console.log("CameraScreen: Camera permissions hook is null (initializing)...");
    return (
      <View style={styles.centered}>
        <StatusBar style="dark" backgroundColor="#f0f0f0" />
        <ActivityIndicator size="large" color="#555" />
        <Text style={styles.message}>Checking Camera Permissions...</Text>
      </View>
    );
  }

  // State 2: Camera Permission is NOT granted. Show a UI explaining why and how to fix.
  // This will render if status is 'denied' or perhaps 'undetermined' *after* an initial check.
  // Importantly, this check comes AFTER the initial null check.
  if (cameraPermission.status !== 'granted') {
     console.log("CameraScreen: Camera permission status is NOT granted:", cameraPermission.status, "CanAskAgain:", cameraPermission.canAskAgain);

      // We use a Modal here purely for the overlay/dimming effect.
      // The content inside is the permission explanation UI.
      return (
         <Modal
            animationType="slide"
            transparent={true}
            visible={true} // Always visible when this render path is active
            onRequestClose={handleClosePermissionUI} // Handle hardware back button on Android
         >
            <View style={styles.modalOverlay}>
               <View style={styles.modalContent}>
                  <MaterialCommunityIcons name="camera-off" size={48} color="#e53935" style={{ marginBottom: 15 }} />
                  <Text style={styles.modalTitle}>Camera Access Required</Text>
                  <Text style={styles.modalMessage}>
                     To take photos, this app needs access to your camera.
                  </Text>
                  {/*
                    Show 'Grant Permission' button if the OS allows us to ask again.
                    Tapping this triggers the native OS prompt if it hasn't been shown twice,
                    or just updates the state if it has (and canAskAgain was true).
                  */}
                  {cameraPermission.canAskAgain ? (
                     <>
                         <Text style={[styles.modalMessage, { fontSize: 14, marginBottom: 20 }]}>
                            Tap "Grant Permission" below to allow access.
                         </Text>
                         <View style={{ width: '100%', marginTop: 5 }}>
                             <Button onPress={handleGrantCameraPermission} title="Grant Camera Permission" />
                         </View>
                     </>
                  ) : (
                     /*
                       Show 'Open Settings' button if we cannot ask again (permanently denied).
                       In this state, the native prompt will never appear automatically.
                     */
                     <>
                         <Text style={[styles.modalMessage, { fontSize: 14, marginBottom: 20 }]}>
                            You have previously denied camera access. Please enable it manually in your device settings.
                         </Text>
                         <View style={{ width: '100%', marginTop: 5 }}>
                             <Button onPress={handleOpenSettings} title="Open Settings" />
                         </View>
                     </>
                  )}
                   {/* Always provide a way to leave the screen */}
                   <View style={{ width: '100%', marginTop: 10 }}>
                      <Button onPress={handleClosePermissionUI} title="Go Back" color="#888" />
                   </View>
               </View>
            </View>
         </Modal>
      );
  }

  // State 3: Camera Permission is granted. Render the camera view or preview.
  // This block is reached ONLY if cameraPermission.status === 'granted'

  // --- Actions (remain the same) ---
  function toggleCameraFacing() {
    if (isTakingPicture) return;
    console.log("CameraScreen: Toggling camera facing");
    setFacing((f) => (f === "back" ? "front" : "back"));
  }

  const takePicture = async () => {
    // Defensive check, though render logic should prevent this state
    if (cameraPermission?.status !== 'granted') {
        console.warn("CameraScreen: Attempted to take picture without camera permission.");
        return; // Should not happen in this render flow
    }

    if (!cameraRef.current || isTakingPicture) {
      console.log("CameraScreen: Camera not ready or already taking picture.");
      return;
    }

    setIsTakingPicture(true);
    console.log("CameraScreen: Attempting to take picture...");
    setCapturedPhotoUri(null);
    setCapturedPhotoSize(null);
    let locationForPhoto: { latitude: number; longitude: number } | null = null;

    // --- Update Location ---
    if (locationPermissionStatus === Location.PermissionStatus.GRANTED) {
      try {
        console.log("CameraScreen: Getting location right before capture...");
        const currentLocationData = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.High,
        });
        locationForPhoto = {
          latitude: currentLocationData.coords.latitude,
          longitude: currentLocationData.coords.longitude,
        };
        setCurrentLocation(locationForPhoto);
        console.log("CameraScreen: Location updated for capture:", locationForPhoto.latitude, locationForPhoto.longitude);
      } catch (error: any) {
         if (error.code === "E_LOCATION_TIMEOUT") {
             console.warn("CameraScreen: Getting location timed out before capture. Using last known location (if available).");
             locationForPhoto = currentLocation;
         } else {
             console.error("CameraScreen: Error getting location before capture:", error.message);
             locationForPhoto = currentLocation;
         }
         if (!locationForPhoto) {
             console.warn("CameraScreen: No location available even after fallback.");
         }
      }
    } else {
      console.log("CameraScreen: Location permission not granted, location will be null for this photo.");
      locationForPhoto = null;
      setCurrentLocation(null);
    }

    // --- Take Picture ---
    try {
      console.log("CameraScreen: Calling takePictureAsync...");
      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.6, // Photo is captured with this quality/compression
      });
      console.log("CameraScreen: Picture taken successfully. URI:", photo?.uri);

      if (photo?.uri) {
        setCapturedPhotoUri(photo.uri); // This triggers the preview UI

        // --- Get File Size ---
        try {
          console.log("CameraScreen: Getting file info for:", photo.uri);
           // FileSystem.getInfoAsync works directly on the URI from takePictureAsync
          const fileInfo = await FileSystem.getInfoAsync(photo.uri, { size: true });

          if (fileInfo.exists && fileInfo.size !== undefined) {
            const formattedSize = formatBytes(fileInfo.size);
            console.log("CameraScreen: File size:", formattedSize);
            setCapturedPhotoSize(formattedSize);
          } else {
            console.warn("CameraScreen: Could not get file info or size for:", photo.uri, fileInfo);
            setCapturedPhotoSize("Size N/A");
          }
        } catch (fileError: any) {
          console.error("CameraScreen: Error getting file info:", fileError.message);
          setCapturedPhotoSize("Size Error");
        }

      } else {
        throw new Error("takePictureAsync did not return a valid URI.");
      }
    } catch (error) {
      console.error("CameraScreen: Failed to take picture:", error);
      Alert.alert("Capture Error", `Could not take picture: ${error instanceof Error ? error.message : String(error)}`);
      setCapturedPhotoUri(null);
      setCapturedPhotoSize(null);
      setIsTakingPicture(false);
    }
    // isTakingPicture remains true if successful, resets in handleRetake/handleUsePhoto
  };

  const handleRetake = () => {
    console.log("CameraScreen: Retaking photo.");
    // Delete the temporary file because the user is discarding it *within this screen*
    if (capturedPhotoUri) {
      FileSystem.deleteAsync(capturedPhotoUri, { idempotent: true })
        .then(() => console.log("CameraScreen: Deleted temporary photo file on retake:", capturedPhotoUri))
        .catch(err => console.error("CameraScreen: Failed to delete temporary photo file on retake:", err));
    }
    setCapturedPhotoUri(null);
    setCapturedPhotoSize(null);
    setIsTakingPicture(false); // Allow taking picture again
  };

  const handleUsePhoto = () => {
    if (capturedPhotoUri) {
      console.log("CameraScreen: Using captured photo:", capturedPhotoUri, "| Size:", capturedPhotoSize);
      console.log("CameraScreen: Location data being passed:", currentLocation);

      // Pass the URI and location back to the calling screen
      onPhotoCapture(capturedPhotoUri, currentLocation);

      // *** IMPORTANT CHANGE ***
      // REMOVED: Deletion of the temporary file is now the responsibility
      // of the screen that receives the photo URI (AddFieldUpdateScreen).
      // FileSystem.deleteAsync(capturedPhotoUri, { idempotent: true })
      //   .then(() => console.log("CameraScreen: Deleted temporary photo file:", capturedPhotoUri))
      //   .catch(err => console.error("CameraScreen: Failed to delete temporary photo file:", err));

      navigation.goBack();
    } else {
      console.error("CameraScreen: handleUsePhoto called but capturedPhotoUri is null.");
      setIsTakingPicture(false);
      setCapturedPhotoUri(null);
      setCapturedPhotoSize(null);
    }
  };

  // --- Conditional Rendering: Preview ---
  if (capturedPhotoUri) {
    return (
      <View style={styles.container}>
        <StatusBar style="light" backgroundColor="black" />
        <ImageBackground source={{ uri: capturedPhotoUri }} style={styles.previewImage} resizeMode="contain">
          <SafeAreaView style={styles.previewControlsSafeArea} edges={["top", "bottom"]}>
            <View style={[styles.previewTopBar, { paddingTop: insets.top }]} />

            <View style={[styles.previewBottomBar, { paddingBottom: Math.max(insets.bottom, 10) }]}>
              <TouchableOpacity
                onPress={handleRetake}
                style={styles.previewActionButton}
                accessibilityLabel="Retake photo"
              >
                <MaterialCommunityIcons name="camera-retake-outline" size={ICON_SIZE} color="white" />
                <Text style={styles.previewActionText}>Retake</Text>
              </TouchableOpacity>

              <View style={styles.fileSizeContainer}>
                {capturedPhotoSize ? (
                  <Text style={styles.fileSizeText}>{capturedPhotoSize}</Text>
                ) : (
                  <ActivityIndicator size="small" color="#ccc" />
                )}
              </View>

              <TouchableOpacity
                onPress={handleUsePhoto}
                style={styles.previewActionButton}
                accessibilityLabel="Use this photo"
              >
                <MaterialCommunityIcons name="check-circle-outline" size={ICON_SIZE} color="white" />
                <Text style={styles.previewActionText}>Use Photo</Text>
              </TouchableOpacity>
            </View>
          </SafeAreaView>
        </ImageBackground>
      </View>
    );
  }

  // --- Conditional Rendering: Camera View ---
  // This is the final render path, only reached if cameraPermission.status === 'granted'
  return (
    <View style={styles.container}>
      <StatusBar style="light" backgroundColor="black" translucent={false} />
      {/* CameraView render is safe here because we only render this block if permission is granted */}
      <CameraView
          style={styles.camera}
          facing={facing}
          ref={cameraRef}
          mode="picture"
      />
      <SafeAreaView style={styles.controlsSafeArea} edges={["top", "bottom"]} pointerEvents="box-none">
        <View style={[styles.topControlsBar, { paddingTop: insets.top }]}>
          <TouchableOpacity
            onPress={() => navigation.goBack()}
            style={styles.iconButtonContainer}
            accessibilityLabel="Go back"
          >
            <MaterialCommunityIcons name="close" size={ICON_SIZE} color="white" style={styles.iconShadow} />
          </TouchableOpacity>
          <View style={styles.iconButtonContainer} />
        </View>

        <View style={[styles.bottomControlsBar, { paddingBottom: Math.max(insets.bottom, 10) }]}>
           <View style={styles.iconButtonContainer}>
                {locationPermissionStatus === Location.PermissionStatus.GRANTED && currentLocation && (
                    <MaterialCommunityIcons name="map-marker" size={ICON_SIZE * 0.7} color="#4CAF50" style={styles.iconShadow} />
                )}
                 {locationPermissionStatus === Location.PermissionStatus.GRANTED && !currentLocation && (
                    <MaterialCommunityIcons name="map-marker-off-outline" size={ICON_SIZE * 0.7} color="#FFEB3B" style={styles.iconShadow} />
                )}
                {locationPermissionStatus !== Location.PermissionStatus.GRANTED && (
                    <MaterialCommunityIcons name="map-marker-off" size={ICON_SIZE * 0.7} color="#F44336" style={styles.iconShadow} />
                )}
           </View>

          <TouchableOpacity
            style={styles.captureButtonContainer}
            onPress={takePicture}
            disabled={isTakingPicture}
            accessibilityLabel="Take picture"
            accessibilityState={{ disabled: isTakingPicture }}
          >
            <View style={styles.captureButtonOuterRing}>
              {isTakingPicture ? (
                <ActivityIndicator size="large" color="#fff" />
              ) : (
                <View style={styles.captureButtonInnerCore} />
              )}
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.iconButtonContainer}
            onPress={toggleCameraFacing}
            disabled={isTakingPicture}
            accessibilityLabel="Flip camera"
            accessibilityState={{ disabled: isTakingPicture }}
          >
            <MaterialCommunityIcons name="camera-flip-outline" size={ICON_SIZE} color="white" style={styles.iconShadow} />
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    </View>
  );
};

// --- Styles (remain the same) ---
const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: 'black',
    },
    centered: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        padding: 30,
        backgroundColor: '#f0f0f0',
    },
    message: {
        textAlign: 'center',
        fontSize: 17,
        lineHeight: 24,
        color: '#333',
        marginBottom: 25,
    },
    permissionButtons: {
        width: '80%',
        alignItems: 'center',
    },
    camera: {
        flex: 1,
    },
    controlsSafeArea: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        justifyContent: 'space-between',
    },
    topControlsBar: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 15,
        paddingTop: 10,
        backgroundColor: 'rgba(0, 0, 0, 0.2)',
    },
    bottomControlsBar: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 25,
        paddingBottom: 10,
        paddingTop: 15,
        backgroundColor: 'rgba(0, 0, 0, 0.35)',
    },
    iconButtonContainer: {
        width: CONTROL_ICON_BUTTON_SIZE,
        height: CONTROL_ICON_BUTTON_SIZE,
        justifyContent: 'center',
        alignItems: 'center',
    },
    iconShadow: {
        textShadowColor: 'rgba(0, 0, 0, 0.6)',
        textShadowOffset: { width: 0, height: 1 },
        textShadowRadius: 3,
    },
    captureButtonContainer: {
        justifyContent: 'center',
        alignItems: 'center',
        width: CAPTURE_BUTTON_SIZE + 10,
        height: CAPTURE_BUTTON_SIZE + 10,
    },
    captureButtonOuterRing: {
        width: CAPTURE_BUTTON_SIZE,
        height: CAPTURE_BUTTON_SIZE,
        borderRadius: CAPTURE_BUTTON_SIZE / 2,
        borderWidth: 4,
        borderColor: 'rgba(255, 255, 255, 0.9)',
        backgroundColor: 'rgba(255, 255, 255, 0.2)',
        justifyContent: 'center',
        alignItems: 'center',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.3,
        shadowRadius: 3,
        elevation: 5,
    },
    captureButtonInnerCore: {
        width: CAPTURE_BUTTON_SIZE * 0.85,
        height: CAPTURE_BUTTON_SIZE * 0.85,
        borderRadius: (CAPTURE_BUTTON_SIZE * 0.85) / 2,
        backgroundColor: 'white',
    },
    previewImage: {
        flex: 1,
        backgroundColor: 'black',
        justifyContent: 'flex-end',
    },
    previewControlsSafeArea: {
        justifyContent: 'space-between',
    },
    previewTopBar: {
        minHeight: 44,
    },
    previewBottomBar: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 20,
        paddingTop: 15,
        paddingBottom: 10,
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
    },
    previewActionButton: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 10,
        minWidth: 90,
    },
    previewActionText: {
        color: 'white',
        fontSize: 15,
        fontWeight: '600',
        marginTop: 4,
        textShadowColor: 'rgba(0, 0, 0, 0.6)',
        textShadowOffset: { width: 0, height: 1 },
        textShadowRadius: 3,
    },
    fileSizeContainer: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 10,
    },
    fileSizeText: {
        color: '#E0E0E0',
        fontSize: 13,
        fontWeight: '500',
        textShadowColor: 'rgba(0, 0, 0, 0.7)',
        textShadowOffset: { width: 0, height: 1 },
        textShadowRadius: 2,
    },

    modalOverlay: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: 'rgba(0, 0, 0, 0.7)',
        paddingHorizontal: 20,
    },
    modalContent: {
        backgroundColor: 'white',
        borderRadius: 10,
        padding: 25,
        alignItems: 'center',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.25,
        shadowRadius: 4,
        elevation: 5,
        width: '90%',
        maxWidth: 400,
    },
    modalTitle: {
        fontSize: 20,
        fontWeight: 'bold',
        marginBottom: 15,
        textAlign: 'center',
        color: '#333',
    },
    modalMessage: {
        fontSize: 16,
        textAlign: 'center',
        marginBottom: 10,
        lineHeight: 22,
        color: '#555',
    },
});


export default CameraScreen;