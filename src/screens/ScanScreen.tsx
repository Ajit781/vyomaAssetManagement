// src/screens/ScanScreen.tsx

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
    View,
    Text,
    StyleSheet,
    StatusBar,
    Button,
    Alert,
    ActivityIndicator,
    Platform,
    Linking,
    AppState,
    AppStateStatus
} from 'react-native';
import { useNavigation, useIsFocused, NavigationProp } from '@react-navigation/native';
import { CameraView, useCameraPermissions, BarcodeScanningResult } from 'expo-camera';
import * as SecureStore from 'expo-secure-store';
import { MaterialCommunityIcons } from '@expo/vector-icons';

// --- Interfaces ---
interface NodalOfficer {
    projectId: number;
    userId: number;
    userName: string;
    userFullName: string;
    userPhoneNumber: string;
    userEmailId: string;
    userIsActive: number;
}

interface LocationData {
    projectLocationId: number;
    projectLocation: string;
    latitude: string;
    longitude: string;
}

interface ProjectDetails {
    projectID: number;
    projectDistrictID: number;
    projectType: string;
    projectDeparmentID: number;
    projectName: string;
    projectAmount: number;
    natureofWork: string;
    projectDescription: string;
    projectStartDate: string;
    projectEndDate: string | null;
    sourceofFund: string;
    projectExpectedCompletionDate: string;
    DefectLiabilityPeriod: string;
    step: number;
    projectStatus: number;
    projectCreaton: string;
    nodalOfficers: NodalOfficer[];
    locationData: LocationData[];
}

interface ApiResponse {
    status: number;
    message: string;
    data: ProjectDetails;
}

// --- Constants ---
const TOKEN_KEY = "authToken";
const API_BASE_URL = "https://wbassetmgmtservice.link";
const API_ENDPOINT = `${API_BASE_URL}/api/show-project-by-id`;
// MODIFICATION: Define the maximum number of attempts for the API call
const MAX_API_ATTEMPTS = 2;


// --- Component ---
const ScanScreen: React.FC = () => {
    const navigation = useNavigation<any>();
    const isFocused = useIsFocused();

    const [isLoading, setIsLoading] = useState(false);
    const [permission, requestPermission] = useCameraPermissions();
    const scannedRef = useRef(false);
    const [hasPermission, setHasPermission] = useState<boolean | null>(null);

    // ... (rest of the hooks and helper functions remain the same) ...

    useEffect(() => {
        const handleAppStateChange = async (nextAppState: AppStateStatus) => {
            if (nextAppState === 'active') {
                if (!permission?.granted) {
                    const currentStatus = await CameraView.requestCameraPermissionsAsync();
                    setHasPermission(currentStatus.granted);
                 } else if (permission?.granted && hasPermission !== true) {
                     setHasPermission(true);
                 }
            }
        };
        const subscription = AppState.addEventListener('change', handleAppStateChange);
        return () => {
            subscription.remove();
        };
    }, [permission, requestPermission, hasPermission]);


    useEffect(() => {
        if (isFocused) {
            (async () => {
                const currentStatus = await CameraView.requestCameraPermissionsAsync();
                setHasPermission(currentStatus.granted);
            })();
        } else {
             if (!isLoading) {
                scannedRef.current = false;
             }
        }
    }, [isFocused]);


     useEffect(() => {
         if (permission) {
            if (hasPermission !== permission.granted) {
                setHasPermission(permission.granted);
            }
         }
    }, [permission]);


    useEffect(() => {
        const unsubscribeFocus = navigation.addListener('focus', () => {
            StatusBar.setBarStyle('dark-content');
            scannedRef.current = false;
        });
        return () => {
            unsubscribeFocus();
        };
    }, [navigation]);


    const handleLogout = useCallback( async (errorMessage?: string) => {
        setIsLoading(false);
        scannedRef.current = false;
        try {
            await SecureStore.deleteItemAsync(TOKEN_KEY);
        }
        catch (error) {
            console.error("[handleLogout] Error deleting token:", error);
        }
        finally {
            navigation.reset({ index: 0, routes: [{ name: "Login" }] });
            Alert.alert(
                "Session Invalid",
                errorMessage || "Your session has expired. Please log in again.",
                [{ text: "OK" }],
            );
        }
    }, [navigation]);


    // --- Main Function to Handle Scan Result ---
    const handleScan = useCallback( async (scannedDataString: string) => {
        console.log(`[handleScan] Initiated with raw scanned data: ${scannedDataString}`);

        if (isLoading) {
            console.warn("[handleScan] Already processing a scan, ignoring.");
            return;
        }
        setIsLoading(true);

        try {
            // Step 1: Get Auth Token (this happens once before any retries)
            const token = await SecureStore.getItemAsync(TOKEN_KEY);
            if (!token) {
                await handleLogout("Authentication token not found. Please log in again.");
                return;
            }

            // Step 2: Extract Project ID (this also happens once)
            const parts = scannedDataString.split('-');
            const extractedId = parts.pop()?.trim();
            if (!extractedId || isNaN(parseInt(extractedId))) {
                throw new Error(`Could not find a valid numeric Project ID at the end of the scanned data: '${scannedDataString}'`);
            }
            const requestBody = { ProjectID: extractedId };
            console.log(`[handleScan] Prepared request for ProjectID: ${extractedId}`);


            // ====================================================================
            // --- MODIFICATION: API Call with Retry Logic ---
            // ====================================================================

            // We loop up to MAX_API_ATTEMPTS (which is 2)
            for (let attempt = 1; attempt <= MAX_API_ATTEMPTS; attempt++) {
                console.log(`[handleScan] API Call Attempt #${attempt}`);

                const response = await fetch(API_ENDPOINT, {
                    method: 'POST',
                    headers: {
                        'Authorization': `Bearer ${token}`,
                        'Content-Type': 'application/json',
                        'Accept': 'application/json',
                    },
                    body: JSON.stringify(requestBody),
                });

                // Non-retryable errors: Auth failures should log out immediately.
                if (response.status === 401 || response.status === 403) {
                    await handleLogout(`Authentication error (${response.status}).`);
                    return; // Exit the function entirely
                }

                // Any other server error (e.g., 500) will be caught by the outer catch block and will not retry.
                if (!response.ok) {
                    let errorMsg = `API request failed with status ${response.status}.`;
                    try {
                        const errorJson = JSON.parse(await response.text());
                        errorMsg = errorJson.message || errorMsg;
                    } catch (e) { /* ignore */ }
                    throw new Error(errorMsg); // Throw to the main catch block
                }

                const responseData: ApiResponse = await response.json();

                // Case 1: Success! Navigate and exit the function.
                if (responseData.status === 0 && responseData.data) {
                    console.log('[handleScan] API Call Successful. Navigating to WorkOrderDetail.');
                    navigation.navigate('WorkOrderDetail', {
                        projectId: responseData.data.projectID
                    });
                    return; // Important: Exit the function successfully.
                }

                // Case 2: "No project found" - This is our retryable condition.
                const errorMessage = responseData.message || 'API logic error.';
                if (errorMessage.toLowerCase().includes("no project found")) {
                    console.warn(`[handleScan] Attempt ${attempt}: "No project found".`);
                    // If this was the LAST attempt, throw the error so the user sees it.
                    if (attempt === MAX_API_ATTEMPTS) {
                        throw new Error(errorMessage);
                    }
                    // Otherwise, the loop will just continue to the next attempt.
                    console.log("[handleScan] Retrying...");
                    continue; 
                }
                
                // Case 3: Any other API logic error (status != 0, but not "no project found")
                // This is considered a final error, so we throw it.
                throw new Error(errorMessage);
            }
            // ====================================================================
            // --- END OF MODIFICATION ---
            // ====================================================================

        } catch (error: any) {
            // This outer catch block now handles all FINAL errors after retries have failed.
            console.error('[handleScan] Final error after all attempts:', error);
            Alert.alert('Scan Processing Error', error.message || 'An unexpected error occurred. Please try again.');
            scannedRef.current = false; // Allow user to scan again after a final error.
        } finally {
             setIsLoading(false);
        }
    }, [isLoading, navigation, handleLogout]);


    const handleBarCodeScanned = useCallback( (scanningResult: BarcodeScanningResult) => {
        if (!scannedRef.current && !isLoading) {
            scannedRef.current = true;
            console.log(`[handleBarCodeScanned] Scanned QR Text: "${scanningResult.data}"`);
            handleScan(scanningResult.data);
        }
    }, [isLoading, handleScan]);


    // --- Render Logic (No changes here) ---
    if (hasPermission === null) {
        return (
            <View style={styles.container}>
                <Text style={styles.infoText}>Checking camera permissions...</Text>
                <ActivityIndicator size="large" color="#FFFFFF" />
            </View>
        );
    }

    if (hasPermission === false) {
        return (
            <View style={styles.container}>
                <MaterialCommunityIcons name="camera-off" size={60} color="#FFAAAA" style={{ marginBottom: 20 }} />
                <Text style={styles.infoText}>Camera permission is required to scan QR codes.</Text>
                <Button title="Grant Permission" onPress={requestPermission} />
                <View style={{ marginTop: 15 }}>
                    <Button
                        title="Open App Settings"
                        onPress={() => Linking.openSettings()}
                        color="#CCCCCC"
                    />
                </View>
                 <View style={styles.backButtonContainer}>
                    <Button title="Go Back" onPress={() => navigation.goBack()} color="#FF6347"/>
                 </View>
            </View>
        );
    }

    return (
        <View style={styles.container}>
            {isFocused && hasPermission ? (
                <CameraView
                    style={StyleSheet.absoluteFillObject}
                    onBarcodeScanned={handleBarCodeScanned}
                    barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
                    facing="back"
                />
            ) : (
                 <View style={StyleSheet.absoluteFillObject} >
                     <Text style={styles.pausedText}>Camera Paused</Text>
                 </View>
            )}

            <View style={styles.overlay}>
                 <Text style={styles.overlayText}>Point camera at the Project QR Code</Text>
                 <View style={styles.targetBoxOuter}>
                    <View style={styles.targetBoxInner} />
                 </View>

                 {isLoading && (
                     <View style={styles.loadingOverlay}>
                         <ActivityIndicator size="large" color="#FFFFFF" />
                         <Text style={styles.loadingText}>Verifying Project...</Text>
                     </View>
                 )}
             </View>
        </View>
    );
};

// --- Styles (No changes here) ---
const styles = StyleSheet.create({
    container: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: '#000000',
    },
    infoText: {
        fontSize: 16,
        color: '#FFFFFF',
        textAlign: 'center',
        marginBottom: 20,
        paddingHorizontal: 30,
    },
    overlay: {
        ...StyleSheet.absoluteFillObject,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: 'transparent',
    },
    overlayText: {
        fontSize: 18,
        fontWeight: '600',
        color: '#FFFFFF',
        position: 'absolute',
        top: Platform.OS === 'ios' ? 120 : 80,
        textAlign: 'center',
        backgroundColor: 'rgba(0,0,0,0.5)',
        paddingHorizontal: 15,
        paddingVertical: 8,
        borderRadius: 8,
    },
    targetBoxOuter: {
         width: 280,
         height: 280,
         justifyContent: 'center',
         alignItems: 'center',
    },
    targetBoxInner: {
        width: 250,
        height: 250,
        borderWidth: 3,
        borderColor: '#00FF00',
        borderRadius: 12,
        backgroundColor: 'rgba(255, 255, 255, 0.05)',
    },
    loadingOverlay: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: 'rgba(0, 0, 0, 0.75)',
        justifyContent: 'center',
        alignItems: 'center',
        zIndex: 10,
    },
    loadingText: {
        color: '#FFFFFF',
        marginTop: 15,
        fontSize: 16,
        fontWeight: 'bold',
    },
     pausedText: {
        color: 'rgba(255,255,255,0.7)',
        textAlign: 'center',
        marginTop: '50%',
        fontSize: 16,
    },
    backButtonContainer: {
         marginTop: 40,
    },
});

export default ScanScreen;