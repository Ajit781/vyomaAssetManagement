// src/screens/AddFieldUpdateScreen.tsx

// NOTE: This implementation now uses a floating, pure-JS date picker.
// Please install it: npm install react-native-modern-datepicker
import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
    StyleSheet,
    View,
    ScrollView,
    TouchableOpacity,
    Image,
    Alert,
    Platform,
    LayoutAnimation,
    UIManager,
    KeyboardAvoidingView,
    ActivityIndicator,
    StatusBar,
    Dimensions,
    Animated,
    Keyboard,
    Modal, // Using the standard React Native Modal
} from 'react-native';
import {
    Text,
    Appbar,
    Surface,
    Button,
    Divider,
    TextInput,
    HelperText,
    Snackbar,
    Portal,
    Menu,
    IconButton,
    useTheme,
    ProgressBar,
} from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
// NEW: Import the modern, pure-JS date picker
import DatePicker from 'react-native-modern-datepicker';
// REMOVED: All other date pickers are no longer needed.
import * as ImageManipulator from "expo-image-manipulator";
import * as SecureStore from "expo-secure-store";
import * as Location from 'expo-location';
import * as FileSystem from 'expo-file-system';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import type { StackNavigationProp } from "@react-navigation/stack";
import type { RouteProp, NavigationAction } from "@react-navigation/native";
import type { RootStackParamList } from "../types/navigation";
import * as Device from 'expo-device';
import * as Network from 'expo-network';
import { API_ENDPOINTS } from '../../services/api-service';
import * as NavigationBar from 'expo-navigation-bar';

// --- Platform Specific Setup ---
if (Platform.OS === "android" && UIManager.setLayoutAnimationEnabledExperimental) {
    try { UIManager.setLayoutAnimationEnabledExperimental(true); }
    catch (error) { console.warn("AddFieldUpdateScreen: Failed to enable LayoutAnimation:", error); }
}

// --- Type Definitions ---
interface Photo { id: string; uri: string; timestamp: string; location: { latitude: number; longitude: number } | null; slotIndex: number; }
type AddFieldUpdateScreenNavigationProp = StackNavigationProp<RootStackParamList, "AddFieldUpdate">;
type AddFieldUpdateScreenRouteProp = RouteProp<RootStackParamList, "AddFieldUpdate">;

interface AddFieldUpdateScreenProps {
    navigation: AddFieldUpdateScreenNavigationProp;
    route: RouteProp<RootStackParamList, 'AddFieldUpdate'>;
}

// --- Constants ---
const TOKEN_KEY = "authToken";
const USER_TYPE_KEY = "userTypeId";
const TYPE_50_VALUE = '50';
const MAX_PHOTOS = 2;
const windowWidth = Dimensions.get('window').width;
const windowHeight = Dimensions.get('window').height;
const KEYBOARD_VERTICAL_OFFSET = Platform.OS === 'ios' ? 60 : 0;
const DEFAULT_NAV_BAR_COLOR = '#FFFFFF';
const UPLOAD_TIMEOUT = 60000;
const FILE_READINESS_DELAY = 200;
const COMPLETED_STATUS_STRING = 'completed';


// --- Styles Function ---
const getStyles = (theme: ReactNativePaper.Theme) => StyleSheet.create({
    flexOne: { flex: 1, backgroundColor: theme.colors.background },
    appbar: { backgroundColor: theme.colors.surface, elevation: 2, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.colors.outlineVariant, },
    appbarTitle: { color: theme.colors.onSurface, fontSize: 18, fontWeight: 'bold'},
    appbarSubtitle: { color: theme.colors.onSurfaceVariant, fontSize: 12, marginTop: -2},
    scrollView: { flex: 1, backgroundColor: theme.colors.background },
    scrollContentContainer: { paddingHorizontal: 16, paddingBottom: 30, paddingTop: 16, },
    section: { marginBottom: 24, },
    sectionTitle: { fontSize: 16, fontWeight: "bold", marginBottom: 12, color: theme.colors.onSurface },
    divider: { marginVertical: 20, backgroundColor: theme.colors.outlineVariant },
    inlineErrorSurface: { flexDirection: "row", alignItems: "center", paddingVertical: 8, paddingHorizontal: 12, borderRadius: 8, marginBottom: 16, backgroundColor: theme.colors.errorContainer, elevation: 0, borderLeftWidth: 4, borderLeftColor: theme.colors.error },
    inlineErrorText: { color: theme.colors.onErrorContainer, flex: 1, fontSize: 13, fontWeight: "500" },
    captureButton: { borderRadius: 8, paddingVertical: 8, marginBottom: 8, alignSelf: "flex-start", elevation: 1, backgroundColor: theme.colors.primary },
    photosContainer: { flexDirection: 'row', justifyContent: 'flex-start', alignItems: 'center', marginBottom: 12, gap: 10, flexWrap: 'wrap' },
    photoSlot: { width: (windowWidth - 32 - 10) / 2, maxWidth: 200, aspectRatio: 4/3, borderRadius: 8, overflow: 'hidden', backgroundColor: theme.colors.surfaceVariant, elevation: 1, position: 'relative', borderWidth: StyleSheet.hairlineWidth, borderColor: theme.colors.outline, justifyContent: 'center', alignItems: 'center' },
    photoImage: { flex: 1, width: '100%', height: '100%', },
    emptyPhotoSlot: { width: (windowWidth - 32 - 10) / 2, maxWidth: 200, aspectRatio: 4/3, borderRadius: 8, overflow: 'hidden', backgroundColor: theme.colors.surfaceVariant, borderWidth: 1, borderColor: theme.colors.outlineVariant, borderStyle: 'dashed', justifyContent: 'center', alignItems: 'center' },
    emptyPhotoText: { fontSize: 14, fontWeight: '500', marginTop: 8, textAlign: 'center', color: theme.colors.onSurfaceVariant },
    photoInfoOverlay: { position: "absolute", top: 6, right: 6, backgroundColor: "rgba(0,0,0,0.6)", borderRadius: 8, paddingVertical: 3, paddingHorizontal: 5, flexDirection: 'row', alignItems: 'center' },
    deleteHintOverlay: { position: "absolute", bottom: 0, left: 0, right: 0, backgroundColor: "rgba(0,0,0,0.5)", paddingVertical: 4, alignItems: 'center' },
    deleteHintText: { color: '#FFFFFF', fontSize: 11, fontWeight: '500' },
    helperTextPhotosCount: { textAlign: "left", marginTop: 0, marginBottom: 12, fontSize: 12, color: theme.colors.onSurfaceVariant, fontStyle: 'italic', minHeight: 16 },
    notesInput: { marginBottom: 12, fontSize: 14, backgroundColor: theme.colors.background, minHeight: 58 },
    notesInputMultiline: { marginBottom: 12, fontSize: 14, backgroundColor: theme.colors.background, minHeight: 100, textAlignVertical: 'top' },
    saveButtonContainer: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: Platform.OS === 'ios' ? 8 : 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.colors.outlineVariant, backgroundColor: theme.colors.surface, alignItems: 'center' },
    saveButton: { borderRadius: 25, paddingVertical: 8, elevation: 2, width: '100%', marginBottom: 4 },
    saveButtonLabel: { fontSize: 16, letterSpacing: 0.5 },
    snackbar: { bottom: Platform.OS === 'ios' ? 95 : 80, marginHorizontal: 10, borderRadius: 8, elevation: 6 },
    previewModalContainer: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.9)', justifyContent: 'center', alignItems: 'center', padding: 0, margin: 0 },
    previewImage: { width: '100%', height: '90%' },
    previewCloseButton: { position: 'absolute', top: Platform.OS === 'ios' ? 60 : 30, right: 20, borderRadius: 20 },
    successModalBackdrop: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.4)' },
    successModalContainer: { padding: 20, marginHorizontal: 40, backgroundColor: 'white', borderRadius: 15, alignItems: 'center', elevation: 10, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.25, shadowRadius: 4 },
    successModalContent: { alignItems: 'center', padding: 20 },
    successModalText: { marginTop: 15, fontSize: 18, fontWeight: 'bold', color: '#333333', textAlign: 'center' },
    uploadingOverlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center', zIndex: 10, },
    uploadingText: { color: 'white', fontSize: 18, marginTop: 10, fontWeight: 'bold' },
    progressBar: { width: '80%', marginTop: 20 },
    // --- NEW STYLES for the floating date picker modal ---
    datePickerModalBackdrop: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.5)' },
    datePickerModalContainer: { backgroundColor: theme.colors.surface, borderRadius: 15, padding: 15, marginHorizontal: 20, width: '90%', shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.25, shadowRadius: 4, elevation: 5 },
    datePickerModalButtons: { flexDirection: 'row', justifyContent: 'flex-end', marginTop: 10, },
});

// --- Component ---
const AddFieldUpdateScreen: React.FC<AddFieldUpdateScreenProps> = ({ navigation, route }) => {
    const { projectId, projectName, projectStep } = route.params;
    const theme = useTheme();
    const styles = getStyles(theme);

    // --- State Variables ---
    const [documentRemarks, setDocumentRemarks] = useState<string>("");
    const [descriptionOfProject, setDescriptionOfProject] = useState<string>("");
    const [note, setNote] = useState<string>("");
    const [photos, setPhotos] = useState<Photo[]>([]);
    const [progressPercentage, setProgressPercentage] = useState<string>('');
    const [financialPercentage, setFinancialPercentage] = useState<string>('');
    const [isUploading, setIsUploading] = useState<boolean>(false);
    const [uploadError, setUploadError] = useState<string | null>(null);
    const [deviceInfo, setDeviceInfo] = useState<{ deviceId: string | null; macAddress: string | null; locationIp: string | null }>({ deviceId: null, macAddress: null, locationIp: null });
    const [snackbarVisible, setSnackbarVisible] = useState(false);
    const [snackbarMessage, setSnackbarMessage] = useState("");
    const [descriptionMenuVisible, setDescriptionMenuVisible] = useState(false);
    const [isPreviewModalVisible, setIsPreviewModalVisible] = useState(false);
    const [previewImageUri, setPreviewImageUri] = useState<string | null>(null);
    const [isSuccessModalVisible, setIsSuccessModalVisible] = useState(false);
    const successModalOpacity = useRef(new Animated.Value(0)).current;
    const [uploadProgress, setUploadProgress] = useState<number>(0);
    const [currentUploadMessage, setCurrentUploadMessage] = useState<string | null>(null);
    const [statusOptions, setStatusOptions] = useState<string[]>([]);
    const [isLoadingStatusOptions, setIsLoadingStatusOptions] = useState<boolean>(true);
    const [statusFetchError, setStatusFetchError] = useState<string | null>(null);
    const [statusUpdateDate, setStatusUpdateDate] = useState<Date | undefined>(undefined);
    const [isDatePickerModalVisible, setDatePickerModalVisible] = useState(false);
    const [tempSelectedDate, setTempSelectedDate] = useState<string>('');
    const [currentUserTypeId, setCurrentUserTypeId] = useState<string | null>(null);
    const [isLoadingUserType, setIsLoadingUserType] = useState(true);

    // --- Effects & Callbacks ---
    useEffect(() => {
        let isMounted = true;
        const setNavBar = async () => { if (Platform.OS === 'android' && isMounted) { try { await NavigationBar.setBackgroundColorAsync(DEFAULT_NAV_BAR_COLOR); await NavigationBar.setButtonStyleAsync('dark'); } catch (e) { console.warn("AFUS: Failed nav bar style:", e); } } };
        const resetNavBar = async () => { if (Platform.OS === 'android') { try { await NavigationBar.setBackgroundColorAsync('#0C0950'); await NavigationBar.setButtonStyleAsync('light'); } catch (e) { console.warn("AFUS: Failed nav bar reset:", e); } } };
        const focusSub = navigation.addListener('focus', setNavBar);
        const blurSub = navigation.addListener('blur', resetNavBar);
        setNavBar();
        return () => { isMounted = false; focusSub(); blurSub(); resetNavBar().catch(e => console.warn("AFUS: Cleanup nav bar reset failed:", e)); };
    }, [navigation]);

    const handleLogout = useCallback(async (errorMessage?: string) => {
        console.warn("AFUS: Logging out..."); setIsUploading(false);
        setIsLoadingStatusOptions(false);
        setIsLoadingUserType(false);
       cleanupPhotos(photos).catch(e => console.error("AFUS: Error during logout photo cleanup:", e));
       setPhotos([]);
        try { await SecureStore.deleteItemAsync(TOKEN_KEY); await SecureStore.deleteItemAsync(USER_TYPE_KEY); } catch (error) { console.error("AFUS: Error clearing token/user type:", error); }
        finally { navigation.getParent()?.getParent()?.reset({ index: 0, routes: [{ name: "Login" }] }); Alert.alert( "Session Invalid", errorMessage || "Please log in again.", [{ text: "OK" }]); }
    }, [navigation, photos]);

    const showSnackbar = useCallback((message: string) => { setSnackbarMessage(message); setSnackbarVisible(true); }, []);

    const cleanupPhotos = useCallback(async (photoArray: Photo[]) => {
        if (!photoArray || photoArray.length === 0) { return; }
        console.log("AFUS: Cleaning up temporary photos...");
        for (const photo of photoArray) {
            try {
                const fileInfo = await FileSystem.getInfoAsync(photo.uri);
                if (fileInfo.exists) { await FileSystem.deleteAsync(photo.uri, { idempotent: true }); }
            } catch (err: any) { console.error(`AFUS: Failed to delete temporary photo file ${photo.uri}:`, err.message); }
        }
    }, []);

    useEffect(() => { /* ... (user type effect) ... */ }, [showSnackbar]);
    useEffect(() => { /* ... (status options effect) ... */ }, [handleLogout, showSnackbar, currentUserTypeId, isLoadingUserType]);
    
    // ... Other state and useEffects remain unchanged ...
    useEffect(() => {
        const getUserType = async () => {
            setIsLoadingUserType(true);
            try { setCurrentUserTypeId(await SecureStore.getItemAsync(USER_TYPE_KEY)); } 
            catch (error) { showSnackbar("Could not retrieve user type settings."); } 
            finally { setIsLoadingUserType(false); }
        };
        getUserType();
    }, [showSnackbar]);

    useEffect(() => {
        if (!isLoadingUserType && currentUserTypeId !== TYPE_50_VALUE) {
            const fetchStatusOptions = async () => {
                setIsLoadingStatusOptions(true); setStatusFetchError(null);
                try {
                    const token = await SecureStore.getItemAsync(TOKEN_KEY);
                    if (!token) { handleLogout("Auth token missing. Please log in again."); return; }
                    const response = await fetch(`https://wbassetmgmtservice.link/api/get-status-text`, {
                        method: 'POST',
                        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json', 'Accept': 'application/json', },
                        body: JSON.stringify({}),
                    });
                    if (response.status === 401 || response.status === 403) { handleLogout("Your session has expired."); return; }
                    if (!response.ok) { throw new Error(`Failed to load status options (HTTP ${response.status})`); }
                    const result = await response.json();
                    if (result.status === 0 && Array.isArray(result.data)) {
                         setStatusOptions(result.data.map((item: any) => item.StatusText).filter(Boolean));
                    } else { throw new Error(result.message || "Failed to load status options."); }
                } catch (error: any) {
                    setStatusFetchError(error.message || "Could not connect to fetch status options.");
                    showSnackbar(error.message);
                } finally { setIsLoadingStatusOptions(false); }
            };
            fetchStatusOptions();
        } else if (!isLoadingUserType && currentUserTypeId === TYPE_50_VALUE) {
            setIsLoadingStatusOptions(false); setStatusOptions([]); setStatusFetchError(null);
        }
    }, [handleLogout, showSnackbar, currentUserTypeId, isLoadingUserType]);
    
    const openDescriptionMenu = () => { if (currentUserTypeId !== TYPE_50_VALUE && !isUploading && !isLoadingStatusOptions && !statusFetchError && statusOptions.length > 0) { setDescriptionMenuVisible(true); } };
    const closeDescriptionMenu = () => setDescriptionMenuVisible(false);
    const handleDescriptionSelect = (value: string) => { setDescriptionOfProject(value); if (value.toLowerCase().trim() !== COMPLETED_STATUS_STRING) { setStatusUpdateDate(undefined); } closeDescriptionMenu(); };
    const handleOpenDatePicker = () => { const initialDate = statusUpdateDate ? statusUpdateDate.toISOString().slice(0, 10).replace(/-/g, '/') : new Date().toISOString().slice(0, 10).replace(/-/g, '/'); setTempSelectedDate(initialDate); setDatePickerModalVisible(true); };
    const handleConfirmDate = () => { if (tempSelectedDate) { const [year, month, day] = tempSelectedDate.split('/'); setStatusUpdateDate(new Date(parseInt(year), parseInt(month) - 1, parseInt(day))); } setDatePickerModalVisible(false); };
    const handleCancelDate = () => { setDatePickerModalVisible(false); };
    useEffect(() => { const getDeviceInfo = async () => { let devId: string | null = null; let mac = '00:00:00:00:00:00'; let ip: string | null = null; try { devId = Device.osInternalBuildId || Device.osBuildId || Device.osName || null; } catch (e) { console.warn("AFUS: Err get Device ID:", e); } try { ip = (await Network.getIpAddressAsync()) || null; } catch (e) { console.warn("AFUS: Err get IP:", e); } setDeviceInfo({ deviceId: devId ?? null, macAddress: mac, locationIp: ip ?? null }); }; getDeviceInfo(); }, []);
    useEffect(() => { const unsubscribe = navigation.addListener('beforeRemove', (e: NavigationAction) => { if (isUploading) { e.preventDefault(); Alert.alert( 'Discard Changes?', 'An upload is in progress. Are you sure you want to leave?', [ { text: "Stay", style: 'cancel' }, { text: 'Discard & Leave', style: 'destructive', onPress: () => { cleanupPhotos(photos); navigation.dispatch(e.data.action); } } ]); } else if (photos.length > 0) { cleanupPhotos(photos); } }); return unsubscribe; }, [navigation, isUploading, photos, cleanupPhotos]);
    const showPreviewModal = useCallback((uri: string) => { setPreviewImageUri(uri); setIsPreviewModalVisible(true); }, []);
    const hidePreviewModal = useCallback(() => { setIsPreviewModalVisible(false); setPreviewImageUri(null); }, []);
    const handleCapturePhotoCopy = useCallback(() => {
        if (isUploading || photos.length >= MAX_PHOTOS) { return; }
        const newSlotIndex = photos.length;
        navigation.navigate("Camera", {
            onPhotoCapture: async (uri, loc) => {
                if (uri) {
                    let processedUri = uri;
                    try {
                         await new Promise(resolve => setTimeout(resolve, FILE_READINESS_DELAY));
                         const result = await ImageManipulator.manipulateAsync(uri, [{ resize: { width: 1024 } }], { format: ImageManipulator.SaveFormat.JPEG });
                        processedUri = result.uri;
                    } catch (e) {
                        processedUri = uri;
                        showSnackbar("Warning: Could not process photo. Using original image.");
                    }
                    const newPhoto: Photo = { id: `local_${Date.now()}_slot${newSlotIndex}`, uri: processedUri, timestamp: new Date().toLocaleString('en-GB'), location: loc, slotIndex: newSlotIndex };
                    if (Platform.OS !== 'web') LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                    setPhotos(currentPhotos => [...currentPhotos.filter(p => p.slotIndex !== newSlotIndex), newPhoto].sort((a, b) => a.slotIndex - b.slotIndex));
                }
            },
        });
    }, [navigation, isUploading, photos, showSnackbar]);
    
    // --- FIX: Added implementation for deleting a photo ---
    const handleDeletePhoto = useCallback(async (photoId: string) => {
        if (isUploading) return;
        const photoToDelete = photos.find(p => p.id === photoId);
        if (!photoToDelete) return;

        Alert.alert(
            "Delete Photo", "Are you sure you want to delete this photo?",
            [
                { text: "Cancel", style: "cancel" },
                {
                    text: "Delete", style: "destructive",
                    onPress: async () => {
                        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                        const updatedPhotos = photos.filter(p => p.id !== photoId);
                        setPhotos(updatedPhotos);
                        try {
                            const fileInfo = await FileSystem.getInfoAsync(photoToDelete.uri);
                            if (fileInfo.exists) {
                                await FileSystem.deleteAsync(photoToDelete.uri, { idempotent: true });
                            }
                        } catch (error) {
                            console.error(`AFUS: Failed to delete cached photo file ${photoToDelete.uri}:`, error);
                            showSnackbar("Could not delete photo file from cache.");
                        }
                    },
                },
            ],
            { cancelable: true }
        );
    }, [isUploading, photos, showSnackbar]);

const showSuccessModalCopy = useCallback(async () => {
        Keyboard.dismiss(); setIsSuccessModalVisible(true);
        Animated.timing(successModalOpacity, { toValue: 1, duration: 300, useNativeDriver: true }).start();
        await cleanupPhotos(photos);
        setTimeout(() => {
            Animated.timing(successModalOpacity, { toValue: 0, duration: 300, useNativeDriver: true }).start(() => {
                setIsSuccessModalVisible(false);
                setPhotos([]); setDocumentRemarks(""); setDescriptionOfProject(""); setNote("");
                setProgressPercentage(''); setFinancialPercentage(''); setStatusUpdateDate(undefined);
                setUploadError(null); setUploadProgress(0); setCurrentUploadMessage(null);
                if (navigation.canGoBack()) { navigation.goBack(); }
            });
        }, 1200);
    }, [navigation, successModalOpacity, photos, cleanupPhotos]); const handleSaveDocumentation = useCallback(async () => {
        Keyboard.dismiss();
        const isUserType50 = currentUserTypeId === TYPE_50_VALUE;
        const isCompletedStatus = descriptionOfProject.toLowerCase().trim() === COMPLETED_STATUS_STRING;
        
        // --- All validation logic remains the same ---
        if (isLoadingUserType || currentUserTypeId === null) { Alert.alert("Loading", "User type not loaded."); return; }
        if (photos.length === 0) { Alert.alert("Missing Photo", "Please capture at least one photo."); return; }
        if (!isUserType50) {
            if (!descriptionOfProject) { Alert.alert("Missing Information", "Please select 'Description Of Project'."); return; }
            if (isCompletedStatus && !statusUpdateDate) { Alert.alert("Missing Information", "Please select a date for 'Completed' status."); return; }
            const progressValue = parseInt(progressPercentage.trim(), 10);
            if (isNaN(progressValue) || progressValue < 0 || progressValue > 100) { Alert.alert("Invalid Input", "Please enter valid Progress Percentage (0-100)."); return; }
            const financialValue = parseInt(financialPercentage.trim(), 10);
            if (isNaN(financialValue) || financialValue < 0 || financialValue > 100) { Alert.alert("Invalid Input", "Please enter valid Financial Percentage (0-100)."); return; }
        }
        const networkState = await Network.getNetworkStateAsync();
        if (!networkState.isConnected || !networkState.isInternetReachable) { Alert.alert("Network Error", "No internet connection."); return; }
        if (isUploading || !deviceInfo.deviceId) { return; }

        setIsUploading(true); setUploadError(null);
        setUploadProgress(0); setCurrentUploadMessage(`Preparing...`);
        showSnackbar(`Uploading ${photos.length} photo${photos.length > 1 ? 's' : ''}...`);

        let token: string | null = null;
        let allUploadsSuccessful = true;
        let capturedError: string | null = null;

        try {
            token = await SecureStore.getItemAsync(TOKEN_KEY);
            if (!token) { throw new Error(`Authentication error (token missing).`); }
            const uploadUrl = `https://wbassetmgmtservice.link/api/upload/save-document-upload-v4`;
            
            const photosToUpload = [...photos].sort((a, b) => a.slotIndex - b.slotIndex);
            for (let i = 0; i < photosToUpload.length; i++) {
                // ... The entire upload loop remains the same, including the console.log ...
                const photoToUpload = photosToUpload[i];
                const photoNumber = i + 1;
                const totalPhotos = photosToUpload.length;
                setCurrentUploadMessage(`Uploading photo ${photoNumber} of ${totalPhotos}...`);
                setUploadProgress((i + 0.5) / totalPhotos);

                const controller = new AbortController();
                const timeoutId = setTimeout(() => controller.abort(), UPLOAD_TIMEOUT);
                try {
                     const formData = new FormData();
                     formData.append("ProjectID", projectId?.toString() ?? '');
                     formData.append("DocumentRemarks", isUserType50 ? "" : documentRemarks.trim());
                     formData.append("DescriptionOfProject", isUserType50 ? "FLAG" : descriptionOfProject);
                     formData.append("Note", note.trim());
                     formData.append("DeviceId", deviceInfo.deviceId);
                     formData.append("MacAddress", deviceInfo.macAddress ?? '00:00:00:00:00:00');
                     formData.append("longitude", photoToUpload.location?.longitude?.toString() ?? 'null');
                     formData.append("latitude", photoToUpload.location?.latitude?.toString() ?? 'null');
                     formData.append("locationIp", deviceInfo.locationIp ?? 'null');
                     formData.append("DocTypeID", "2");
                     formData.append("Step", projectStep?.toString() ?? '');
                     formData.append("ProgressPercentage", isUserType50 ? "0" : parseInt(progressPercentage.trim(), 10).toString());
                     formData.append("ProjectFinancialPercentage", isUserType50 ? "0" : parseInt(financialPercentage.trim(), 10).toString());
                     
                     const currentDateString = new Date().toISOString().split('T')[0];
                     let statusDateValue = currentDateString;

                     if (!isUserType50 && isCompletedStatus && statusUpdateDate) {
                         statusDateValue = statusUpdateDate.toISOString().split('T')[0];
                     }
                     formData.append("StatusUpdateDate", statusDateValue);
                     
                     const fileData = { uri: photoToUpload.uri, name: `photo_${Date.now()}.jpg`, type: 'image/jpeg' };
                     formData.append("documents", fileData as any);
                     
                     // Logging request body
                     const dataToLog: { [key: string]: any } = {};
                     if ((formData as any)._parts) { (formData as any)._parts.forEach((p:any) => dataToLog[p[0]] = p[1]); }
                     console.log(`--- API Request Body (Photo ${photoNumber}/${totalPhotos}) ---\n`, JSON.stringify(dataToLog, null, 2));
                     
                     const response = await fetch(uploadUrl, { method: 'POST', headers: { 'Authorization': `Bearer ${token}` }, body: formData, signal: controller.signal });
                     clearTimeout(timeoutId);

                     if (response.status === 401 || response.status === 403) { throw new Error(`Authentication error (${response.status}).`); }
                     if (!response.ok) { throw new Error(`Upload failed for photo ${photoNumber} (HTTP ${response.status})`); }
                     
                     const result = await response.json();
                     if (result.status !== 0) { throw new Error(result?.message || `API failure`); }
                     setUploadProgress((i + 1) / totalPhotos);
                } catch (err: any) {
                    if (err.name === 'AbortError') { capturedError = `Upload timed out.`; }
                    else { capturedError = err.message || `An error occurred`; }
                    allUploadsSuccessful = false;
                    clearTimeout(timeoutId);
                    break;
                }
            }
        } catch (err: any) {
             if (err.message.includes("Authentication error")) { handleLogout(err.message); return; }
             capturedError = err.message || "An unknown error occurred.";
             allUploadsSuccessful = false;
        } finally {
            setIsUploading(false);
            if (allUploadsSuccessful) {
                showSuccessModalCopy();
            } else {
                setUploadError(capturedError || "Upload failed. Try again.");
                Alert.alert("Upload Failed", capturedError || "An unknown error occurred.");
            }
        }
    }, [ photos, documentRemarks, descriptionOfProject, note, progressPercentage, financialPercentage, projectId, projectStep, deviceInfo, isUploading, currentUserTypeId, handleLogout, showSnackbar, statusUpdateDate, cleanupPhotos ]);
    // ... The rest of the functions (showSuccessModal, handleSaveDocumentation) remain unchanged.
    // Re-adding them for completeness.
    const showSuccessModal = useCallback(async () => {
        Keyboard.dismiss(); setIsSuccessModalVisible(true);
        Animated.timing(successModalOpacity, { toValue: 1, duration: 300, useNativeDriver: true }).start();
        await cleanupPhotos(photos);
        setTimeout(() => {
            Animated.timing(successModalOpacity, { toValue: 0, duration: 300, useNativeDriver: true }).start(() => {
                setIsSuccessModalVisible(false);
                setPhotos([]); setDocumentRemarks(""); setDescriptionOfProject(""); setNote("");
                setProgressPercentage(''); setFinancialPercentage(''); setStatusUpdateDate(undefined);
                setUploadError(null); setUploadProgress(0); setCurrentUploadMessage(null);
                if (navigation.canGoBack()) { navigation.goBack(); }
            });
        }, 1200);
    }, [navigation, successModalOpacity, photos, cleanupPhotos]);
    
    // --- Render Logic ---
    const isUserType50 = currentUserTypeId === TYPE_50_VALUE;
    const isCompletedStatus = descriptionOfProject.toLowerCase().trim() === COMPLETED_STATUS_STRING;
    const isProgressInvalid = !isUserType50 && (isNaN(parseInt(progressPercentage.trim(), 10)) || parseInt(progressPercentage.trim(), 10) > 100);
    const isFinancialInvalid = !isUserType50 && (isNaN(parseInt(financialPercentage.trim(), 10)) || parseInt(financialPercentage.trim(), 10) > 100);
    const isDateMissing = !isUserType50 && isCompletedStatus && !statusUpdateDate;
    const isSaveDisabled = isLoadingUserType || isUploading || photos.length === 0 || !deviceInfo.deviceId ||
                           (!isUserType50 && (!descriptionOfProject || isProgressInvalid || isFinancialInvalid || isLoadingStatusOptions || !!statusFetchError || isDateMissing));

    if (isLoadingUserType || currentUserTypeId === null) {
        return ( <SafeAreaView style={styles.flexOne} edges={["top"]}><Appbar.Header elevated style={styles.appbar}><Appbar.BackAction disabled /><Appbar.Content title="Loading..." /></Appbar.Header><View style={[styles.flexOne, { justifyContent: 'center', alignItems: 'center' }]}><ActivityIndicator size="large" /><Text style={{ marginTop: 16 }}>Loading settings...</Text></View></SafeAreaView> );
    }

    return (
        <GestureHandlerRootView style={styles.flexOne}>
            <StatusBar barStyle="dark-content" backgroundColor={DEFAULT_NAV_BAR_COLOR} />
            <SafeAreaView style={styles.flexOne} edges={["left", "right"]}>
                <Appbar.Header elevated style={styles.appbar}>
                     <Appbar.BackAction onPress={() => !isUploading && navigation.goBack()} disabled={isUploading} />
                     <Appbar.Content title="Add Field Update" subtitle={projectName || `Project ID: ${projectId}`} titleStyle={styles.appbarTitle} subtitleStyle={styles.appbarSubtitle} />
                    {isUploading && <ActivityIndicator color={theme.colors.primary} style={{ marginRight: 10 }} size="small" />}
                </Appbar.Header>

                <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.flexOne} keyboardVerticalOffset={KEYBOARD_VERTICAL_OFFSET}>
                    <ScrollView style={styles.scrollView} contentContainerStyle={styles.scrollContentContainer} keyboardShouldPersistTaps="handled">
                        
                        {/* --- FIX: Photo rendering logic implemented --- */}
                        <View style={styles.section}>
                           <Text style={styles.sectionTitle}>Site Photos ({photos.length}/{MAX_PHOTOS})</Text>
                           {photos.length === 0 && <Button mode="contained" icon="camera-plus-outline" onPress={handleCapturePhotoCopy} style={styles.captureButton} disabled={isUploading}> Capture Initial Photo </Button>}
                           <HelperText type="info" style={styles.helperTextPhotosCount}>{photos.length === 0 ? `Capture up to ${MAX_PHOTOS} photos.` : `Captured ${photos.length} of ${MAX_PHOTOS}. Tap to preview, long-press to delete.`}</HelperText>
                            
                            {photos.length > 0 && (
                                <View style={styles.photosContainer}>
                                    {photos.map((photo) => (
                                        <TouchableOpacity
                                            key={photo.id}
                                            onPress={() => showPreviewModal(photo.uri)}
                                            onLongPress={() => handleDeletePhoto(photo.id)}
                                            delayLongPress={500}
                                            disabled={isUploading}
                                        >
                                            <View style={styles.photoSlot}>
                                                <Image source={{ uri: photo.uri }} style={styles.photoImage} />
                                                <View style={styles.deleteHintOverlay}>
                                                    <Text style={styles.deleteHintText}>Long-press to delete</Text>
                                                </View>
                                            </View>
                                        </TouchableOpacity>
                                    ))}
                                    {photos.length < MAX_PHOTOS && (
                                        <TouchableOpacity
                                            style={styles.emptyPhotoSlot}
                                            onPress={handleCapturePhotoCopy}
                                            disabled={isUploading}
                                        >
                                            <MaterialCommunityIcons name="camera-plus-outline" size={32} color={theme.colors.onSurfaceVariant} />
                                            <Text style={styles.emptyPhotoText}>Add Photo</Text>
                                        </TouchableOpacity>
                                    )}
                                </View>
                            )}
                        </View>
                        
                        {/* The rest of the form is unchanged */}
                        {currentUserTypeId !== TYPE_50_VALUE && (<><View style={styles.section}><TextInput mode="outlined" label="Document Remarks" value={documentRemarks} onChangeText={setDocumentRemarks} style={styles.notesInput} disabled={isUploading} /></View><Divider style={styles.divider} /></>)}
                        {currentUserTypeId !== TYPE_50_VALUE && (
                            <View style={styles.section}>
                               <Text style={styles.sectionTitle}>Update Details</Text>
                               <Menu visible={descriptionMenuVisible} onDismiss={closeDescriptionMenu} anchor={
                                   <TouchableOpacity onPress={openDescriptionMenu} disabled={isUploading || isLoadingStatusOptions || !!statusFetchError}>
                                       <TextInput mode="outlined" label="Description Of Project" value={descriptionOfProject || "Select Status..."} editable={false} style={styles.notesInput} disabled={isUploading || isLoadingStatusOptions || !!statusFetchError} right={<TextInput.Icon icon={isLoadingStatusOptions ? "progress-download" : "menu-down"} />} pointerEvents="none" />
                                   </TouchableOpacity>}>
                                   {statusOptions.map((v) => <Menu.Item key={v} onPress={() => handleDescriptionSelect(v)} title={v} />)}
                               </Menu>
                               {statusFetchError && <HelperText type="error" visible>{statusFetchError}</HelperText>}
                               {!descriptionOfProject && <HelperText type="error" visible={!isUploading}>* Required field</HelperText>}

                               {isCompletedStatus && (
                                   <View>
                                       <TouchableOpacity onPress={handleOpenDatePicker} disabled={isUploading}>
                                            <TextInput mode="outlined" label="Status Update Date" value={statusUpdateDate ? statusUpdateDate.toLocaleDateString('en-GB') : ''} editable={false} style={styles.notesInput} disabled={isUploading} right={<TextInput.Icon icon="calendar" />} pointerEvents="none" outlineColor={isDateMissing ? theme.colors.error : theme.colors.outline} />
                                       </TouchableOpacity>
                                       <HelperText type="error" visible={isDateMissing && !isUploading}>* Required for "Completed" status.</HelperText>
                                   </View>
                               )}

                                <TextInput mode="outlined" label="Progress Percentage" value={progressPercentage} onChangeText={(t) => setProgressPercentage(t.replace(/[^0-9]/g, ''))} style={styles.notesInput} keyboardType="numeric" disabled={isUploading} maxLength={3} />
                                <HelperText type="error" visible={isProgressInvalid && !isUploading}>* Required field (0-100)</HelperText>

                                <TextInput mode="outlined" label="Financial Percentage" value={financialPercentage} onChangeText={(t) => setFinancialPercentage(t.replace(/[^0-9]/g, ''))} style={styles.notesInput} keyboardType="numeric" disabled={isUploading} maxLength={3} />
                                <HelperText type="error" visible={isFinancialInvalid && !isUploading}>* Required field (0-100)</HelperText>
                            </View>
                        )}
                        <View style={styles.section}><TextInput mode="outlined" label="Note" value={note} onChangeText={setNote} multiline numberOfLines={4} style={styles.notesInputMultiline} disabled={isUploading} /></View>
                    </ScrollView>
                </KeyboardAvoidingView>
                
                {/* Save button and other overlays are unchanged */}
                <SafeAreaView edges={['bottom']} style={{ backgroundColor: theme.colors.surface }}>
                     <View style={styles.saveButtonContainer}>
                        <Button mode="contained" icon="cloud-upload-outline" onPress={handleSaveDocumentation} style={styles.saveButton} loading={isUploading} disabled={isSaveDisabled} labelStyle={styles.saveButtonLabel}>
                            {isUploading ? currentUploadMessage : "Save Update & Upload Photos"}
                        </Button>
                     </View>
                 </SafeAreaView>
            </SafeAreaView>

            {isUploading && <View style={styles.uploadingOverlay}><ActivityIndicator size="large" color="#FFFFFF" /><Text style={styles.uploadingText}>{currentUploadMessage}</Text><ProgressBar progress={uploadProgress} style={styles.progressBar} color={theme.colors.primary} /></View>}

            <Modal animationType="fade" transparent={true} visible={isDatePickerModalVisible} onRequestClose={handleCancelDate}>
                <View style={styles.datePickerModalBackdrop}><View style={styles.datePickerModalContainer}><DatePicker options={{ backgroundColor: theme.colors.surface, textHeaderColor: theme.colors.primary, textDefaultColor: theme.colors.onSurface, selectedTextColor: '#fff', mainColor: theme.colors.primary, textSecondaryColor: theme.colors.onSurfaceVariant, borderColor: 'rgba(122, 146, 165, 0.1)', }} current={tempSelectedDate} selected={tempSelectedDate} onSelectedChange={date => setTempSelectedDate(date)} mode="calendar"/><View style={styles.datePickerModalButtons}><Button onPress={handleCancelDate}>Cancel</Button><Button onPress={handleConfirmDate}>Select</Button></View></View></View>
            </Modal>
            
            <Portal>
                {/* --- FIX: Corrected Modal implementation for standard RN Modal --- */}
                <Modal
                    animationType="fade"
                    transparent={true}
                    visible={isPreviewModalVisible}
                    onRequestClose={hidePreviewModal}
                >
                    <View style={styles.previewModalContainer}>
                        <Image source={{ uri: previewImageUri ?? undefined }} style={styles.previewImage} resizeMode="contain" />
                        <IconButton icon="close" size={28} onPress={hidePreviewModal} style={styles.previewCloseButton} iconColor="#FFFFFF" containerColor="rgba(0,0,0,0.5)" />
                    </View>
                </Modal>
                
                {/* --- FIX: Corrected Modal implementation for standard RN Modal --- */}
                <Modal
                    animationType="fade"
                    transparent={true}
                    visible={isSuccessModalVisible}
                >
                    <View style={styles.successModalBackdrop}>
                        <View style={styles.successModalContainer}>
                            <Animated.View style={[styles.successModalContent, { opacity: successModalOpacity }]}>
                                <MaterialCommunityIcons name="check-circle-outline" size={60} color={theme.colors.primary} />
                                <Text style={styles.successModalText}>Upload Completed</Text>
                            </Animated.View>
                        </View>
                    </View>
                </Modal>
                <Snackbar visible={snackbarVisible} onDismiss={() => setSnackbarVisible(false)} duration={3000}>{snackbarMessage}</Snackbar>
            </Portal>
        </GestureHandlerRootView>
    );
};

export default AddFieldUpdateScreen;